import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAiCompletion } from '@gladysassistant/integration-sdk';
import {
  answerText,
  cohereToolName,
  hasImages,
  MISSING_OUTPUT,
  textOf,
  toCohereMessages,
  toCohereToolChoice,
  toCohereTools,
  toolNameMap,
  toOpenAiCompletion,
  usageOf,
} from '../src/convert.js';
import { chatResponse } from './helpers/fake-cohere.js';

const call = (id, name = 'device_set_value', args = '{}') => ({
  id,
  type: 'function',
  function: { name, arguments: args },
});

test('a tool-calling turn of the core goes through, system first, calls and results paired', () => {
  const messages = toCohereMessages([
    { role: 'system', content: 'You are Gladys.' },
    { role: 'user', content: 'Allume le salon' },
    { role: 'developer', content: [{ type: 'text', text: 'Be brief.' }] },
    { role: 'assistant', content: 'Je regarde.', tool_calls: [] },
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        call('call_abc', 'device_set_value', '{"room":"salon"}'),
        {
          id: 'toolu_02',
          type: 'function',
          function: { name: 'device_get_state', arguments: { room: 'salon' } },
        },
      ],
    },
    { role: 'tool', tool_call_id: 'call_abc', content: 'ok' },
    { role: 'tool', tool_call_id: 'toolu_02', content: [{ type: 'text', text: '{"on":true}' }] },
    { role: 'function', content: 'legacy' },
  ]);
  assert.deepEqual(messages, [
    { role: 'system', content: 'You are Gladys.\n\nBe brief.' },
    { role: 'user', content: 'Allume le salon' },
    { role: 'assistant', content: 'Je regarde.' },
    {
      role: 'assistant',
      tool_calls: [
        call('call_abc', 'device_set_value', '{"room":"salon"}'),
        call('toolu_02', 'device_get_state', '{"room":"salon"}'),
      ],
    },
    { role: 'tool', tool_call_id: 'call_abc', content: [{ type: 'text', text: 'ok' }] },
    { role: 'tool', tool_call_id: 'toolu_02', content: '{"on":true}' },
  ]);
});

test('placeholder ids, lone calls, orphan results, empty results and duplicate ids are repaired', () => {
  const messages = toCohereMessages([
    { role: 'tool', tool_call_id: 'orphan', content: '{}' },
    { role: 'assistant', content: null, tool_calls: [call('unknown'), call('tool_call_unknown')] },
    { role: 'tool', tool_call_id: 'unknown', content: '{"a":1}' },
    { role: 'tool', tool_call_id: 'unknown', content: '' },
    { role: 'assistant', content: '', tool_calls: [call('dup'), call('dup'), call('x', '')] },
    { role: 'tool', tool_call_id: 'dup', content: '{"b":2}' },
    { role: 'user', content: 'suite' },
    { role: 'assistant', content: '' },
    { role: 'user', content: '' },
  ]);
  const [first, r1, r2, second, r3, lone, user] = messages;
  assert.equal(messages.length, 7);
  assert.match(first.tool_calls[0].id, /^call_[0-9a-f]{24}$/);
  assert.notEqual(first.tool_calls[0].id, first.tool_calls[1].id);
  assert.equal(r1.tool_call_id, first.tool_calls[0].id);
  assert.equal(r2.tool_call_id, first.tool_calls[1].id);
  assert.equal(r2.content, MISSING_OUTPUT);
  assert.equal(second.tool_calls.length, 2);
  assert.notEqual(second.tool_calls[0].id, second.tool_calls[1].id);
  assert.equal(r3.tool_call_id, 'dup');
  assert.deepEqual(lone, {
    role: 'tool',
    tool_call_id: second.tool_calls[1].id,
    content: MISSING_OUTPUT,
  });
  assert.deepEqual(user, { role: 'user', content: 'suite' });
});

test('images pass as image_url parts; text-only parts are joined', () => {
  const image = [
    { type: 'text', text: 'Que vois-tu ?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AA', detail: 'low' } },
    { type: 'image_url', image_url: 'https://x/y.png' },
  ];
  assert.equal(hasImages([{ role: 'user', content: image }]), true);
  assert.equal(hasImages([{ role: 'user', content: 'x' }]), false);
  assert.deepEqual(toCohereMessages([{ role: 'user', content: image }])[0].content, [
    { type: 'text', text: 'Que vois-tu ?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AA', detail: 'low' } },
    { type: 'image_url', image_url: { url: 'https://x/y.png' } },
  ]);
  assert.equal(
    toCohereMessages([{ role: 'user', content: ['a', { type: 'text', text: 'b' }] }])[0].content,
    'a\nb',
  );
  assert.equal(textOf([{ type: 'text', text: 'a' }, 'b', { type: 'x' }]), 'ab');
});

