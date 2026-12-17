/**
 * A sample request no longer asks for a date, so the Samples register and the sample record no
 * longer show one: no Required by column, no Due box.
 *
 *   node --test tests/sample-no-required-by.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('no Required by column on the Samples register', () => {
  assert.doesNotMatch(read('pages/Samples.jsx'), /label="Required by"|formatDate\(sample\.requiredDate\)/);
});

test('no Due box on the sample record', () => {
  assert.doesNotMatch(read('pages/SampleDetail.jsx'), /<Section title="Due">|formatDate\(sample\.requiredDate\)/);
});
