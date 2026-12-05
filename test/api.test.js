import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CohereError,
  createCohereClient,
  ERROR_KINDS,
  errorMessageOf,
  kindOf,
  maskKeys,
  parseRetryAfter,
} from '../src/cohere-api.js';
import { API_KEY, MODELS, startFakeCohere } from './helpers/fake-cohere.js';

const CHAT = 'POST /v2/chat';

const client = (api, options = {}) => {
  const waits = [];
  const instance = createCohereClient({
    getApiKey: () => options.key ?? API_KEY,
    baseUrl: api.url,
    sleep: async (ms) => {
      waits.push(ms);
    },
    now: () => 1_000_000,
    ...options,
  });
  return { instance, waits };
};

test('sends the key as a Bearer token, never streams, returns the JSON body', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  const { instance } = client(api);
  const body = await instance.chat({
    model: 'command-r7b-12-2024',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(body.message.content[0].text, 'Bonjour !');
  const sent = api.requests[0];
  assert.equal(sent.authorization, `Bearer ${API_KEY}`);
  assert.equal(sent.headers['x-client-name'], 'gladys-cohere');
  assert.equal(sent.body.stream, false);
  assert.deepEqual(await instance.models(), MODELS);
  assert.equal(api.requests[1].path, '/v1/models?endpoint=chat&page_size=1000');
});

test('models: follows next_page_token', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  api.reply('GET /v1/models', {
    status: 200,
    body: { models: MODELS.slice(0, 2), next_page_token: 'p2' },
  });
  api.reply('GET /v1/models', { status: 200, body: { models: MODELS.slice(2) } });
  const { instance } = client(api);
  assert.deepEqual(await instance.models(), MODELS);
  assert.match(api.requests[1].path, /page_token=p2/);
});

test('no key: fails before any request', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  const { instance } = client(api, { key: '' });
  await assert.rejects(
    instance.chat({}),
    (err) => err instanceof CohereError && err.kind === ERROR_KINDS.AUTH,
  );
  assert.equal(api.requests.length, 0);
});

test('a wrong key: kind auth, the captured message, the key never echoed', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  const { instance } = client(api, { key: 'wrongkey123' });
  await assert.rejects(
    instance.chat({}),
    (err) =>
      err.kind === ERROR_KINDS.AUTH &&
      /HTTP 401: Incorrect API key provided/.test(err.message) &&
      !err.message.includes('wrongkey'),
  );
});

test('retries a per-minute 429 and a 503, honouring Retry-After', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  api.reply(CHAT, {
    status: 429,
    headers: { 'retry-after': '2' },
    body: {
      message: 'You are past the per minute request limit, please wait and try again later.',
    },
  });
  api.reply(CHAT, { status: 503, body: { message: 'service unavailable' } });
  const { instance, waits } = client(api);
  const body = await instance.chat({ model: 'm', messages: [] });
  assert.equal(body.finish_reason, 'COMPLETE');
  assert.deepEqual(waits, [2000, 2000]);
  assert.equal(api.requests.length, 3);
});

test('the monthly calls of a trial key: kind quota, never retried', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  api.reply(CHAT, {
    status: 429,
    body: {
      message:
        "You are using a Trial key, which is limited to 1000 API calls / month. You can continue to use the Trial key for free or upgrade to a Production key with higher rate limits at 'https://dashboard.cohere.com/api-keys'.",
    },
  });
  const { instance, waits } = client(api);
  await assert.rejects(instance.chat({ model: 'm' }), (err) => err.kind === ERROR_KINDS.QUOTA);
  assert.deepEqual(waits, []);
  assert.equal(api.requests.length, 1);
});

test('a long Retry-After fails at once with the real reason', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  api.reply(CHAT, {
    status: 429,
    headers: { 'retry-after': '60' },
    body: { message: 'Please wait and try again later' },
  });
  const { instance, waits } = client(api);
  await assert.rejects(instance.chat({}), (err) => err.kind === ERROR_KINDS.RATE_LIMIT);
  assert.deepEqual(waits, []);
});

test('a body that is not JSON is a server error', async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  api.reply(CHAT, { status: 200, body: '<html>oops</html>' });
  const { instance } = client(api);
  await assert.rejects(
    instance.chat({}, { retries: false }),
    (err) => err.kind === ERROR_KINDS.SERVER,
  );
});

test('an unreachable API and a timeout', async () => {
  const unreachable = createCohereClient({
    getApiKey: () => API_KEY,
    baseUrl: 'http://127.0.0.1:1',
    sleep: async () => {},
  });
  await assert.rejects(
    unreachable.chat({}, { retries: false }),
    (err) => err.kind === ERROR_KINDS.UNREACHABLE,
  );
  const slow = createCohereClient({
    getApiKey: () => API_KEY,
    fetchImpl: async () => {
      const error = new Error('timeout');
      error.name = 'TimeoutError';
      throw error;
    },
  });
  await assert.rejects(
    slow.chat({}, { retries: false }),
    (err) => err.kind === ERROR_KINDS.TIMEOUT,
  );
});

test('kindOf: the statuses and messages of the error reference', () => {
  assert.equal(kindOf(401, 'invalid api token'), ERROR_KINDS.AUTH);
  assert.equal(
    kindOf(401, 'Your API key has expired. Please create a production key'),
    ERROR_KINDS.AUTH,
  );
  assert.equal(kindOf(402, 'Please add or update your payment method'), ERROR_KINDS.BILLING);
  assert.equal(
    kindOf(429, 'trial token rate limit exceeded, limit is 100000 tokens per minute'),
    ERROR_KINDS.RATE_LIMIT,
  );
  assert.equal(kindOf(429, 'limited to 1000 API calls / month'), ERROR_KINDS.QUOTA);
  assert.equal(kindOf(404, "model 'xyz' not found"), ERROR_KINDS.MODEL);
  assert.equal(kindOf(400, 'too many tokens: size limit exceeded'), ERROR_KINDS.REQUEST);
  assert.equal(kindOf(422, ''), ERROR_KINDS.REQUEST);
  assert.equal(kindOf(498, 'deny-listed token'), ERROR_KINDS.REQUEST);
  assert.equal(kindOf(500, ''), ERROR_KINDS.SERVER);
  assert.equal(kindOf(504, ''), ERROR_KINDS.TIMEOUT);
});

test('errorMessageOf, maskKeys and parseRetryAfter', () => {
  assert.equal(errorMessageOf({ id: 'x', message: 'invalid  api\ntoken' }), 'invalid api token');
  assert.equal(errorMessageOf('plain'), 'plain');
  assert.equal(errorMessageOf({ message: 'Bearer abc.def' }), 'Bearer ***');
  assert.equal(maskKeys('Authorization: Bearer xyz'), 'Authorization: Bearer ***');
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter(new Date(10_000).toUTCString(), 4000), 6000);
});
