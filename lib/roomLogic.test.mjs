import test from 'node:test';
import assert from 'node:assert/strict';
import { ttlSeconds, IDLE_SECONDS, FINISHED_SECONDS, makeCode, normalizeCode, coinWinner, publicCoin, canWrite, sideOfToken, newRoom, sanitizeState } from './roomLogic.js';
import { initialGame } from './gameState.js';

const room = (over = {}) => {
  const r = newRoom('ABCD', 'Ilias', initialGame());
  r.tokens[1] = 'tok1';
  r.state = { ...r.state, phase: 'play', actor: 0 };
  return { ...r, ...over };
};

test('room codes use 4 readable letters', () => {
  for (let i = 0; i < 500; i++) assert.match(makeCode(), /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(normalizeCode(' kx-7q9 '), 'KX7Q');
});

test('coin flip: closest wins, tie goes to red', () => {
  assert.equal(coinWinner("51'", [60, 52]), 1);
  assert.equal(coinWinner('51', [50, 52]), 0);
  assert.equal(coinWinner('51', [40, 62]), 0);
  assert.equal(coinWinner('51', [40, 55]), 1);
});

test('guesses and the answer stay hidden until revealed', () => {
  const coin = { question: { q: 'when?', answer: '51' }, guesses: [60, null], revealed: false, winner: null };
  const hidden = JSON.stringify(publicCoin(coin));
  assert.ok(!hidden.includes('60') && !hidden.includes('51'));
  assert.deepEqual(publicCoin(coin).locked, [true, false]);
  const open = publicCoin({ ...coin, guesses: [60, 52], revealed: true, winner: 1 });
  assert.equal(open.answer, '51');
  assert.deepEqual(open.guesses, [60, 52]);
});

test('only the actor may write during the game', () => {
  const r = room();
  const next = { ...r.state, scores: [1, 0] };
  assert.equal(canWrite(r, 0, next).ok, true);
  assert.equal(canWrite(r, 1, next).status, 403);
  assert.equal(canWrite(r, 0, { ...next, phase: 'coinflip' }).ok, false, 'no jumping back to the coin flip mid-game');
  assert.equal(canWrite(r, 0, { ...next, phase: 'nonsense' }).status, 400);
  assert.equal(canWrite(r, 0, null).status, 400);
});

test('the lobby and an unfinished coin flip are closed to writes', () => {
  const lobby = room(); lobby.state.phase = 'lobby';
  assert.equal(canWrite(lobby, 0, { phase: 'play' }).status, 403);
  const coin = room(); coin.state.phase = 'coinflip';
  assert.equal(canWrite(coin, 0, { phase: 'draft' }).status, 403);
});

test('after the reveal only the winner continues; a finished game accepts no more writes', () => {
  const coin = room(); coin.state = { ...coin.state, phase: 'coinflip', actor: 1 }; coin.coin.revealed = true;
  assert.equal(canWrite(coin, 1, { phase: 'draft' }).ok, true);
  assert.equal(canWrite(coin, 0, { phase: 'draft' }).status, 403);
  const fin = room(); fin.state = { ...fin.state, phase: 'finished', actor: null };
  assert.equal(canWrite(fin, 1, { phase: 'play' }).status, 403);
  assert.equal(canWrite(fin, 1, { phase: 'coinflip' }).status, 403, 'a new game needs a new room');
});

test('tokens map to sides and a state cannot rename the teams', () => {
  const r = room();
  assert.equal(sideOfToken(r, r.tokens[0]), 0);
  assert.equal(sideOfToken(r, 'tok1'), 1);
  assert.equal(sideOfToken(r, 'nope'), -1);
  assert.equal(sideOfToken({ ...r, tokens: ['a', null] }, null), -1);
  const clean = sanitizeState({ ...r.state, teamNames: ['x', 'y'] }, r.state);
  assert.deepEqual(clean.teamNames, r.state.teamNames);
  assert.equal(sanitizeState({ big: 'x'.repeat(300 * 1024) }, r.state), null);
});

test('a room stays open while it is used and closes soon after the game ends', () => {
  const playing = room();
  assert.equal(ttlSeconds(playing), IDLE_SECONDS);
  assert.equal(IDLE_SECONDS, 2 * 60 * 60);
  const done = room(); done.state = { ...done.state, phase: 'finished', actor: null };
  assert.equal(ttlSeconds(done), FINISHED_SECONDS);
  assert.ok(FINISHED_SECONDS <= 30 * 60);
});
