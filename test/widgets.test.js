import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { normalizeConfig, presetName } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';
import { buildUsageWidget, compactTokens, DASHBOARD_URL, monthCallsTile } from '../src/widgets.js';

const NOW = Date.UTC(2026, 10, 1, 17, 0, 0);
const day = (date, tokens) => ({ date, tokens });
const snapshot = {
  today_key: '2026-11-01',
  today: {
    requests: 42,
    errors: 2,
    prompt_tokens: 180_000,
    completion_tokens: 12_400,
    cached_tokens: 150_000,
    by_use: {},
  },
  month: {
    requests: 420,
    errors: 2,
    prompt_tokens: 1_800_000,
    completion_tokens: 124_000,
    cached_tokens: 1_500_000,
  },
  month_key: '2026-11',
  month_calls: 418,
  days: [day('2026-10-30', 95_000), day('2026-10-31', 240_000), day('2026-11-01', 192_400)],
  last_request: {
    at: NOW - 120_000,
    use: 'chat',
    model: 'command-a-plus-05-2026',
    ms: 1400,
    ok: true,
  },
  last_error: {
    at: NOW - 3_600_000,
    use: 'router',
    model: 'command-r7b-12-2024',
    kind: 'rate_limit',
    message: 'HTTP 429',
  },
};
const empty = {
  today_key: '2026-11-01',
  today: {
    requests: 0,
    errors: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    by_use: {},
  },
  month: { requests: 0, errors: 0, prompt_tokens: 0, completion_tokens: 0, cached_tokens: 0 },
  month_key: '2026-11',
  month_calls: 0,
  days: [],
  last_request: null,
  last_error: null,
};

const budget = (content) => {
  const count = (types) => content.components.filter((c) => types.includes(c.type)).length;
  assert.ok(content.components.length <= 8, `${content.components.length} components`);
  assert.ok(count(['value', 'gauge']) <= 6);
  assert.ok(count(['text']) <= 2);
  assert.ok(count(['chart', 'card-list', 'image']) <= 1);
  assert.ok(count(['status']) <= 1);
  assert.ok(count(['button']) <= 4);
};

test('every state gives a valid content within the budget, in every language', () => {
  const configured = normalizeConfig({ api_key: 'k' });
  const cases = [
    { snapshot, config: configured, failing: null },
    { snapshot, config: configured, failing: { kind: 'auth', since: NOW - 600_000 } },
    { snapshot: empty, config: configured, failing: null },
    { snapshot: { ...snapshot, month_calls: 1000 }, config: configured, failing: null },
    { snapshot, config: normalizeConfig({ api_key: 'k', key_type: 'production' }), failing: null },
    { snapshot, config: normalizeConfig(), failing: null },
    {
      snapshot,
      config: normalizeConfig({
        api_key: 'k',
        model: 'custom',
        custom_model: 'command-a-plus-very-long-name-12-2027-preview-edition',
      }),
      failing: null,
    },
  ];
  for (const language of LANGUAGES) {
    for (const options of cases) {
      const content = buildUsageWidget({
        ...options,
        modelName: presetName,
        language,
        now: NOW,
        timeZone: 'Europe/Paris',
      });
      assert.deepEqual(validateWidgetContent(content), [], language);
      budget(content);
    }
  }
});

test('the calls of the month, the numbers of the day, the tokens per day, the failing state', () => {
  const content = buildUsageWidget({
    snapshot,
    config: normalizeConfig({ api_key: 'k' }),
    failing: { kind: 'rate_limit', since: NOW - 600_000 },
    modelName: presetName,
    language: 'fr',
    now: NOW,
    timeZone: 'Europe/Paris',
  });
  const tiles = content.components.filter((c) => c.type === 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    ['418/1000', 42, compactTokens(192_400, 'fr'), compactTokens(1_924_000, 'fr'), 2],
  );
  assert.equal(tiles[0].color, 'success');
  assert.equal(tiles[0].label, 'Appels du mois');
  assert.equal(tiles[4].color, 'warning');
  const chart = content.components.find((c) => c.type === 'chart');
  assert.equal(chart.unit, 'k');
  assert.deepEqual(
    chart.series[0].points.map((point) => point.v),
    [95, 240, 192.4],
  );
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'danger');
  assert.match(status.items[0].value, /En erreur depuis 17:50/);
  assert.equal(status.items[1].value, 'Command A+ · Command R7B');
  assert.match(status.items[2].value, /discussion, il y a 2 min \(1,4 s\)/);
  assert.match(status.items[3].value, /limite par minute/);
  const link = content.components.find((c) => c.type === 'button');
  assert.equal(link.link.url, DASHBOARD_URL);
});

test('the calls of the month: out of the trial limit and colored, a plain count otherwise', () => {
  assert.equal(monthCallsTile(500, 1000, 'en').color, 'success');
  assert.equal(monthCallsTile(900, 1000, 'en').color, 'warning');
  assert.equal(monthCallsTile(1000, 1000, 'en').color, 'danger');
  assert.equal(monthCallsTile(1000, 1000, 'en').value, '1000/1000');
  assert.deepEqual(monthCallsTile(4321, null, 'de'), {
    type: 'value',
    label: 'Monatsaufrufe',
    value: 4321,
    icon: 'activity',
    color: 'primary',
  });
  assert.equal(monthCallsTile(NaN, 1000, 'en').value, '0/1000');
});

test('without a key: a message instead of the chart', () => {
  const content = buildUsageWidget({
    snapshot,
    config: normalizeConfig(),
    failing: null,
    language: 'en',
    now: NOW,
  });
  assert.ok(content.components.some((c) => c.type === 'text' && c.variant === 'body'));
  assert.ok(!content.components.some((c) => c.type === 'chart'));
  assert.equal(content.components.filter((c) => c.type === 'value').length, 5);
});

test('token counts stay short', () => {
  assert.equal(compactTokens(850, 'en'), '850');
  assert.equal(compactTokens(12_400, 'en'), '12.4 k');
  assert.equal(compactTokens(50_298, 'de'), '50,3 k');
  assert.equal(compactTokens(715_632, 'es'), '716 k');
  assert.equal(compactTokens(1_924_000, 'fr'), '1,9 M');
  assert.equal(compactTokens(NaN, 'fr'), '0');
  assert.ok(compactTokens(123_456_789_012, 'de').length <= 12);
});
