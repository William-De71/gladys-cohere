import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_TTL_MS, createCatalog, summarize } from '../src/catalog.js';
import { MODELS } from './helpers/fake-cohere.js';

test('a catalog entry keeps whether the model is deprecated, its context and features', () => {
  assert.deepEqual(summarize(MODELS[0]), {
    id: 'command-a-plus-05-2026',
    deprecated: false,
    context: 128000,
    features: ['tools', 'vision', 'reasoning'],
  });
  assert.equal(summarize({ name: 'x', is_deprecated: true }).deprecated, true);
  assert.equal(summarize({ name: 'x' }).context, null);
});

test('the catalog is read once, again after 12 hours, and kept on failure', async () => {
  let now = 1_000_000;
  let calls = 0;
  let fail = false;
  const errors = [];
  const catalog = createCatalog({
    fetchModels: async () => {
      calls += 1;
      if (fail) {
        throw new Error('down');
      }
      return MODELS;
    },
    now: () => now,
    onError: (err) => errors.push(err.message),
  });
  assert.equal(catalog.loaded(), false);
  assert.equal(catalog.name('command-r7b-12-2024'), 'Command R7B');
  await catalog.ensure();
  await catalog.ensure();
  assert.equal(calls, 1);
  assert.equal(catalog.lookup('command-r-plus').deprecated, true);
  assert.equal(catalog.lookup('nope-model'), undefined);
  now += CATALOG_TTL_MS + 1;
  fail = true;
  await catalog.ensure();
  assert.equal(calls, 2);
  assert.deepEqual(errors, ['down']);
  assert.ok(catalog.lookup('command-a-plus-05-2026'), 'the old list stays');
  await catalog.ensure();
  assert.equal(calls, 2, 'no new try within 10 minutes of a failure');
  assert.equal(catalog.name(null), '–');
  assert.equal(catalog.name('command-z-01-2027'), 'command-z-01-2027');
});

test('a list read by the key check is kept; an empty one is ignored', () => {
  const catalog = createCatalog({ fetchModels: async () => [] });
  catalog.accept([]);
  assert.equal(catalog.loaded(), false);
  catalog.accept(MODELS);
  assert.equal(catalog.loaded(), true);
});
