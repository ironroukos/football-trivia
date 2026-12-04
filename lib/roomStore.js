// lib/roomStore.js
// Storage of the 2-player rooms. Uses Upstash Redis (the Vercel KV integration) when its env vars are
// set, and an in-memory Map otherwise, so the game can be developed and tested without Redis.
// (The in-memory store does not survive between serverless instances: it is for local use only.)
import { Redis } from '@upstash/redis';
import { ROOM_MAX_SECONDS, secondsLeft } from './roomLogic.js';

// A room closes 2 hours after it was created (ROOM_MAX_SECONDS): every save keeps only the time that is left.
const SEEN_TTL_SECONDS = 25;                    // a phone counts as connected for 25 s after its last ping

const roomKey = (code) => `room:${code}`;
const seenKey = (code, side) => `room:${code}:seen:${side}`;

// Compare-and-set: only writes when the stored room still has the version the caller read.
const CAS_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if not cur then return 0 end
if cjson.decode(cur).version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3]))
return 1
`;

function redisStore(redis) {
  const parse = (raw) => (raw == null ? null : typeof raw === 'string' ? JSON.parse(raw) : raw);
  return {
    kind: 'redis',
    async get(code) {
      const [raw, s0, s1] = await redis.mget(roomKey(code), seenKey(code, 0), seenKey(code, 1));
      const room = parse(raw);
      if (room && secondsLeft(room) <= 0) return { room: null, seen: [false, false] };
      return { room, seen: [!!s0, !!s1] };
    },
    async create(code, room) {
      const ok = await redis.set(roomKey(code), JSON.stringify(room), { nx: true, ex: ROOM_MAX_SECONDS });
      return ok === 'OK';
    },
    async cas(code, expectedVersion, room) {
      const res = await redis.eval(CAS_SCRIPT, [roomKey(code)], [String(expectedVersion), JSON.stringify(room), String(Math.max(1, secondsLeft(room)))]);
      return Number(res) === 1;
    },
    async touch(code, side) {
      await redis.set(seenKey(code, side), '1', { ex: SEEN_TTL_SECONDS });
    },
  };
}

function memoryStore() {
  // kept on globalThis so dev-server hot reloads do not drop the rooms
  const g = globalThis;
  g.__ftRooms = g.__ftRooms || new Map();
  g.__ftSeen = g.__ftSeen || new Map();
  const rooms = g.__ftRooms;
  const seen = g.__ftSeen;
  const live = (code) => {
    const r = rooms.get(code);
    if (!r) return null;
    if (r.expiresAt <= Date.now()) { rooms.delete(code); return null; }
    return r;
  };
  return {
    kind: 'memory',
    async get(code) {
      const r = live(code);
      const now = Date.now();
      return {
        room: r ? JSON.parse(r.json) : null,
        seen: [0, 1].map((s) => (seen.get(seenKey(code, s)) || 0) > now),
      };
    },
    async create(code, room) {
      if (live(code)) return false;
      rooms.set(code, { json: JSON.stringify(room), expiresAt: room.createdAt + ROOM_MAX_SECONDS * 1000 });
      return true;
    },
    async cas(code, expectedVersion, room) {
      const r = live(code);
      if (!r || JSON.parse(r.json).version !== expectedVersion) return false;
      rooms.set(code, { json: JSON.stringify(room), expiresAt: room.createdAt + ROOM_MAX_SECONDS * 1000 });
      return true;
    },
    async touch(code, side) {
      seen.set(seenKey(code, side), Date.now() + SEEN_TTL_SECONDS * 1000);
    },
  };
}

let cached = null;
export function getStore() {
  if (cached) return cached;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    cached = redisStore(new Redis({ url, token, automaticDeserialization: false }));
  } else {
    cached = memoryStore();
  }
  return cached;
}

/**
 * Reads a room, lets `change(room)` return the new room (or { error: { status, error } }) and saves it
 * with a compare-and-set, retrying when the other phone wrote in between.
 * Returns { room } with the saved room, or { error }.
 */
export async function mutateRoom(code, change, attempts = 4) {
  const store = getStore();
  for (let i = 0; i < attempts; i++) {
    const { room } = await store.get(code);
    if (!room) return { error: { status: 404, error: 'Room not found or expired' } };
    const result = await change(room);
    if (result.error) return { error: result.error };
    const next = { ...result.room, version: room.version + 1 };
    if (await store.cas(code, room.version, next)) return { room: next };
  }
  return { error: { status: 409, error: 'Busy, try again' } };
}
