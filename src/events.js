// -----------------------------------------------------------------------------
// Scene triggers: the assistant of Gladys stops working when Cohere refuses
// the key, a limit is reached or the API is down — and Gladys never falls
// back to Gladys Plus on its own. These triggers let a scene tell the
// administrator (by SMS, Telegram…):
//
//   - `error`        Cohere failed after working (or at the first request),
//                    or failed in another way than the last time;
//   - `recovered`    Cohere answers again after an `error`;
//   - `quota_low`    a trial key used 90 % of its 1,000 calls of the month
//                    (once a month), before the assistant stops.
//
// One event per transition, never a repeat: a failing chat that the user
// retries ten times gives one `error`. A refused request (HTTP 400, a model
// that cannot read an image…) is about that request, not the provider: it
// starts nothing.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ERROR_KINDS } from './cohere-api.js';

const logger = createLogger({ name: 'events' });

export const TRIGGERS = { ERROR: 'error', RECOVERED: 'recovered', QUOTA_LOW: 'quota_low' };

/** The share of the monthly calls that sends `quota_low`. */
export const QUOTA_WARNING_RATIO = 0.9;

/**
 * @description Build the trigger state machine.
 * @param {object} options - Options.
 * @param {(key: string, data: object) => Promise<unknown>} options.publish - `gladys.publishSceneEvent`.
 * @param {() => number} [options.now] - Clock.
 * @returns {{ failure: Function, success: Function, quota: Function, state: Function }} The hooks.
 */
export function createEvents({ publish, now = Date.now }) {
  // null: no failure reported; else { kind, since }.
  let failing = null;

  const send = (key, data) => {
    Promise.resolve()
      .then(() => publish(key, data))
      .catch((err) => logger.warn(`Scene event ${key} not published: ${err?.message ?? err}`));
  };

  return {
    /**
     * @description A request failed.
     * @param {{ kind: string, message: string }} error - The CohereError.
     * @param {{ use: string, model?: string }} context - What it was for.
     */
    failure(error, { use, model } = {}) {
      if (error?.kind === ERROR_KINDS.REQUEST) {
        return;
      }
      if (failing && failing.kind === error.kind) {
        return;
      }
      failing = { kind: error.kind, since: failing?.since ?? now() };
      send(TRIGGERS.ERROR, {
        kind: error.kind,
        message: String(error.message ?? '').slice(0, 300),
        use: use ?? 'chat',
        model: model ?? null,
      });
    },

    /** @description A request was answered. */
    success() {
      if (!failing) {
        return;
      }
      const minutes = Math.max(0, Math.round((now() - failing.since) / 60000));
      failing = null;
      send(TRIGGERS.RECOVERED, { down_minutes: minutes });
    },

    /**
     * @description Send `quota_low` once a month when the calls of the month
     * reach 90 % of the limit of the key.
     * @param {object} quota - `{ used, limit, month, warned, markWarned }`.
     * @returns {boolean} Whether the event was sent.
     */
    quota({ used, limit, month, warned, markWarned }) {
      if (!limit || warned === month || used < Math.ceil(limit * QUOTA_WARNING_RATIO)) {
        return false;
      }
      markWarned(month);
      send(TRIGGERS.QUOTA_LOW, {
        used,
        limit,
        left: Math.max(0, limit - used),
        percent: Math.min(100, Math.round((used / limit) * 100)),
      });
      return true;
    },

    /**
     * @description The current state, for the widget and the tests.
     * @returns {object|null} `{ kind, since }` or null.
     */
    state() {
      return failing;
    },
  };
}
