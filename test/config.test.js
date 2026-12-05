import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  monthlyLimit,
  normalizeConfig,
  outputBudget,
  presetName,
  resolveModel,
  thinkingFor,
} from '../src/config.js';

test('defaults when nothing is configured', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
});

test('normalizes what arrives', () => {
  const config = normalizeConfig({
    api_key: '  key  ',
    key_type: 'enterprise',
    model: 'gpt-5',
    fast_model: 'command-a-plus-05-2026',
    reasoning: 'max',
    max_tokens: '999999',
  });
  assert.equal(config.api_key, 'key');
  assert.equal(config.key_type, 'trial');
  assert.equal(config.model, 'command-a-plus-05-2026', 'an unknown model falls back');
  assert.equal(config.fast_model, 'command-r7b-12-2024', 'not offered for the router');
  assert.equal(config.reasoning, 'none');
  assert.equal(config.max_tokens, 32000);
  assert.equal(normalizeConfig({ max_tokens: 'x' }).max_tokens, 4096);
  assert.equal(normalizeConfig({ max_tokens: 10 }).max_tokens, 1024);
  assert.equal(normalizeConfig({ key_type: 'production' }).key_type, 'production');
});

test('custom model: a valid id, else empty', () => {
  const config = normalizeConfig({ model: 'custom', custom_model: ' command-a-plus-08-2026 ' });
  assert.equal(resolveModel(config, 'model'), 'command-a-plus-08-2026');
  assert.equal(resolveModel(config, 'fast_model'), 'command-r7b-12-2024');
  const bad = normalizeConfig({ model: 'custom', custom_model: 'not a model!' });
  assert.equal(resolveModel(bad, 'model'), null);
});

test('names and the monthly limit', () => {
  assert.equal(presetName('command-a-plus-05-2026'), 'Command A+');
  assert.equal(presetName('command-a-translate-08-2025'), 'Command A Translate');
  assert.equal(presetName('x-1'), 'x-1');
  assert.equal(monthlyLimit(normalizeConfig()), 1000);
  assert.equal(monthlyLimit(normalizeConfig({ key_type: 'production' })), null);
});

test('thinking: off for reasoning models at none, budgets, nothing for the others', () => {
  assert.deepEqual(thinkingFor('command-a-plus-05-2026', 'none'), { type: 'disabled' });
  assert.deepEqual(thinkingFor('command-a-plus-05-2026', 'low'), {
    type: 'enabled',
    token_budget: 1024,
  });
  assert.deepEqual(thinkingFor('command-a-reasoning-08-2025', 'medium'), {
    type: 'enabled',
    token_budget: 4096,
  });
  assert.deepEqual(thinkingFor('command-a-plus-05-2026', 'high'), { type: 'enabled' });
  assert.equal(thinkingFor('command-r7b-12-2024', 'high'), undefined);
  assert.equal(thinkingFor('some-new-model', 'none'), undefined);
  assert.deepEqual(thinkingFor('some-new-model', 'low'), { type: 'enabled', token_budget: 1024 });
});

test('output budget: configuration, caller, thinking, model bound', () => {
  assert.equal(outputBudget('command-a-plus-05-2026', 4096), 4096);
  assert.equal(outputBudget('command-a-plus-05-2026', 4096, 9000), 9000);
  assert.equal(outputBudget('command-r7b-12-2024', 4096, 9000), 4000);
  assert.equal(
    outputBudget('command-a-plus-05-2026', 4096, 0, { type: 'enabled', token_budget: 1024 }),
    5120,
  );
  assert.equal(outputBudget('command-a-plus-05-2026', 4096, 0, { type: 'enabled' }), 20096);
  assert.equal(outputBudget('command-a-plus-05-2026', 4096, 0, { type: 'disabled' }), 4096);
  assert.equal(outputBudget('unknown', 4096, 99999), 32000);
});
