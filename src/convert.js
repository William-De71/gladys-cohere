// -----------------------------------------------------------------------------
// OpenAI chat completions of the Gladys core <-> Cohere Chat API v2.
//
// The v2 dialect is close to OpenAI's (roles system / user / assistant /
// tool, `tool_calls` of `{ id, type: "function", function: { name,
// arguments } }`, `image_url` parts), with these differences handled here:
//
//   - tool names: Cohere accepts only `A-Za-z0-9_`, not starting with a digit
//     (docs: reference/errors), the core allows hyphens. A name outside that
//     set gets a stable alias, mapped back in the answer;
//   - `tool_choice` is `REQUIRED` or `NONE` (nothing = auto); a forced
//     function becomes REQUIRED with that tool alone;
//   - a tool result is a JSON string or a list of content blocks: a result
//     that is not JSON goes as a text block;
//   - the system turn comes first: every system / developer text is gathered
//     there;
//   - the answer content is a list of `text` and `thinking` blocks: only the
//     text reaches the core, the thinking never goes back;
//   - `finish_reason` is upper case (COMPLETE, MAX_TOKENS, TOOL_CALL…).
//
// Calls and results stay paired: the core writes `unknown` /
// `tool_call_unknown` when a call had no id and a history may hold a call
// without its result; such a call gets a stable made-up id, results take the
// open calls in order, a call left alone gets {@link MISSING_OUTPUT} and a
// result whose call is unknown is dropped ("tool call id not found in previous
// tool calls" otherwise). The answer is bounded like the core bounds it.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

/** The bounds the core applies to a completion (validateAiCompletion). */
const MAX_TOOL_CALLS = 20;
const TOOL_NAME = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_ID = 128;
/** A tool name Cohere accepts. */
const COHERE_TOOL_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
/** Ids the core writes when a tool call had none. */
const PLACEHOLDER_IDS = new Set(['unknown', 'tool_call_unknown']);
/** What a tool call without a result gets: a lone call confuses the model. */
export const MISSING_OUTPUT = '{"error":"no result"}';

const FINISH_REASONS = {
  COMPLETE: 'stop',
  STOP_SEQUENCE: 'stop',
  MAX_TOKENS: 'length',
  TOOL_CALL: 'tool_calls',
};

/**
 * @description A short stable hash.
 * @param {string} value - The value.
 * @returns {string} Hex characters.
 */
function hash(value, length = 24) {
  return createHash('sha256').update(value).digest('hex').slice(0, length);
}

/**
 * @description The name sent to Cohere for a tool name of the core.
 * @param {string} name - The name of the core.
 * @returns {string} The same name when Cohere accepts it, else a stable alias.
 */
export function cohereToolName(name) {
  if (COHERE_TOOL_NAME.test(name)) {
    return name;
  }
  const base = name.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z_]/, 't_$&');
  return `${base.slice(0, 55)}_${hash(name, 8)}`;
}

/**
 * @description The map alias -> name of the core, for every name of a request.
 * @param {Array<string>} names - Tool names of the core.
 * @returns {Map<string, string>} The aliases that differ from their name.
 */
export function toolNameMap(names) {
  const map = new Map();
  for (const name of names) {
    const alias = cohereToolName(name);
    if (alias !== name) {
      map.set(alias, name);
    }
  }
  return map;
}

/**
 * @description The text of a content (string or list of parts).
 * @param {unknown} content - An OpenAI content.
 * @returns {string} The text parts joined.
 */
export function textOf(content) {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }
      if (part?.type === 'text' && typeof part.text === 'string') {
        return part.text;
      }
      return '';
    })
    .join('');
}

/**
 * @description Whether a request carries an image.
 * @param {Array<object>} messages - OpenAI messages.
 * @returns {boolean} True when a user message has an image part.
 */
export function hasImages(messages) {
  return (messages ?? []).some(
    (message) =>
      Array.isArray(message?.content) && message.content.some((part) => part?.type === 'image_url'),
  );
}

/**
 * @description The content of a user message: a string, or text and image
 * parts when it carries an image.
 * @param {unknown} content - The OpenAI content.
 * @returns {string|Array<object>} The content.
 */
