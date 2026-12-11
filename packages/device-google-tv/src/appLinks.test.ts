import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appLinks, resolveAppLink } from './appLinks.js';
test('resolve only fixed candidate application IDs', () => {
  for (const [id, link] of Object.entries(appLinks)) assert.equal(resolveAppLink(id), link);
  assert.equal(resolveAppLink('netflix'), 'netflix://');
});
test('reject arbitrary URLs, inherited keys and missing IDs', () => {
  for (const id of ['https://example.org', 'constructor', '__proto__', 'toString', 'Netflix', '', null, 1]) {
    assert.throws(() => resolveAppLink(id), /Unsupported application ID/);
  }
});
