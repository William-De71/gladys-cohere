import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_CHAT_PURPOSES, validateAiCompletion } from '@gladysassistant/integration-sdk';
import { buildBody, createChatHandler, useOf } from '../src/chat.js';
import { normalizeConfig } from '../src/config.js';
import { createCatalog } from '../src/catalog.js';
import { createCohereClient, ERROR_KINDS } from '../src/cohere-api.js';
import { API_KEY, chatResponse, startFakeCohere } from './helpers/fake-cohere.js';

const CHAT = 'POST /v2/chat';
const TOOLS = [
  {
    type: 'function',
    function: { name: 'device_set_value', parameters: { type: 'object', properties: {} } },
  },
  {
    type: 'function',
    function: { name: 'scene-start', parameters: { type: 'object', properties: {} } },
  },
];
const IMAGE = {
  role: 'user',
  content: [
    { type: 'text', text: 'Que vois-tu ?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } },
  ],
};

const setup = async (t, raw = {}) => {
  const api = await startFakeCohere();
  t.after(api.close);
  const config = normalizeConfig({ api_key: API_KEY, ...raw });
  const client = createCohereClient({
    getApiKey: () => config.api_key,
    baseUrl: api.url,
    sleep: async () => {},
  });
  const catalog = createCatalog({ fetchModels: () => client.models() });
  const recorded = { success: [], error: [], failures: [], successes: 0 };
  const usage = {
    recordSuccess: (entry) => recorded.success.push(entry),
    recordError: (entry) => recorded.error.push(entry),
  };
  const handler = createChatHandler({
    client,
    getConfig: () => config,
    catalog,
    usage,
    onFailure: (err, context) => recorded.failures.push({ kind: err.kind, ...context }),
    onSuccess: () => {
      recorded.successes += 1;
    },
  });
  const chats = () => api.requests.filter((request) => request.route === CHAT);
  return { api, handler, recorded, config, chats };
};

test('the router gets the fast model without tools; the chat the main model with tools', async (t) => {
  const { handler, recorded, chats } = await setup(t);
  await handler({
    messages: [
      { role: 'system', content: 'Classify' },
      { role: 'user', content: 'Allume' },
    ],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  const router = chats()[0].body;
  assert.equal(router.model, 'command-r7b-12-2024');
  assert.equal(router.thinking, undefined, 'Command R7B does not reason');
  assert.equal(router.tools, undefined);
  assert.equal(router.max_tokens, 4000);
  assert.equal(router.stream, false);

  const answer = await handler({
    messages: [{ role: 'user', content: 'Allume le salon' }],
    tools: TOOLS,
    tool_choice: 'required',
    max_tokens: 2000,
    purpose: AI_CHAT_PURPOSES.CHAT,
    categories: ['devices'],
  });
  const chat = chats()[1].body;
  assert.equal(chat.model, 'command-a-plus-05-2026');
  assert.deepEqual(chat.thinking, { type: 'disabled' }, 'Cohere thinks by default: turned off');
  assert.equal(chat.tool_choice, 'REQUIRED');
  assert.equal(chat.tools.length, 2);
  assert.match(chat.tools[1].function.name, /^scene_start_/);
  assert.equal(chat.max_tokens, 4096);
  assert.equal(chat.purpose, undefined);
  assert.equal(chat.categories, undefined);
  assert.deepEqual(validateAiCompletion(answer), []);
  assert.equal(answer.choices[0].message.content, 'Bonjour !');
  assert.equal(recorded.successes, 2);
  assert.deepEqual(
    recorded.success.map((entry) => [entry.use, entry.model, entry.usage.prompt_tokens]),
    [
      ['router', 'command-r7b-12-2024', 1800],
      ['chat', 'command-a-plus-05-2026', 1800],
    ],
  );
});

test('a tool call answered with an alias reaches the core with its real name', async (t) => {
  const { api, handler } = await setup(t);
  api.reply(CHAT, (request) => ({
    status: 200,
    body: chatResponse(
      {
        tool_plan: 'I will start the scene.',
        tool_calls: [
          {
            id: 'scene_x1',
            type: 'function',
            function: { name: request.body.tools[1].function.name, arguments: '{}' },
          },
        ],
      },
      { finish_reason: 'TOOL_CALL' },
    ),
  }));
  const answer = await handler({
    messages: [{ role: 'user', content: 'Lance la scène' }],
    tools: TOOLS,
    purpose: 'chat',
  });
  assert.equal(answer.choices[0].message.tool_calls[0].function.name, 'scene-start');
  assert.equal(answer.choices[0].finish_reason, 'tool_calls');
  assert.deepEqual(validateAiCompletion(answer), []);
});

test('reasoning levels: budgets for the reasoning models, room for the answer kept', () => {
  const request = { messages: [{ role: 'user', content: 'x' }], purpose: 'chat' };
  const low = buildBody(request, normalizeConfig({ reasoning: 'low' })).body;
  assert.deepEqual(low.thinking, { type: 'enabled', token_budget: 1024 });
  assert.equal(low.max_tokens, 5120);
  const high = buildBody(
    request,
    normalizeConfig({ reasoning: 'high', model: 'command-a-reasoning-08-2025' }),
  ).body;
  assert.deepEqual(high.thinking, { type: 'enabled' });
  assert.equal(high.max_tokens, 20096);
  const plain = buildBody(
    request,
    normalizeConfig({ reasoning: 'high', model: 'command-a-03-2025' }),
  ).body;
  assert.equal(plain.thinking, undefined);
  assert.equal(plain.max_tokens, 4096);
  const router = buildBody(
    { ...request, purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION },
    normalizeConfig({ reasoning: 'high', fast_model: 'custom', custom_model: 'new-model' }),
  ).body;
  assert.equal(router.model, 'new-model');
  assert.equal(router.thinking, undefined, 'the router never thinks');
});

test('tool_choice none, auto and a forced function', () => {
  const base = { messages: [{ role: 'user', content: 'x' }], tools: TOOLS, purpose: 'chat' };
  const config = normalizeConfig();
  assert.equal(buildBody({ ...base, tool_choice: 'none' }, config).body.tool_choice, 'NONE');
  assert.equal(buildBody({ ...base, tool_choice: 'auto' }, config).body.tool_choice, undefined);
  const forced = buildBody(
    { ...base, tool_choice: { type: 'function', function: { name: 'scene-start' } } },
    config,
  ).body;
  assert.equal(forced.tool_choice, 'REQUIRED');
  assert.equal(forced.tools.length, 1);
  assert.match(forced.tools[0].function.name, /^scene_start_/);
  const none = buildBody({ messages: [], tool_choice: 'required', purpose: 'chat' }, config).body;
  assert.equal(none.tools, undefined);
  assert.equal(none.tool_choice, undefined);
});

test('the purposes are counted as router, digest or chat', () => {
  assert.equal(useOf(AI_CHAT_PURPOSES.INTENT_CLASSIFICATION), 'router');
  assert.equal(useOf(AI_CHAT_PURPOSES.WEEKLY_DIGEST), 'digest');
  assert.equal(useOf(AI_CHAT_PURPOSES.CHAT), 'chat');
  assert.equal(useOf(undefined), 'chat');
});

test('a model that refuses thinking is asked again without it, then never', async (t) => {
  const { api, handler, chats } = await setup(t, {
    model: 'custom',
    custom_model: 'command-x-new',
    reasoning: 'low',
  });
  api.reply(CHAT, {
    status: 400,
    body: { message: 'invalid request: thinking is not supported for this model' },
  });
  const answer = await handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  assert.equal(answer.choices[0].message.content, 'Bonjour !');
  assert.deepEqual(chats()[0].body.thinking, { type: 'enabled', token_budget: 1024 });
  assert.equal(chats()[1].body.thinking, undefined);
  assert.equal(chats()[1].body.max_tokens, 4096);
  await handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  assert.equal(chats()[2].body.thinking, undefined);
  assert.equal(chats().length, 3);
});

test('failures are thrown (the core names them), counted and reported', async (t) => {
  const { api, handler, recorded } = await setup(t);
  api.reply(CHAT, { status: 404, body: { message: "model 'x' not found" } });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.MODEL,
  );
  assert.deepEqual(recorded.failures, [
    { kind: 'model', use: 'chat', model: 'command-a-plus-05-2026' },
  ]);
  assert.equal(recorded.error[0].kind, 'model');
});

test('a generation stopped by Cohere (ERROR / TIMEOUT with HTTP 200) is a failure', async (t) => {
  const { api, handler } = await setup(t);
  api.reply(CHAT, { status: 200, body: chatResponse(undefined, { finish_reason: 'ERROR' }) });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.SERVER,
  );
  api.reply(CHAT, { status: 200, body: chatResponse(undefined, { finish_reason: 'TIMEOUT' }) });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.TIMEOUT,
  );
  api.reply(CHAT, { status: 200, body: chatResponse({ content: [] }) });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.SERVER,
    'never an empty turn',
  );
});

