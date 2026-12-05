// -----------------------------------------------------------------------------
// Client of the Cohere API (https://api.cohere.com).
//
// Plain fetch, no SDK: two endpoints only —
//   - POST /v2/chat     the assistant, the translation action, the test button
//   - GET  /v1/models   the chat models of the key (also the key check)
//
// Every call runs under a deadline. A 429 of the per-minute limit or a 5xx is
// retried while the deadline leaves room for it, honouring Retry-After; the
// monthly limit of a trial key (1,000 calls a month) and anything else fail at
// once with a CohereError that says what went wrong without echoing the key.
//
// Error bodies are `{ id, message }` (docs: reference/errors; a wrong key was
// captured on 2026-12-05: 401 "Incorrect API key provided: ****…").
// -----------------------------------------------------------------------------

export const DEFAULT_BASE_URL = 'https://api.cohere.com';

/** The error kinds, also the `kind` variable of the `error` scene trigger. */
export const ERROR_KINDS = {
  AUTH: 'auth',
  BILLING: 'billing',
  QUOTA: 'quota',
  RATE_LIMIT: 'rate_limit',
  MODEL: 'model',
  REQUEST: 'request',
  SERVER: 'server',
  UNREACHABLE: 'unreachable',
  TIMEOUT: 'timeout',
};

const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 8000;
const MAX_ATTEMPTS = 3;

