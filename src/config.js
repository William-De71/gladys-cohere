// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the administrator in Gladys from the `config_schema` of the
// manifest; the SDK fetches it (`gladys.getConfig()`) and notifies every
// change (`gladys.onConfigUpdated()`). This module provides the defaults and
// normalizes what arrives, so the rest of the code never deals with
// `undefined`, a number typed as a string, or a model the select no longer
// offers.
// -----------------------------------------------------------------------------

/**
 * The models offered in the Configuration screen, with what the Cohere docs
 * say about them (docs.cohere.com/v2/docs/models, reasoning, image-inputs,
 * read on 2026-12-05). Cohere ids carry their date and have no "latest"
 * alias; "Other model" covers the rest and the successors.
 *
 *   - `reasoning` a hybrid reasoning model (the `thinking` parameter);
 *   - `images`    it reads the images of the chat;
 *   - `maxOutput` the largest answer it writes (the docs say "64k", "32k",
 *                 "8k", "4k": the round thousands are used, on the safe side).
 */
export const MODELS = {
  'command-a-plus-05-2026': {
    name: 'Command A+',
    reasoning: true,
    images: true,
    maxOutput: 64_000,
  },
  'command-a-reasoning-08-2025': {
    name: 'Command A Reasoning',
    reasoning: true,
    images: false,
    maxOutput: 32_000,
  },
  'command-a-03-2025': {
    name: 'Command A',
    reasoning: false,
    images: false,
    maxOutput: 8_000,
  },
  'command-r-08-2024': {
    name: 'Command R',
    reasoning: false,
    images: false,
    maxOutput: 4_000,
  },
  'command-r7b-12-2024': {
    name: 'Command R7B',
    reasoning: false,
    images: false,
    maxOutput: 4_000,
  },
};

/** The model of the translation scene action (8K in, 8K out, 23 languages). */
export const TRANSLATE_MODEL = 'command-a-translate-08-2025';
export const TRANSLATE_MODEL_NAME = 'Command A Translate';

/** The values of each select, in the order of the manifest. */
export const CHAT_MODELS = [
  'command-a-plus-05-2026',
  'command-a-03-2025',
  'command-a-reasoning-08-2025',
  'command-r-08-2024',
];
export const ROUTER_MODELS = ['command-r7b-12-2024', 'command-r-08-2024', 'command-a-03-2025'];

export const CUSTOM_MODEL = 'custom';

/** The reasoning levels of the configuration (`reasoning` select). */
export const REASONING_LEVELS = ['none', 'low', 'medium', 'high'];

/**
 * The thinking budget of each level (docs: reasoning, "Thinking Budgets"):
 * `high` is unlimited, as Cohere recommends.
 */
export const THINKING_BUDGETS = { low: 1024, medium: 4096, high: null };

/** The kinds of key (`key_type` select): a trial key has 1,000 calls a month. */
export const KEY_TYPES = ['trial', 'production'];
export const TRIAL_MONTHLY_CALLS = 1000;

/** A Cohere model id typed by hand. */
const MODEL_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,99}$/;

/** Bounds of the `max_tokens` field, mirrored by the manifest. */
export const MAX_TOKENS_MIN = 1024;
export const MAX_TOKENS_MAX = 32000;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // The Cohere API key. A `secret` field: no default, never logged.
  api_key: '',
  // Trial (free, 1,000 calls a month) or production (paid).
  key_type: 'trial',
  // The model of the chat, the scene `ai.ask` action and the weekly digest.
  model: 'command-a-plus-05-2026',
  // The model of the intent router, which runs before every chat turn and must
  // answer within 20 s.
  fast_model: 'command-r7b-12-2024',
  // The id used by a select set to "custom".
  custom_model: '',
  // Whether and how much the chat model thinks (reasoning models only).
  reasoning: 'none',
  // Output budget of one answer, without the thinking.
  max_tokens: 4096,
};