test('tool names Cohere refuses get a stable alias, mapped back in the answer', () => {
  assert.equal(cohereToolName('device_set_value'), 'device_set_value');
  const alias = cohereToolName('scene-start');
  assert.match(alias, /^scene_start_[0-9a-f]{8}$/);
  assert.equal(cohereToolName('scene-start'), alias);
  assert.match(cohereToolName('3d-print'), /^t_3d_print_[0-9a-f]{8}$/);
  const tools = toCohereTools([
    { type: 'function', function: { name: 'scene-start', description: 'Start', parameters: [] } },
    { type: 'function', function: { name: 'ok_tool', parameters: { type: 'object' } } },
    { type: 'function', function: { name: 'bad name!' } },
    { type: 'other' },
  ]);
  assert.deepEqual(tools, [
    {
      type: 'function',
      function: {
        name: alias,
        parameters: { type: 'object', properties: {} },
        description: 'Start',
      },
    },
    { type: 'function', function: { name: 'ok_tool', parameters: { type: 'object' } } },
  ]);
  const names = toolNameMap(['scene-start', 'ok_tool']);
  assert.deepEqual([...names], [[alias, 'scene-start']]);
  const completion = toOpenAiCompletion(
    chatResponse(
      { tool_plan: 'I will start it.', tool_calls: [call('scene_1', alias, '{"id":"x"}')] },
      { finish_reason: 'TOOL_CALL' },
    ),
    { model: 'command-a-plus-05-2026', names },
  );
  assert.deepEqual(completion.choices[0].message.tool_calls, [
    call('scene_1', 'scene-start', '{"id":"x"}'),
  ]);
  assert.equal(completion.choices[0].message.content, null);
  assert.equal(completion.choices[0].finish_reason, 'tool_calls');
  assert.deepEqual(validateAiCompletion(completion), []);
});

test('tool_choice: REQUIRED, NONE, auto, a forced function', () => {
  assert.deepEqual(toCohereToolChoice('required'), { choice: 'REQUIRED' });
  assert.deepEqual(toCohereToolChoice('any'), { choice: 'REQUIRED' });
  assert.deepEqual(toCohereToolChoice('none'), { choice: 'NONE' });
  assert.deepEqual(toCohereToolChoice('auto'), {});
  assert.deepEqual(toCohereToolChoice(undefined), {});
  assert.deepEqual(toCohereToolChoice({ type: 'function', function: { name: 'x' } }), {
    choice: 'REQUIRED',
    only: 'x',
  });
});

test('the answer: text only (thinking dropped), finish reasons, usage from the billed units', () => {
  const response = chatResponse(
    {
      content: [
        { type: 'thinking', thinking: 'Let me think.' },
        { type: 'text', text: 'Il fait ' },
        { type: 'text', text: '21 °C.' },
      ],
    },
    { finish_reason: 'MAX_TOKENS' },
  );
  assert.equal(answerText(response.message.content), 'Il fait 21 °C.');
  const completion = toOpenAiCompletion(response, { model: 'command-a-plus-05-2026' });
  assert.deepEqual(completion.choices[0], {
    index: 0,
    message: { role: 'assistant', content: 'Il fait 21 °C.' },
    finish_reason: 'length',
  });
  assert.deepEqual(completion.usage, {
    prompt_tokens: 1800,
    completion_tokens: 60,
    total_tokens: 1860,
  });
  assert.equal(completion.model, 'command-a-plus-05-2026');
  assert.deepEqual(validateAiCompletion(completion), []);
  assert.equal(toOpenAiCompletion(chatResponse()).choices[0].finish_reason, 'stop');
  assert.equal(
    toOpenAiCompletion(chatResponse(undefined, { finish_reason: 'TOOL_CALL' })).choices[0]
      .finish_reason,
    'stop',
    'no call kept: not a tool call',
  );
  assert.deepEqual(usageOf({ tokens: { input_tokens: 5, output_tokens: 2 } }), {
    prompt_tokens: 5,
    completion_tokens: 2,
    total_tokens: 7,
    cached_tokens: 0,
  });
  assert.equal(answerText('plain'), 'plain');
  assert.equal(answerText(null), '');
});

test('the answer is bounded like the core bounds it', () => {
  const calls = Array.from({ length: 25 }, (_, index) => call(`c${index}`, `tool_${index}`));
  calls.push({
    id: 'x'.repeat(200),
    type: 'function',
    function: { name: 'long_id', arguments: '' },
  });
  calls.unshift({ id: 'bad', type: 'function', function: { name: 'bad name' } });
  const completion = toOpenAiCompletion(chatResponse({ tool_calls: calls }));
  const out = completion.choices[0].message.tool_calls;
  assert.equal(out.length, 20);
  assert.ok(out.every((item) => item.id.length <= 128));
  assert.deepEqual(validateAiCompletion(completion), []);
  const empty = toOpenAiCompletion({});
  assert.equal(empty.choices[0].message.content, '');
});
