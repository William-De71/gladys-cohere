import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCohereClient, ERROR_KINDS } from '../src/cohere-api.js';
import { buildTranslateBody, createTranslateHandler, LANGUAGES } from '../src/translate.js';
import { API_KEY, chatResponse, startFakeCohere } from './helpers/fake-cohere.js';

const setup = async (t) => {
  const api = await startFakeCohere();
  t.after(api.close);
  const client = createCohereClient({
    getApiKey: () => API_KEY,
    baseUrl: api.url,
    sleep: async () => {},
  });
  const recorded = { success: [], error: [], failures: [], successes: 0 };
  const handler = createTranslateHandler({
    client,
    usage: {
      recordSuccess: (entry) => recorded.success.push(entry),
      recordError: (entry) => recorded.error.push(entry),
    },
    onFailure: (err, context) => recorded.failures.push({ kind: err.kind, ...context }),
    onSuccess: () => {
      recorded.successes += 1;
    },
  });
  return { api, handler, recorded };
};

test('the prompt of the docs, Command A Translate, 23 languages', () => {
  assert.equal(Object.keys(LANGUAGES).length, 23);
  assert.deepEqual(buildTranslateBody('Bonjour', 'es'), {
    model: 'command-a-translate-08-2025',
    messages: [
      { role: 'user', content: 'Translate everything that follows into Spanish:\n\nBonjour' },
    ],
    max_tokens: 8000,
  });
});

test('returns the translation as its only output, counted as a call', async (t) => {
  const { api, handler, recorded } = await setup(t);
  api.reply('POST /v2/chat', {
    status: 200,
    body: chatResponse({
      content: [{ type: 'text', text: ' The washing machine has finished. ' }],
    }),
  });
  const outputs = await handler({ text: 'La machine à laver a terminé.', language: 'en' });
  assert.deepEqual(outputs, { translation: 'The washing machine has finished.' });
  assert.equal(api.requests[0].body.model, 'command-a-translate-08-2025');
  assert.equal(recorded.success[0].use, 'translate');
  assert.equal(recorded.successes, 1);
});

test('bad fields fail before any call; a failure is reported', async (t) => {
  const { api, handler, recorded } = await setup(t);
  await assert.rejects(handler({ text: ' ', language: 'en' }), /empty/);
  await assert.rejects(handler({ text: 'x', language: 'xx' }), /Unknown target language/);
  await assert.rejects(handler({ text: 'x'.repeat(20_001), language: 'en' }), /too long/);
  assert.equal(api.requests.length, 0);
  api.reply('POST /v2/chat', {
    status: 402,
    body: { message: 'Please add or update your payment method' },
  });
  await assert.rejects(
    handler({ text: 'x', language: 'en' }),
    (err) => err.kind === ERROR_KINDS.BILLING,
  );
  assert.deepEqual(recorded.failures, [
    { kind: 'billing', use: 'translate', model: 'command-a-translate-08-2025' },
  ]);
  api.reply('POST /v2/chat', { status: 200, body: chatResponse({ content: [] }) });
  await assert.rejects(
    handler({ text: 'x', language: 'en' }),
    (err) => err.kind === ERROR_KINDS.SERVER,
  );
});
