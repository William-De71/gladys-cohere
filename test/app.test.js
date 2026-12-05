// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`) and a fake Cohere API
// (test/helpers/fake-cohere.js), a real HTTP server on 127.0.0.1. No test
// touches the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import {
  AI_CHAT_PURPOSES,
  validateAiCompletion,
  validateWidgetContent,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS, createApp, SCENE_ACTIONS } from '../src/app.js';
import { TRIGGERS } from '../src/events.js';
import { WIDGETS } from '../src/widgets.js';
import { API_KEY, chatResponse, startFakeCohere } from './helpers/fake-cohere.js';

const CHAT = 'POST /v2/chat';
const QUOTA = {
  status: 429,
  body: {
    message:
      'You are using a Trial key, which is limited to 1000 API calls / month. You can continue to use the Trial key for free or upgrade to a Production key.',
  },
};

const keyOf = (event) => event.key ?? event.event_key;

const start = async (t, config = { api_key: API_KEY }) => {
  const api = await startFakeCohere();
  const dir = await mkdtemp(join(tmpdir(), 'cohere-app-'));
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    baseUrl: api.url,
    sleep: async () => {},
    usageFile: join(dir, 'usage.json'),
    timeZone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.whenReady();
  t.after(async () => {
    app.usage.stop();
    await gladys.disconnect?.();
    await api.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { api, gladys, app };
};

test('connects: checks the key and the models without generating, status OK', async (t) => {
  const { api, gladys } = await start(t);
  assert.deepEqual(
    api.requests.map((r) => r.route),
    ['GET /v1/models'],
  );
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('without a key: status explains it, nothing is called', async (t) => {
  const { api, gladys } = await start(t, {});
  assert.equal(api.requests.length, 0);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /dashboard\.cohere\.com\/api-keys/);
});

test('answers the AI requests of the core with valid completions', async (t) => {
  const { api, gladys } = await start(t);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'Bonjour' }],
    tools: [
      { type: 'function', function: { name: 'x', parameters: { type: 'object', properties: {} } } },
    ],
    tool_choice: 'auto',
    purpose: AI_CHAT_PURPOSES.CHAT,
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  assert.deepEqual(validateAiCompletion(ack.data), []);
  assert.equal(ack.data.choices[0].message.content, 'Bonjour !');
  const body = api.requests.at(-1).body;
  assert.equal(body.model, 'command-a-plus-05-2026');
  assert.equal(body.tool_choice, undefined);
  assert.deepEqual(body.thinking, { type: 'disabled' });
});

test('the monthly calls spent: the ack fails, one error event, status explains, then recovery', async (t) => {
  const { api, gladys } = await start(t);
  for (let i = 0; i < 3; i += 1) {
    api.reply(CHAT, QUOTA);
  }
  for (let i = 0; i < 3; i += 1) {
    const ack = await gladys.fake.aiChat({
      messages: [{ role: 'user', content: 'x' }],
      purpose: 'chat',
    });
    assert.equal(ack.success, false);
  }
  assert.equal(api.requests.filter((r) => r.route === CHAT).length, 3, 'never retried');
  await tick();
  const errors = gladys.fake.sceneEvents.filter((event) => keyOf(event) === TRIGGERS.ERROR);
  assert.equal(errors.length, 1, JSON.stringify(gladys.fake.sceneEvents));
  assert.equal(JSON.stringify(errors[0]).includes('quota'), true);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /1 000 appels du mois/);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: 'chat',
  });
  assert.equal(ack.success, true);
  await tick();
  assert.ok(gladys.fake.sceneEvents.some((event) => keyOf(event) === TRIGGERS.RECOVERED));
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('quota_low is sent once when a trial key reaches 900 calls of the month', async (t) => {
  const { gladys, app } = await start(t);
  for (let i = 0; i < 899; i += 1) {
    app.usage.recordSuccess({ use: 'chat', model: 'm', usage: {}, ms: 1 });
  }
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  await tick();
  const warnings = gladys.fake.sceneEvents.filter((event) => keyOf(event) === TRIGGERS.QUOTA_LOW);
  assert.equal(warnings.length, 1, JSON.stringify(gladys.fake.sceneEvents));
  assert.match(JSON.stringify(warnings[0]), /"used":900/);
});

test('no quota_low with a production key', async (t) => {
  const { gladys, app } = await start(t, { api_key: API_KEY, key_type: 'production' });
  for (let i = 0; i < 950; i += 1) {
    app.usage.recordSuccess({ use: 'chat', model: 'm', usage: {}, ms: 1 });
  }
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  await tick();
  assert.ok(!gladys.fake.sceneEvents.some((event) => keyOf(event) === TRIGGERS.QUOTA_LOW));
});

test('the translation scene action returns its output', async (t) => {
  const { api, gladys } = await start(t);
  api.reply(CHAT, {
    status: 200,
    body: chatResponse({ content: [{ type: 'text', text: 'Die Waschmaschine ist fertig.' }] }),
  });
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.TRANSLATE, {
    text: 'La machine à laver a terminé.',
    language: 'de',
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  assert.deepEqual(ack.data.outputs, { translation: 'Die Waschmaschine ist fertig.' });
});

test('the test button answers with each model, its time and the calls left', async (t) => {
  const { gladys } = await start(t, { api_key: API_KEY, fast_model: 'command-r-08-2024' });
  const ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.equal(ack.success, true);
  const text = ack.data.message.fr;
  assert.match(text, /Discussion — Command A\+ a répondu en/);
  assert.match(text, /Routeur — Command R a répondu en/);
  assert.match(text, /Il reste environ 998 des 1000 appels du mois/);
  assert.match(text, /Clé d’essai : 1000 appels par mois/);
});

test('the widget counts what was asked, valid in every language', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  for (const language of ['en', 'fr', 'de', 'es']) {
    const ack = await gladys.fake.widgetGet(WIDGETS.USAGE, { language });
    assert.equal(ack.success, true);
    assert.deepEqual(validateWidgetContent(ack.data.content), [], language);
    const tiles = ack.data.content.components.filter((c) => c.type === 'value');
    assert.equal(tiles.length, 5);
    assert.equal(tiles[0].value, '2/1000');
    assert.equal(tiles[1].value, 2);
  }
});

test('a new configuration is applied and checked at once', async (t) => {
  const { gladys, app } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'command-does-not-exist',
  });
  assert.equal(app.getConfig().model, 'custom');
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /command-does-not-exist/);
});

test('a key refused at startup shows on the status', async (t) => {
  const { gladys } = await start(t, { api_key: 'revoked-key' });
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Cohere a refusé la clé/);
});