/**
 * @description Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] - Config returned by the SDK.
 * @returns {object} The normalized config.
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const customModel = String(config.custom_model ?? '').trim();
  return {
    api_key: String(config.api_key ?? '').trim(),
    key_type: KEY_TYPES.includes(config.key_type) ? config.key_type : DEFAULT_CONFIG.key_type,
    model: pickModel(config.model, CHAT_MODELS, DEFAULT_CONFIG.model),
    fast_model: pickModel(config.fast_model, ROUTER_MODELS, DEFAULT_CONFIG.fast_model),
    custom_model: MODEL_ID_PATTERN.test(customModel) ? customModel : '',
    reasoning: REASONING_LEVELS.includes(config.reasoning)
      ? config.reasoning
      : DEFAULT_CONFIG.reasoning,
    max_tokens: clampInteger(config.max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX),
  };
}

/**
 * @description The model id to call for a select value.
 * @param {object} config - The normalized config.
 * @param {'model'|'fast_model'} key - Which select.
 * @returns {string|null} The API model id, null when "custom" has no id.
 */
export function resolveModel(config, key) {
  const value = config[key];
  if (value === CUSTOM_MODEL) {
    return config.custom_model || null;
  }
  return value;
}

/**
 * @description The display name of a model id.
 * @param {string} id - An API model id.
 * @returns {string} "Command A+", or the id itself.
 */
export function presetName(id) {
  if (id === TRANSLATE_MODEL) {
    return TRANSLATE_MODEL_NAME;
  }
  return MODELS[id]?.name ?? id;
}

/**
 * @description The monthly calls of the key, null when unlimited.
 * @param {object} config - The normalized config.
 * @returns {number|null} 1,000 for a trial key.
 */
export function monthlyLimit(config) {
  return config.key_type === 'trial' ? TRIAL_MONTHLY_CALLS : null;
}

/**
 * @description The `thinking` to send for a model and a wanted level.
 * A known reasoning model gets it turned off for `none` (Cohere turns it on
 * by default), a budget for `low` / `medium` and no budget for `high`; a known
 * model without reasoning gets nothing; an unknown (custom) one gets nothing
 * for `none`, else the level as asked (a 400 makes the chat drop it).
 * @param {string|null} model - The model id.
 * @param {string} level - `none`, `low`, `medium` or `high`.
 * @returns {object|undefined} The `thinking` object, undefined to send none.
 */
export function thinkingFor(model, level) {
  const known = MODELS[model];
  if (known && !known.reasoning) {
    return undefined;
  }
  if (level === 'none' || !REASONING_LEVELS.includes(level)) {
    return known ? { type: 'disabled' } : undefined;
  }
  const budget = THINKING_BUDGETS[level];
  return budget ? { type: 'enabled', token_budget: budget } : { type: 'enabled' };
}

/**
 * @description The `max_tokens` to send: the configuration, raised to what the
 * caller asks, plus room for the thinking, bounded by the model.
 * @param {string|null} model - The model id.
 * @param {number} configured - The `max_tokens` of the configuration.
 * @param {number} [asked] - The `max_tokens` of the core request.
 * @param {object} [thinking] - The `thinking` sent.
 * @returns {number} Tokens.
 */
export function outputBudget(model, configured, asked = 0, thinking = undefined) {
  let wanted = Math.min(MAX_TOKENS_MAX, Math.max(configured, Number(asked) || 0));
  if (thinking?.type === 'enabled') {
    // The answer keeps its own budget next to the thinking (the docs advise
    // to leave at least 1K for the answer).
    wanted += thinking.token_budget ?? 16_000;
  }
  return Math.min(wanted, MODELS[model]?.maxOutput ?? MAX_TOKENS_MAX);
}

/**
 * @description A select value kept when offered by that select, else the default.
 * @param {unknown} value - The value.
 * @param {Array<string>} offered - The values of the select.
 * @param {string} fallback - The default.
 * @returns {string} A model id or "custom".
 */
function pickModel(value, offered, fallback) {
  if (value === CUSTOM_MODEL || offered.includes(value)) {
    return value;
  }
  return fallback;
}

/**
 * @description An integer within bounds.
 * @param {unknown} value - The value.
 * @param {number} min - The minimum.
 * @param {number} max - The maximum.
 * @returns {number} The integer.
 */
function clampInteger(value, min, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_CONFIG.max_tokens;
  }
  return Math.min(max, Math.max(min, number));
}
