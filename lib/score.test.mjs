import test from 'node:test';
import assert from 'node:assert/strict';
import { sameScore, splitNames, uniqueNames } from './score.js';

test('score comparison ignores separators', () => {
  assert.ok(sameScore('3 - 1', '3-1'));
  assert.ok(!sameScore('1-3', '3-1'));
});

test('uniqueNames keeps each scorer once', () => {
  assert.deepEqual(uniqueNames(['Kane', 'kane', 'Kane', 'Rice']), ['Kane', 'Rice']);
  assert.deepEqual(uniqueNames(splitNames('Kane, Kane, Kane')), ['Kane']);
  assert.deepEqual(uniqueNames([]), []);
});