export class CohereError extends Error {
  /**
   * @param {string} kind - One of ERROR_KINDS.
   * @param {string} message - What went wrong (never the key).
   * @param {object} [details] - `{ status, retryAfterMs }`.
   */
  constructor(kind, message, { status = null, retryAfterMs = null } = {}) {
    super(message);
    this.name = 'CohereError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * @description The kind of a failure, from its HTTP status and its message.
 * @param {number} status - The HTTP status.
 * @param {string} [message] - The `message` of the error body.
 * @returns {string} One of ERROR_KINDS.
 */
export function kindOf(status, message = '') {
  const text = String(message ?? '');
  if (status === 401) {
    // "Your API key has expired. Please create a production key…" is a 401 too.
    return ERROR_KINDS.AUTH;
  }
  if (status === 402 || /billing|payment method/i.test(text)) {
    return ERROR_KINDS.BILLING;
  }
  if (status === 429) {
    // The monthly calls of a trial key are spent: retrying changes nothing
    // until the next month or a production key.
    return /month/i.test(text) ? ERROR_KINDS.QUOTA : ERROR_KINDS.RATE_LIMIT;
  }
  if (status === 404 || (status === 403 && /model/i.test(text))) {
    return ERROR_KINDS.MODEL;
  }
  if (status === 403) {
    return ERROR_KINDS.AUTH;
  }
  if (status === 408 || status === 504) {
    return ERROR_KINDS.TIMEOUT;
  }
  if (status >= 500) {
    return ERROR_KINDS.SERVER;
  }
  // 400 bad request ("too many tokens" included), 422, 498 deny-listed token,
  // 499 cancelled: this request only.
  return ERROR_KINDS.REQUEST;
}

/**
 * @description Hide what looks like a key.
 * @param {string} text - A text.
 * @returns {string} The text, keys masked.
 */
export function maskKeys(text) {
  return String(text ?? '').replace(/Bearer\s+\S+/gi, 'Bearer ***');
}

/**
 * @description The message of an error body, short and without secrets.
 * @param {unknown} body - The parsed body, or the raw text.
 * @returns {string} The message.
 */
export function errorMessageOf(body) {
  let message = '';
  if (typeof body === 'string') {
    message = body;
  } else if (body && typeof body === 'object') {
    const candidate = body.message ?? body.error?.message ?? body.error;
    message = typeof candidate === 'string' ? candidate : JSON.stringify(candidate ?? '');
  }
  return maskKeys(message).replace(/\s+/g, ' ').trim().slice(0, 300);
}

/**
 * @description Milliseconds asked by a Retry-After header.
 * @param {string|null} value - The header.
 * @param {number} now - Now (ms).
 * @returns {number|null} Milliseconds, null when absent or unreadable.
 */
export function parseRetryAfter(value, now = Date.now()) {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/**
 * @description Build a client.
 * @param {object} options - Options.
 * @param {() => string} options.getApiKey - The current API key.
 * @param {string} [options.baseUrl] - The API root (tests point it to a fake).
 * @param {typeof fetch} [options.fetchImpl] - fetch.
 * @param {(ms: number) => Promise<void>} [options.sleep] - Waiting (tests skip it).
 * @param {() => number} [options.now] - Clock.
 * @returns {object} `{ chat, models }`.
 */
export function createCohereClient({
  getApiKey,
  baseUrl = DEFAULT_BASE_URL,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}) {
  const root = baseUrl.replace(/\/+$/, '');

  /**
   * @description One HTTP call, retried on 429 (per minute) / 5xx / network
   * while the deadline allows.
   * @param {string} method - GET or POST.
   * @param {string} path - Path.
   * @param {object} [options] - `{ body, timeoutMs, retries }`.
   * @returns {Promise<object>} The parsed JSON body.
   */
  async function request(method, path, { body, timeoutMs = 30_000, retries = true } = {}) {
    const apiKey = getApiKey();
    if (!apiKey) {
      throw new CohereError(ERROR_KINDS.AUTH, 'No Cohere API key in the configuration');
    }
    const deadline = now() + timeoutMs;
    let lastError = null;
    for (let attempt = 1; attempt <= (retries ? MAX_ATTEMPTS : 1); attempt += 1) {
      const remaining = deadline - now();
      if (remaining <= 0) {
        break;
      }
      try {
        return await once(method, path, body, apiKey, remaining);
      } catch (err) {
        lastError = err;
        const retryable =
          err.kind === ERROR_KINDS.RATE_LIMIT ||
          err.kind === ERROR_KINDS.SERVER ||
          err.kind === ERROR_KINDS.UNREACHABLE;
        if (!retryable || !retries || attempt === MAX_ATTEMPTS) {
          throw err;
        }
        const wait = err.retryAfterMs ?? RETRY_BASE_MS * 2 ** (attempt - 1);
        // A long wait, or no room left for the wait and a useful answer:
        // fail now with the real reason rather than later with a timeout.
        if (wait > RETRY_MAX_MS || now() + wait + 1000 >= deadline) {
          throw err;
        }
        await sleep(wait);
      }
    }
    throw (
      lastError ??
      new CohereError(ERROR_KINDS.TIMEOUT, `No answer within ${Math.round(timeoutMs / 1000)} s`)
    );
  }

  async function once(method, path, body, apiKey, timeoutMs) {
    let response;
    try {
      response = await fetchImpl(`${root}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          // Shown in the Cohere dashboard (header documented in the reference).
          'X-Client-Name': 'gladys-cohere',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new CohereError(
          ERROR_KINDS.TIMEOUT,
          `No answer within ${Math.round(timeoutMs / 1000)} s`,
        );
      }
      throw new CohereError(
        ERROR_KINDS.UNREACHABLE,
        `Cannot reach the Cohere API (${err?.cause?.code ?? err?.message ?? 'network error'})`,
      );
    }
    const text = await response.text().catch(() => '');
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!response.ok) {
      const message = errorMessageOf(parsed ?? text) || response.statusText || 'error';
      throw new CohereError(
        kindOf(response.status, message),
        `HTTP ${response.status}: ${message}`,
        {
          status: response.status,
          retryAfterMs: parseRetryAfter(response.headers.get('retry-after'), now()),
        },
      );
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new CohereError(
        ERROR_KINDS.SERVER,
        'The Cohere API answered something that is not JSON',
        { status: response.status },
      );
    }
    return parsed;
  }

  return {
    /**
     * @description POST /v2/chat (never streamed).
     * @param {object} body - A chat request.
     * @param {object} [options] - `{ timeoutMs, retries }`.
     * @returns {Promise<object>} The chat response.
     */
    chat(body, options) {
      return request('POST', '/v2/chat', { ...options, body: { ...body, stream: false } });
    },
    /**
     * @description GET /v1/models?endpoint=chat: the chat models of the key
     * (proves the key is valid). Follows `next_page_token`, a few pages at most.
     * @param {object} [options] - `{ timeoutMs }`.
     * @returns {Promise<Array<object>>} The models.
     */
    async models(options) {
      const models = [];
      let token = null;
      for (let page = 0; page < 5; page += 1) {
        const query = new URLSearchParams({ endpoint: 'chat', page_size: '1000' });
        if (token) {
          query.set('page_token', token);
        }
        const body = await request('GET', `/v1/models?${query}`, {
          timeoutMs: 15_000,
          retries: false,
          ...options,
        });
        if (Array.isArray(body?.models)) {
          models.push(...body.models);
        }
        token = typeof body?.next_page_token === 'string' && body.next_page_token;
        if (!token) {
          break;
        }
      }
      return models;
    },
  };
}
