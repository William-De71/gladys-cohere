// -----------------------------------------------------------------------------
// Scene action `translate`: a text translated by Command A Translate, Cohere's
// translation model (23 languages, 8K tokens in, 8K out; docs:
// command-a-translate, read on 2026-12-05). Use cases: a notification read to
// a guest in their language, a message from a foreign service turned into the
// language of the house.
//
// The prompt is the one of the docs: "Translate everything that follows into
// <language>:". The text is never echoed in the logs.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { TRANSLATE_MODEL } from './config.js';
import { answerText, usageOf } from './convert.js';
import { CohereError, ERROR_KINDS } from './cohere-api.js';

const logger = createLogger({ name: 'translate' });

export const TRANSLATE_TIMEOUT_MS = 55_000;
/** About 8K tokens of input: longer texts are refused before the call. */
export const MAX_TEXT_LENGTH = 20_000;
/** The output the scene action may return (the core keeps 10,000). */
const MAX_OUTPUT_LENGTH = 10_000;

/**
 * The target languages: the values of the `language` select (stored by users,
 * forever) and the English name the prompt uses. The 23 languages of the model.
 */
export const LANGUAGES = {
  en: 'English',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  cs: 'Czech',
  ro: 'Romanian',
  el: 'Greek',
  uk: 'Ukrainian',
  ru: 'Russian',
  tr: 'Turkish',
  ar: 'Arabic',
  he: 'Hebrew',
  fa: 'Persian',
  hi: 'Hindi',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  vi: 'Vietnamese',
  id: 'Indonesian',
};

/**
 * @description Build the request of a translation.
 * @param {string} text - The text.
 * @param {string} language - A key of LANGUAGES.
 * @returns {object} The body.
 */
export function buildTranslateBody(text, language) {
  return {
    model: TRANSLATE_MODEL,
    messages: [
      {
        role: 'user',
        content: `Translate everything that follows into ${LANGUAGES[language]}:\n\n${text}`,
      },
    ],
    max_tokens: 8000,
  };
}

/**
 * @description Create the scene action handler.
 * @param {object} options - Options.
 * @param {object} options.client - The Cohere client.
 * @param {object} [options.usage] - The usage store.
 * @param {(err: CohereError, context: object) => void} [options.onFailure] - Failure hook.
 * @param {() => void} [options.onSuccess] - Success hook.
 * @param {() => number} [options.now] - Clock.
 * @returns {(params: object) => Promise<object>} The handler: `{ translation }`.
 */
export function createTranslateHandler({
  client,
  usage,
  onFailure = () => {},
  onSuccess = () => {},
  now = Date.now,
}) {
  return async function translate(fields = {}) {
    const text = String(fields?.text ?? '').trim();
    const language = String(fields?.language ?? '');
    if (!text) {
      throw new Error('The text to translate is empty');
    }
    if (!LANGUAGES[language]) {
      throw new Error(`Unknown target language: ${language || '(empty)'}`);
    }
    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(
        `The text is too long for Command A Translate (${text.length} characters, ${MAX_TEXT_LENGTH} at most)`,
      );
    }
    const started = now();
    try {
      const response = await client.chat(buildTranslateBody(text, language), {
        timeoutMs: TRANSLATE_TIMEOUT_MS,
      });
      const translation = answerText(response?.message?.content).trim();
      if (!translation) {
        throw new CohereError(ERROR_KINDS.SERVER, 'Cohere answered without any translation');
      }
      const ms = now() - started;
      logger.info(
        `Translated ${text.length} characters into ${LANGUAGES[language]} in ${(ms / 1000).toFixed(1)} s`,
      );
      usage?.recordSuccess({
        use: 'translate',
        model: TRANSLATE_MODEL,
        usage: usageOf(response?.usage),
        ms,
      });
      onSuccess();
      return { translation: translation.slice(0, MAX_OUTPUT_LENGTH) };
    } catch (err) {
      const error =
        err instanceof CohereError
          ? err
          : new CohereError(ERROR_KINDS.SERVER, err?.message ?? String(err));
      logger.warn(`Translation failed (${error.kind}): ${error.message}`);
      usage?.recordError({
        use: 'translate',
        model: TRANSLATE_MODEL,
        kind: error.kind,
        message: error.message,
      });
      onFailure(error, { use: 'translate', model: TRANSLATE_MODEL });
      throw error;
    }
  };
}
