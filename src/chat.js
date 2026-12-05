// -----------------------------------------------------------------------------
// The AI provider: one OpenAI chat completion in, one out, answered by Cohere.
//
// The whole agentic loop (prompts, tools, history) stays in the Gladys core:
// this handler picks the model, prepares the request (convert.js), calls
// /v2/chat and bounds the answer. It runs no tool.
//
// What each `purpose` gets:
//   - `intent-classification` (the router, before every chat turn): the
//     router model without thinking, under 18 s (the core waits 20 s);
//   - `chat`, `weekly-digest` and anything else: the chat model with the
//     thinking of the configuration, under 110 s (the core waits 120 s).
//
// Cohere answers `finish_reason: ERROR` / `TIMEOUT` with HTTP 200 when the
// generation failed: a failure, never an empty turn.
// -----------------------------------------------------------------------------

import { AI_CHAT_PURPOSES, createLogger } from '@gladysassistant/integration-sdk';
import { MODELS, outputBudget, resolveModel, thinkingFor } from './config.js';
import {
  cohereToolName,
  hasImages,
  toCohereMessages,
  toCohereToolChoice,
  toCohereTools,
  toolNameMap,
  toOpenAiCompletion,
  usageOf,
} from './convert.js';
import { CohereError, ERROR_KINDS } from './cohere-api.js';

const logger = createLogger({ name: 'chat' });

export const CHAT_TIMEOUT_MS = 110_000;
export const ROUTER_TIMEOUT_MS = 18_000;

/**
 * @description The use counted for a purpose.
 * @param {string} purpose - The `purpose` of the request.
 * @returns {string} `router`, `digest` or `chat`.
 */
export function useOf(purpose) {
  if (purpose === AI_CHAT_PURPOSES.INTENT_CLASSIFICATION) {
    return 'router';
  }
  if (purpose === AI_CHAT_PURPOSES.WEEKLY_DIGEST) {
    return 'digest';
  }
  return 'chat';
}

/**
 * @description Build the Cohere request of a core request.
 * @param {object} request - `{ messages, tools?, tool_choice?, max_tokens?, purpose }`.
 * @param {object} config - The normalized config.
 * @param {object} [options] - Options.
 * @param {Set<string>} [options.noThinking] - Models that refused `thinking`.
 * @returns {{ body: object, names: Map<string, string> }} The body and the tool aliases.
 */
export function buildBody(request, config, { noThinking = new Set() } = {}) {
  const router = request?.purpose === AI_CHAT_PURPOSES.INTENT_CLASSIFICATION;
  const model = resolveModel(config, router ? 'fast_model' : 'model');
  if (!model) {
    throw new CohereError(
      ERROR_KINDS.MODEL,
      'The configuration chooses another model but its id is empty',
    );
  }
  if (MODELS[model]?.images === false && hasImages(request?.messages)) {
    throw new CohereError(
      ERROR_KINDS.REQUEST,
      `${MODELS[model].name} cannot read images: choose Command A+ as the chat model`,
    );
  }
  const thinking = noThinking.has(model)
    ? undefined
    : thinkingFor(model, router ? 'none' : config.reasoning);
  const body = {
    model,
    messages: toCohereMessages(request?.messages),
    max_tokens: outputBudget(model, config.max_tokens, request?.max_tokens, thinking),
  };
  let tools = toCohereTools(request?.tools);
  const { choice, only } = toCohereToolChoice(request?.tool_choice);
  if (only) {
    // Cohere cannot force one function by name: that tool alone, required.
    const forced = tools.filter((tool) => tool.function.name === cohereToolName(only));
    tools = forced.length > 0 ? forced : tools;
  }
  if (tools.length > 0) {
    body.tools = tools;
    if (choice) {
      body.tool_choice = choice;
    }
  }
  if (thinking) {
    body.thinking = thinking;
  }
  const names = toolNameMap([
    ...(request?.tools ?? []).map((tool) => String(tool?.function?.name ?? '')),
  ]);
  return { body, names };
}

/**
 * @description Whether a refusal is about the thinking parameter.
 * @param {unknown} err - The error.
 * @returns {boolean} True for a 400 / 422 that names it.
 */
