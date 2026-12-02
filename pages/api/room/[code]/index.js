// GET /api/room/[code]?since=N&ping=1   (header x-room-token)
//   → { changed: false, present } when nothing is newer than version N, otherwise the whole room view.
// PUT /api/room/[code]  { baseVersion, state }  (header x-room-token)
//   → the new room view. 403 when it is not your turn, 409 when your version is stale.
import { normalizeCode, sideOfToken, publicRoom, canWrite, sanitizeState } from '../../../../lib/roomLogic';
import { getStore, mutateRoom } from '../../../../lib/roomStore';
import { fetchCoinQuestion } from '../../../../lib/coinQuestion';

export const config = { api: { bodyParser: { sizeLimit: '300kb' } } };

export default async function handler(req, res) {
  const code = normalizeCode(req.query.code);
  const token = req.headers['x-room-token'];
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return await handleGet(req, res, code, token);
    if (req.method === 'PUT') return await handlePut(req, res, code, token);
    return res.status(405).end();
  } catch (err) {
    console.error('room error:', err);
    return res.status(500).json({ error: 'Room storage is not available' });
  }
}

async function handleGet(req, res, code, token) {
  const store = getStore();
  const { room, seen } = await store.get(code);
  if (!room) return res.status(404).json({ error: 'Room not found or expired' });
  const side = sideOfToken(room, token);
  if (side === -1) return res.status(403).json({ error: 'Not in this room' });
  if (req.query.ping) await store.touch(code, side);
  // our own ping has just been written, so count this phone as present
  const present = [...seen];
  present[side] = true;
  const since = Number.parseInt(req.query.since, 10);
  if (Number.isFinite(since) && since >= room.version) {
    return res.status(200).json({ changed: false, version: room.version, present, joined: [true, !!room.tokens[1]] });
  }
  return res.status(200).json({ changed: true, side, ...publicRoom(room, present) });
}

async function handlePut(req, res, code, token) {
  const baseVersion = Number.parseInt(req.body?.baseVersion, 10);
  let rematchQuestion;
  const out = await mutateRoom(code, async (room) => {
    const side = sideOfToken(room, token);
    if (side === -1) return { error: { status: 403, error: 'Not in this room' } };
    if (baseVersion !== room.version) return { error: { status: 409, error: 'Stale version', current: room } };
    const verdict = canWrite(room, side, req.body?.state);
    if (!verdict.ok) return { error: { status: verdict.status, error: verdict.error } };
    const state = sanitizeState(req.body.state, room.state);
    if (!state) return { error: { status: 413, error: 'State too large' } };
    const next = { ...room, state };
    if (verdict.rematch) {
      if (rematchQuestion === undefined) rematchQuestion = await fetchCoinQuestion();
      next.coin = { question: rematchQuestion, guesses: [null, null], revealed: false, winner: null };
      next.state = { ...state, phase: 'coinflip', winnerIdx: null, actor: null };
      if (!rematchQuestion) {
        const winner = Math.random() < 0.5 ? 0 : 1;
        next.coin = { question: null, guesses: [null, null], revealed: true, winner };
        next.state.winnerIdx = winner;
        next.state.actor = winner;
      }
    }
    return { room: next };
  });
  if (out.error) {
    if (out.error.status === 409 && out.error.current) {
      const { seen } = await getStore().get(code);
      return res.status(409).json({ error: out.error.error, ...publicRoom(out.error.current, seen) });
    }
    return res.status(out.error.status).json({ error: out.error.error });
  }
  const { seen } = await getStore().get(code);
  return res.status(200).json(publicRoom(out.room, seen));
}
