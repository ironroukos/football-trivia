// lib/roomLogic.js
// Pure rules of the room server (no storage, no HTTP), so they can be unit tested.
import { randomBytes } from 'node:crypto';

// No O, I, 0, 1: easy to read out loud in a pub.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode() {
  const bytes = randomBytes(4);
  return Array.from(bytes, (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
}

export function makeToken() {
  return randomBytes(16).toString('hex');
}

export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

export function cleanName(raw, fallback) {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return s || fallback;
}

// A room lasts as long as its game is being played, not a fixed time: every move keeps it open for
// another IDLE_SECONDS, so a room nobody uses for 2 hours is abandoned. When the game is finished the
// room is closed after FINISHED_SECONDS (enough for both phones to see the final result).
export const IDLE_SECONDS = 2 * 60 * 60;
export const FINISHED_SECONDS = 15 * 60;

export function ttlSeconds(room) {
  return room.state && room.state.phase === 'finished' ? FINISHED_SECONDS : IDLE_SECONDS;
}

export const DEFAULT_NAMES = ['RED team', 'BLUE team'];

export function newRoom(code, name0, initialState) {
  return {
    code,
    version: 1,
    tokens: [makeToken(), null],
    createdAt: Date.now(),
    coin: { question: null, guesses: [null, null], revealed: false, winner: null },
    state: { ...initialState, phase: 'lobby', teamNames: [cleanName(name0, DEFAULT_NAMES[0]), DEFAULT_NAMES[1]], actor: null },
  };
}

export function sideOfToken(room, token) {
  if (!token || typeof token !== 'string') return -1;
  if (room.tokens[0] && room.tokens[0] === token) return 0;
  if (room.tokens[1] && room.tokens[1] === token) return 1;
  return -1;
}

// The coin question answer is a number of minutes (e.g. "53'"). Same rule as the one-phone game:
// the closest guess wins, a tie goes to the red team.
export function coinWinner(answer, guesses) {
  const correct = parseInt(String(answer).replace(/\D/g, ''), 10);
  const d0 = Math.abs(guesses[0] - correct);
  const d1 = Math.abs(guesses[1] - correct);
  return d0 <= d1 ? 0 : 1;
}

// What a phone may see: guesses and the answer only after both phones have locked.
export function publicCoin(coin) {
  const locked = [coin.guesses[0] !== null, coin.guesses[1] !== null];
  const base = { q: coin.question ? coin.question.q : null, hasQuestion: !!coin.question, locked, revealed: coin.revealed, winner: coin.winner };
  if (!coin.revealed) return base;
  return { ...base, answer: coin.question ? coin.question.answer : null, guesses: coin.guesses };
}

export function publicRoom(room, seen) {
  return { version: room.version, state: room.state, coin: publicCoin(room.coin), joined: [true, !!room.tokens[1]], present: seen };
}

const WRITABLE_PHASES = ['coinflip', 'draft', 'play', 'finished'];

/**
 * Decides whether `side` may replace the room state with `next`.
 * Returns { ok: true } or { ok: false, status, error }.
 * The server knows no game rule: it only checks who is writing and that nothing structural breaks.
 */
export function canWrite(room, side, next) {
  const cur = room.state;
  if (!next || typeof next !== 'object' || Array.isArray(next)) return { ok: false, status: 400, error: 'Bad state' };
  if (!WRITABLE_PHASES.includes(next.phase)) return { ok: false, status: 400, error: 'Bad phase' };
  if (!room.tokens[1] || cur.phase === 'lobby') return { ok: false, status: 403, error: 'Waiting for the second player' };

  if (cur.phase === 'coinflip') {
    // The coin flip is decided by the guess endpoint. Only the winner may move on, once it is revealed.
    if (!room.coin.revealed) return { ok: false, status: 403, error: 'Coin flip not finished' };
    if (cur.actor !== side) return { ok: false, status: 403, error: 'Not your turn' };
    return { ok: true };
  }
  // a finished game is over: a new game means a new room
  if (cur.phase === 'finished') return { ok: false, status: 403, error: 'Game is finished' };
  if (cur.actor !== side) return { ok: false, status: 403, error: 'Not your turn' };
  if (next.phase === 'coinflip') return { ok: false, status: 403, error: 'Bad phase change' };
  return { ok: true };
}

const MAX_STATE_BYTES = 200 * 1024;

export function sanitizeState(next, cur) {
  const json = JSON.stringify(next);
  if (json.length > MAX_STATE_BYTES) return null;
  const clean = JSON.parse(json);
  // team names are set at join time and can be changed by neither phone afterwards
  clean.teamNames = cur.teamNames;
  return clean;
}