function userContent(content) {
  if (!Array.isArray(content)) {
    return typeof content === 'string' ? content : '';
  }
  const parts = [];
  for (const part of content) {
    if (typeof part === 'string') {
      if (part) {
        parts.push({ type: 'text', text: part });
      }
    } else if (part?.type === 'text' && typeof part.text === 'string') {
      if (part.text) {
        parts.push({ type: 'text', text: part.text });
      }
    } else if (part?.type === 'image_url') {
      const url = typeof part.image_url === 'string' ? part.image_url : part.image_url?.url;
      if (typeof url === 'string' && url) {
        const image = { url };
        if (['low', 'high', 'auto'].includes(part.image_url?.detail)) {
          image.detail = part.image_url.detail;
        }
        parts.push({ type: 'image_url', image_url: image });
      }
    }
  }
  if (parts.length === 0) {
    return '';
  }
  return parts.every((part) => part.type === 'text')
    ? parts.map((part) => part.text).join('\n')
    : parts;
}

/**
 * @description The arguments of a tool call as a JSON string.
 * @param {unknown} value - A string or an object.
 * @returns {string} JSON.
 */
function argumentsString(value) {
  if (typeof value === 'string') {
    return value.trim() ? value : '{}';
  }
  return JSON.stringify(value ?? {});
}

/**
 * @description A tool result as Cohere takes it: the JSON as it is, any other
 * text as a text block, nothing as {@link MISSING_OUTPUT}.
 * @param {unknown} content - The content of the core.
 * @returns {string|Array<object>} The content.
 */
function toolContent(content) {
  const text = typeof content === 'string' ? content : textOf(content);
  if (!text.trim()) {
    return MISSING_OUTPUT;
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      return text;
    }
  } catch {
    // Not JSON: a text block below.
  }
  return [{ type: 'text', text }];
}

/**
 * @description A tool call id the core gave, or null when it is a placeholder.
 * @param {unknown} id - The id.
 * @returns {string|null} The id.
 */
function realId(id) {
  if (typeof id !== 'string' || !id || PLACEHOLDER_IDS.has(id) || id.length > MAX_ID) {
    return null;
  }
  return id;
}

/**
 * @description The messages of the core -> the messages sent to Cohere.
 * @param {Array<object>} messages - The messages of the core.
 * @returns {Array<object>} The messages.
 */
export function toCohereMessages(messages) {
  const out = [];
  const system = [];
  // Calls of the last assistant turn still waiting for their result.
  let pending = [];
  const answered = new Set();
  const used = new Set();

  const closePending = () => {
    for (const callId of pending) {
      if (!answered.has(callId)) {
        out.push({ role: 'tool', tool_call_id: callId, content: MISSING_OUTPUT });
      }
    }
    pending = [];
    answered.clear();
  };

  (messages ?? []).forEach((message, position) => {
    switch (message?.role) {
      case 'system':
      case 'developer': {
        const text = textOf(message.content);
        if (text) {
          system.push(text);
        }
        break;
      }
      case 'user': {
        closePending();
        const content = userContent(message.content);
        if (content.length > 0) {
          out.push({ role: 'user', content });
        }
        break;
      }
      case 'assistant': {
        closePending();
        const text = textOf(message.content);
        const calls = [];
        (Array.isArray(message.tool_calls) ? message.tool_calls : []).forEach((call, index) => {
          const name = String(call?.function?.name ?? '');
          if (!name) {
            return;
          }
          let id = realId(call?.id) ?? `call_${hash(`${position}-${index}`)}`;
          if (used.has(id)) {
            // Two calls with the same id ("cannot have duplicate tool ids").
            id = `call_${hash(`${id}-${position}-${index}`)}`;
          }
          used.add(id);
          calls.push({
            id,
            type: 'function',
            function: {
              name: cohereToolName(name),
              arguments: argumentsString(call?.function?.arguments),
            },
          });
        });
        if (!text && calls.length === 0) {
          // "message must not be empty in a turn".
          break;
        }
        const turn = { role: 'assistant' };
        if (text) {
          turn.content = text;
        }
        if (calls.length > 0) {
          turn.tool_calls = calls;
          pending = calls.map((call) => call.id);
        }
        out.push(turn);
        break;
      }
      case 'tool': {
        const id = realId(message.tool_call_id);
        const callId =
          id && pending.includes(id) && !answered.has(id)
            ? id
            : pending.find((value) => !answered.has(value));
        if (!callId) {
          // A result without its call: Cohere would refuse the request.
          break;
        }
        answered.add(callId);
        out.push({ role: 'tool', tool_call_id: callId, content: toolContent(message.content) });
        break;
      }
      default:
        // An unknown role is dropped: Cohere would refuse the request.
        break;
    }
  });
  closePending();
  if (system.length > 0) {
    out.unshift({ role: 'system', content: system.join('\n\n') });
  }
  return out;
}

