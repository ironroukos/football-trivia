import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMultiplier, drawQuestions } from './draw.js';

const q = (multiplier, id) => ({ multiplier, id });

test('parseMultiplier accepts 1-3 and falls back otherwise', () => {
  assert.equal(parseMultiplier('2', 9), 2);
  assert.equal(parseMultiplier(' 3 ', 9), 3);
  assert.equal(parseMultiplier('1', 9), 1);
  for (const bad of ['', undefined, null, '0', '4', 'x2', 'hard', '2.5', '-1']) {
    assert.equal(parseMultiplier(bad, 9), 9, `value ${JSON.stringify(bad)}`);
  }
});

test('drawQuestions picks 2 per category with an even total, over many random games', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const pools = {};
  names.forEach((n, i) => {
    pools[n] = [q(1, `${n}1`), q(2, `${n}2`), q(3, `${n}3`), q(2, `${n}4`), q(3, `${n}5`)];
  });
  for (let i = 0; i < 2000; i++) {
    const { drawn, total, balanced } = drawQuestions(pools, names);
    assert.ok(balanced);
    assert.equal(total % 2, 0);
    let check = 0;
    for (const n of names) {
      assert.equal(drawn[n].length, 2);
      assert.notEqual(drawn[n][0].id, drawn[n][1].id);
      assert.deepEqual(drawn[n].map((x) => x.slotIndex), [0, 1]);
      check += drawn[n][0].multiplier + drawn[n][1].multiplier;
    }
    assert.equal(check, total);
  }
});

test('fixed categories never break the balance (all questions share one value)', () => {
  const pools = {
    'Top 5': [q(3, 'a'), q(3, 'b'), q(3, 'c')],
    'Guess': [q(2, 'd'), q(2, 'e')],
    'History': [q(2, 'f'), q(3, 'g'), q(3, 'h'), q(1, 'i')],
    'Geo': [q(2, 'j'), q(3, 'k'), q(1, 'l')],
  };
  for (let i = 0; i < 1000; i++) {
    const { total, balanced } = drawQuestions(pools, ['Top 5', 'Guess', 'History', 'Geo']);
    assert.ok(balanced);
    assert.equal(total % 2, 0);
  }
});

test('reports balanced=false only when an even total is impossible', () => {
  const pools = { A: [q(3, 'a'), q(2, 'b')], B: [q(2, 'c'), q(2, 'd')] };
  // A is always 3+2 = 5 and B is always 4, so the total is always 9
  const r = drawQuestions(pools, ['A', 'B']);
  assert.equal(r.balanced, false);
  assert.equal(r.total, 9);
});

test('handles categories with fewer than 2 questions without crashing', () => {
  const r = drawQuestions({ A: [q(2, 'a')] }, ['A', 'Missing']);
  assert.equal(r.drawn.A.length, 1);
  assert.equal(r.drawn.Missing.length, 0);
});