test('images go to Command A+, a text-only model refuses them without calling', async (t) => {
  const { handler, chats } = await setup(t);
  await handler({ messages: [IMAGE], purpose: 'chat' });
  assert.equal(chats()[0].body.messages[0].content[1].type, 'image_url');
  const other = await setup(t, { model: 'command-a-03-2025' });
  await assert.rejects(
    other.handler({ messages: [IMAGE], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.REQUEST && /cannot read images/.test(err.message),
  );
  assert.equal(other.chats().length, 0);
});

test('an answer cut before any text fails clearly; a cut text is still returned', async (t) => {
  const { api, handler } = await setup(t);
  api.reply(CHAT, {
    status: 200,
    body: chatResponse(
      { content: [{ type: 'thinking', thinking: 'long…' }] },
      { finish_reason: 'MAX_TOKENS' },
    ),
  });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.REQUEST && /max_tokens/.test(err.message),
  );
  api.reply(CHAT, {
    status: 200,
    body: chatResponse(
      { content: [{ type: 'text', text: 'Début' }] },
      { finish_reason: 'MAX_TOKENS' },
    ),
  });
  const answer = await handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  assert.equal(answer.choices[0].message.content, 'Début');
  assert.equal(answer.choices[0].finish_reason, 'length');
});

test('a custom model without id fails without calling Cohere', async (t) => {
  const { handler, chats } = await setup(t, { model: 'custom', custom_model: '' });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.MODEL,
  );
  assert.equal(chats().length, 0);
});
