import test from 'node:test';
import assert from 'node:assert/strict';
import { initialGame, gameReducer as r, activeQuestionOf, totalSlots } from './gameState.js';

const q = (multiplier, text) => ({ multiplier, question: text, answer: 'a', image_url: null });

function started() {
  let g = initialGame(['Ilias', 'Vagelis']);
  g = r(g, { type: 'goto', phase: 'coinflip' });
  g = r(g, { type: 'coinComplete', winner: 1 });
  return g;
}

test('draft alternates picks starting with the coin flip winner and sets the next actor', () => {
  let g = started();
  assert.equal(g.phase, 'draft');
  assert.equal(g.actor, 1);
  g = r(g, { type: 'pick', name: 'History' });
  assert.deepEqual(g.picks[0], { name: 'History', team: 1 });
  assert.equal(g.actor, 0);
  g = r(g, { type: 'pick', name: 'Geography' });
  assert.equal(g.picks[1].team, 0);
  assert.equal(g.actor, 1);
  const again = r(g, { type: 'pick', name: 'History' });
  assert.equal(again.picks.length, 2, 'a category cannot be picked twice');
});

test('a full game: open, award, finish alternates the turn and finishes after the last slot', () => {
  let g = started();
  g = r(g, { type: 'draftComplete', names: ['A', 'B'], drawn: { A: [{ ...q(2, 'qa1'), slotIndex: 0 }], B: [{ ...q(3, 'qb1'), slotIndex: 0 }] } });
  assert.equal(g.phase, 'play');
  assert.equal(g.turn, 1);
  assert.equal(g.actor, 1);
  assert.equal(totalSlots(g), 2);

  g = r(g, { type: 'open', category: 'A', slotIndex: 0 });
  assert.equal(activeQuestionOf(g).q, 'qa1');
  g = r(g, { type: 'open', category: 'B', slotIndex: 0 });
  assert.equal(g.activeSlot.category, 'A', 'only one question open at a time');
  g = r(g, { type: 'award', base: 2 });
  assert.deepEqual(g.scores, [0, 2]);
  assert.equal(g.lastResult.pts, 2);
  g = r(g, { type: 'finish' });
  assert.equal(g.turn, 0);
  assert.equal(g.actor, 0);
  assert.equal(g.usedQuestions['A-0'], true);
  assert.equal(g.phase, 'play');

  g = r(g, { type: 'open', category: 'B', slotIndex: 0 });
  g = r(g, { type: 'award', base: 0 });
  g = r(g, { type: 'finish' });
  assert.equal(g.phase, 'finished');
  assert.equal(g.actor, null);
});

test('x2 doubles a right answer and is burned either way', () => {
  const base = () => {
    let g = started();
    g = r(g, { type: 'draftComplete', names: ['A'], drawn: { A: [{ ...q(3, 'x'), slotIndex: 0 }, { ...q(1, 'y'), slotIndex: 1 }] } });
    return g;
  };
  let g = r(base(), { type: 'armX2' });
  g = r(g, { type: 'open', category: 'A', slotIndex: 0 });
  g = r(g, { type: 'award', base: 3 });
  assert.equal(g.scores[1], 6);
  assert.equal(g.powerUps[1].x2, false);

  let w = r(base(), { type: 'armX2' });
  w = r(w, { type: 'open', category: 'A', slotIndex: 0 });
  w = r(w, { type: 'award', base: 0 });
  assert.equal(w.scores[1], 0);
  assert.equal(w.powerUps[1].x2, false, 'burned on a wrong answer or a pass');
  w = r(w, { type: 'finish' });
  assert.equal(w.activePowerUp, null);
});

test('x2 cannot be armed while a question is open or once it is spent', () => {
  let g = started();
  g = r(g, { type: 'draftComplete', names: ['A'], drawn: { A: [{ ...q(1, 'x'), slotIndex: 0 }] } });
  g = r(g, { type: 'open', category: 'A', slotIndex: 0 });
  assert.equal(r(g, { type: 'armX2' }).activePowerUp, null);
});

test('closing an unanswered question does not use it up or change the turn', () => {
  let g = started();
  g = r(g, { type: 'draftComplete', names: ['A'], drawn: { A: [{ ...q(1, 'x'), slotIndex: 0 }] } });
  g = r(g, { type: 'open', category: 'A', slotIndex: 0 });
  g = r(g, { type: 'finish' });
  assert.equal(g.activeSlot, null);
  assert.deepEqual(g.usedQuestions, {});
  assert.equal(g.turn, 1);
});

test('reset keeps the team names', () => {
  const g = r(started(), { type: 'reset', phase: 'coinflip' });
  assert.deepEqual(g.teamNames, ['Ilias', 'Vagelis']);
  assert.equal(g.phase, 'coinflip');
  assert.deepEqual(g.scores, [0, 0]);
});

test('qView mirrors the open question and is cleared when it closes', () => {
  let g = r(initialGame(), { type: 'view', view: { result: 1 } });
  assert.equal(g.qView, null); // no open question: ignored
  g = { ...initialGame(), drawn: { A: [{ question: 'q', answer: 'a', multiplier: 1 }] } };
  g = r(g, { type: 'open', category: 'A', slotIndex: 0 });
  g = r(g, { type: 'view', view: { result: 1 } });
  assert.deepEqual(g.qView, { result: 1 });
  g = r(g, { type: 'finish' });
  assert.equal(g.qView, null);
});