function refusedThinking(err) {
  return (
    err instanceof CohereError &&
    err.kind === ERROR_KINDS.REQUEST &&
    (err.status === 400 || err.status === 422) &&
    /thinking|reasoning/i.test(err.message)
  );
}

/**
 * @description Create the `onAiChat` handler.
 * @param {object} options - Options.
 * @param {object} options.client - The Cohere client.
 * @param {() => object} options.getConfig - The normalized config.
 * @param {object} [options.catalog] - The model catalog.
 * @param {object} [options.usage] - The usage store (usage.js).
 * @param {(err: CohereError, context: object) => void} [options.onFailure] - Failure hook.
 * @param {() => void} [options.onSuccess] - Success hook.
 * @param {() => number} [options.now] - Clock.
 * @returns {(request: object) => Promise<object>} The handler.
 */
export function createChatHandler({
  client,
  getConfig,
  catalog,
  usage,
  onFailure = () => {},
  onSuccess = () => {},
  now = Date.now,
}) {
  // Models that refused `thinking`: never sent to them again until the
  // integration restarts.
  const noThinking = new Set();
  const name = (id) => catalog?.name(id) ?? id;

  return async function onAiChat(request) {
    const config = getConfig();
    const use = useOf(request?.purpose);
    const router = use === 'router';
    const timeoutMs = router ? ROUTER_TIMEOUT_MS : CHAT_TIMEOUT_MS;
    const started = now();
    const left = () => timeoutMs - (now() - started);
    let body;
    try {
      const built = buildBody(request, config, { noThinking });
      body = built.body;
      let response;
      for (;;) {
        try {
          response = await client.chat(body, { timeoutMs: Math.max(1000, left()) });
          break;
        } catch (err) {
          if (body.thinking && refusedThinking(err)) {
            logger.warn(`${body.model} refused thinking: sent without it from now on`);
            noThinking.add(body.model);
            const { thinking: _thinking, ...rest } = body;
            body = {
              ...rest,
              max_tokens: outputBudget(body.model, config.max_tokens, request?.max_tokens),
            };
            continue;
          }
          throw err;
        }
      }
      const reason = String(response?.finish_reason ?? '').toUpperCase();
      if (reason === 'ERROR') {
        throw new CohereError(
          ERROR_KINDS.SERVER,
          'Cohere stopped the generation on an internal error',
        );
      }
      if (reason === 'TIMEOUT') {
        throw new CohereError(ERROR_KINDS.TIMEOUT, 'Cohere stopped the generation: too long');
      }
      const completion = toOpenAiCompletion(response, { model: body.model, names: built.names });
      const message = completion.choices[0].message;
      const finish = completion.choices[0].finish_reason;
      const ms = now() - started;
      if (!message.content && !message.tool_calls && finish === 'length') {
        throw new CohereError(
          ERROR_KINDS.REQUEST,
          `The answer was cut at max_tokens (${body.max_tokens}) before any text: raise it in the configuration`,
        );
      }
      if (!message.content && !message.tool_calls) {
        throw new CohereError(ERROR_KINDS.SERVER, 'Cohere answered without any text');
      }
      if (finish === 'length') {
        logger.warn(
          `The answer hit max_tokens (${body.max_tokens}): raise it in the configuration`,
        );
      }
      const tokens = usageOf(response?.usage);
      logger.info(
        `${request?.purpose ?? 'chat'}: ${name(body.model)} answered in ${(ms / 1000).toFixed(1)} s` +
          ` (${tokens.prompt_tokens} in${tokens.cached_tokens ? `, ${tokens.cached_tokens} cached` : ''}, ${tokens.completion_tokens} out` +
          `${message.tool_calls ? `, ${message.tool_calls.length} tool call(s)` : ''})`,
      );
      usage?.recordSuccess({ use, model: body.model, usage: tokens, ms });
      onSuccess();
      return completion;
    } catch (err) {
      const error =
        err instanceof CohereError
          ? err
          : new CohereError(ERROR_KINDS.SERVER, err?.message ?? String(err));
      logger.warn(`${request?.purpose ?? 'chat'} failed (${error.kind}): ${error.message}`);
      usage?.recordError({ use, model: body?.model, kind: error.kind, message: error.message });
      onFailure(error, { use, model: body?.model });
      throw error;
    }
  };
}