/**
 * @description The tools of the core, known keys only, names Cohere accepts.
 * @param {Array<object>} tools - The tools of the core.
 * @returns {Array<object>} The tools.
 */
export function toCohereTools(tools) {
  return (tools ?? [])
    .filter((tool) => tool?.type === 'function' && TOOL_NAME.test(String(tool.function?.name)))
    .map((tool) => {
      const parameters = tool.function.parameters;
      const fn = {
        name: cohereToolName(tool.function.name),
        parameters:
          parameters && typeof parameters === 'object' && !Array.isArray(parameters)
            ? parameters
            : { type: 'object', properties: {} },
      };
      if (typeof tool.function.description === 'string' && tool.function.description) {
        fn.description = tool.function.description;
      }
      return { type: 'function', function: fn };
    });
}

/**
 * @description The tool_choice of the core.
 * @param {unknown} choice - `auto`, `none`, `required` or `{ type, function }`.
 * @returns {{ choice?: string, only?: string }} `choice` (`REQUIRED` / `NONE`,
 * absent for auto) and `only`, the name of a forced function.
 */
export function toCohereToolChoice(choice) {
  if (choice === 'required' || choice === 'any') {
    return { choice: 'REQUIRED' };
  }
  if (choice === 'none') {
    return { choice: 'NONE' };
  }
  if (choice && typeof choice === 'object' && typeof choice.function?.name === 'string') {
    return { choice: 'REQUIRED', only: choice.function.name };
  }
  return {};
}

/**
 * @description The text of a Cohere answer (the thinking left out).
 * @param {unknown} content - `message.content` of the answer.
 * @returns {string} The text.
 */
export function answerText(content) {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

/**
 * @description The usage of a Cohere answer, in OpenAI terms. The billed units
 * are what the trial or the bill counts; the raw tokens are the fallback.
 * @param {object} usage - `usage` of the answer.
 * @returns {object} `{ prompt_tokens, completion_tokens, total_tokens, cached_tokens }`.
 */
export function usageOf(usage) {
  const number = (value) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
  const prompt = number(usage?.billed_units?.input_tokens ?? usage?.tokens?.input_tokens);
  const completion = number(usage?.billed_units?.output_tokens ?? usage?.tokens?.output_tokens);
  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: prompt + completion,
    cached_tokens: number(usage?.cached_tokens),
  };
}

/**
 * @description A Cohere answer -> the completion the core reads.
 * @param {object} response - The Cohere chat response.
 * @param {object} [options] - Options.
 * @param {string} [options.model] - The model called.
 * @param {Map<string, string>} [options.names] - Tool aliases (toolNameMap).
 * @returns {object} `{ id, object, model, choices: [{ message, finish_reason }], usage }`.
 */
export function toOpenAiCompletion(response, { model, names = new Map() } = {}) {
  const message = response?.message ?? {};
  const responseId = String(response?.id ?? hash(JSON.stringify(message)));
  const toolCalls = (Array.isArray(message.tool_calls) ? message.tool_calls : [])
    .map((call) => ({ call, name: names.get(call?.function?.name) ?? call?.function?.name }))
    .filter(({ name }) => TOOL_NAME.test(String(name ?? '')))
    .slice(0, MAX_TOOL_CALLS)
    .map(({ call, name }, index) => ({
      id:
        typeof call.id === 'string' && call.id && call.id.length <= MAX_ID
          ? call.id
          : `call_${hash(`${responseId}-${index}`)}`,
      type: 'function',
      function: { name, arguments: argumentsString(call.function?.arguments) },
    }));
  const text = answerText(message.content);
  const out = { role: 'assistant', content: text || (toolCalls.length > 0 ? null : '') };
  if (toolCalls.length > 0) {
    out.tool_calls = toolCalls;
  }
  let finish = FINISH_REASONS[String(response?.finish_reason ?? '').toUpperCase()] ?? 'stop';
  if (toolCalls.length > 0) {
    finish = 'tool_calls';
  } else if (finish === 'tool_calls') {
    finish = 'stop';
  }
  const usage = usageOf(response?.usage);
  return {
    id: responseId,
    object: 'chat.completion',
    model,
    choices: [{ index: 0, message: out, finish_reason: finish }],
    usage: {
      prompt_tokens: usage.prompt_tokens,
      completion_tokens: usage.completion_tokens,
      total_tokens: usage.total_tokens,
    },
  };
}
