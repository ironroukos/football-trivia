import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from './normalize.js';

test('names ignore accents, case, Greek vs Latin and numbers', () => {
  assert.equal(normalize('Raúl'), 'raul');
  assert.equal(normalize('Haaland 27'), normalize('haaland'));
  assert.equal(normalize('Άρσεναλ'), normalize('arsenal'));
});

test('an answer that is only a number keeps its digits, so a wrong number is not accepted', () => {
  assert.equal(normalize('27'), '27');
  assert.notEqual(normalize('27'), normalize('28'));
  assert.notEqual(normalize('1999'), normalize('2000'));
  assert.equal(normalize(' 27 '), normalize('27'));
});

test('empty stays empty', () => {
  assert.equal(normalize(''), '');
  assert.equal(normalize(undefined), '');
});
