// -----------------------------------------------------------------------------
// Connection status and the "Test the connection" action.
//
// The status shown in the Configuration screen says whether Cohere can
// answer: a key is there, Cohere accepts it and both chosen models are in its
// list of chat models (GET /v1/models, which generates nothing). Only the
// test action asks for a real answer, on purpose: with a trial key, each
// model tested is one of the 1,000 calls of the month.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { monthlyLimit, resolveModel, thinkingFor } from './config.js';
import { CohereError, ERROR_KINDS } from './cohere-api.js';
import { usageOf } from './convert.js';
import { all, t } from './i18n.js';

const logger = createLogger({ name: 'connection' });

const TEST_TIMEOUT_MS = 25_000;
const ROLES = [
  ['chat', 'model'],
  ['router', 'fast_model'],
];

/**
 * @description The localized reason of a failure.
 * @param {unknown} err - The error.
 * @param {string} [name] - The display name of the model concerned.
 * @returns {object} `{ en, fr, de, es }`.
 */
export function failureMessage(err, name) {
  const kind = err instanceof CohereError ? err.kind : ERROR_KINDS.SERVER;
  switch (kind) {
    case ERROR_KINDS.AUTH:
      return all('statusBadKey');
    case ERROR_KINDS.BILLING:
      return all('statusBilling');
    case ERROR_KINDS.QUOTA:
      return all('statusQuota');
    case ERROR_KINDS.MODEL:
      return all('statusNoModel', { model: name ?? '?' });
    case ERROR_KINDS.RATE_LIMIT:
      return all('statusRateLimited');
    case ERROR_KINDS.UNREACHABLE:
    case ERROR_KINDS.TIMEOUT:
      return all('statusUnreachable');
    default:
      return all('statusApiError', { detail: err?.message ?? String(err) });
  }
}

/**
 * @description Check the configuration against Cohere, without generating text.
 * @param {object} client - The Cohere client.
 * @param {object} catalog - The model catalog.
 * @param {object} config - The normalized config.
 * @returns {Promise<{ ok: boolean, message?: object, warnings: Array<object> }>} The result.
 */
export async function checkConnection(client, catalog, config) {
  if (!config.api_key) {
    return { ok: false, message: all('statusNoKey'), warnings: [] };
  }
  const warnings = [];
  for (const [, field] of ROLES) {
    if (!resolveModel(config, field)) {
      return { ok: false, message: all('statusNoCustom'), warnings };
    }
  }
  try {
    catalog.accept(await client.models());
  } catch (err) {
    logger.warn(`Key check failed: ${err?.message ?? err}`);
    return { ok: false, message: failureMessage(err), warnings };
  }
  for (const model of new Set(ROLES.map(([, field]) => resolveModel(config, field)))) {
    const entry = catalog.lookup(model);
    if (catalog.loaded() && !entry) {
      return { ok: false, message: all('statusNoModel', { model }), warnings };
    }
    if (entry?.deprecated) {
      warnings.push(all('statusDeprecated', { model: catalog.name(model) }));
    }
  }
  if (monthlyLimit(config)) {
    warnings.push(all('statusTrial', { limit: monthlyLimit(config) }));
  }
  return { ok: true, warnings };
}

/**
 * @description The "Test the connection" action: one tiny real answer from
 * each model.
 * @param {object} client - The Cohere client.
 * @param {object} catalog - The model catalog.
 * @param {object} config - The normalized config.
 * @param {object} [options] - Options.
 * @param {() => number} [options.now] - Clock.
 * @param {object} [options.usage] - The usage store: a test is a call too.
 * @returns {Promise<object>} The message shown under the button, `{ en, fr, de, es }`.
 */
export async function testConnection(client, catalog, config, { now = Date.now, usage } = {}) {
  if (!config.api_key) {
    return all('statusNoKey');
  }
  const lines = [];
  const tested = new Map();
  for (const [role, field] of ROLES) {
    const model = resolveModel(config, field);
    if (!model) {
      lines.push((language) => `${t(`role_${role}`, language)} — ${t('statusNoCustom', language)}`);
      continue;
    }
    if (tested.has(model)) {
      const same = tested.get(model);
      lines.push((language) => `${t(`role_${role}`, language)} — ${same(language)}`);
      continue;
    }
    const name = catalog.name(model);
    const started = now();
    let line;
    try {
      const thinking = thinkingFor(model, 'none');
      const response = await client.chat(
        {
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
          ...(thinking ? { thinking } : {}),
        },
        { timeoutMs: TEST_TIMEOUT_MS, retries: false },
      );
      const ms = now() - started;
      usage?.recordSuccess({ use: 'test', model, usage: usageOf(response?.usage), ms });
      line = (language) =>
        t('testAnswered', language, {
          model: name,
          seconds: (ms / 1000).toLocaleString(language, { maximumFractionDigits: 1 }),
        });
    } catch (err) {
      logger.warn(`Test of ${model} failed: ${err?.message ?? err}`);
      const reason = failureMessage(err, name);
      line = (language) => reason[language];
    }
    tested.set(model, line);
    lines.push((language) => `${t(`role_${role}`, language)} — ${line(language)}`);
  }
  const limit = monthlyLimit(config);
  if (limit && usage) {
    const used = usage.snapshot().month_calls;
    lines.push((language) =>
      t('testCallsLeft', language, { left: Math.max(0, limit - used), limit }),
    );
  }
  return all((language) => lines.map((line) => line(language)).join('\n'));
}
