// POST /api/room/[code]/join  { name? }  → { code, side: 1, token }
// The second player becomes the blue team. Once both are in, the coin flip starts.
import { normalizeCode, makeToken, cleanName, DEFAULT_NAMES } from '../../../../lib/roomLogic';
import { mutateRoom } from '../../../../lib/roomStore';
import { fetchCoinQuestion } from '../../../../lib/coinQuestion';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const code = normalizeCode(req.query.code);
  if (code.length !== 4) return res.status(404).json({ error: 'Room not found or expired' });
  try {
    const question = await fetchCoinQuestion();
    const token = makeToken();
    const out = await mutateRoom(code, (room) => {
      if (room.tokens[1]) return { error: { status: 409, error: 'Room is full' } };
      const next = { ...room, tokens: [room.tokens[0], token] };
      const names = [...room.state.teamNames];
      names[1] = cleanName(req.body?.name, DEFAULT_NAMES[1]);
      next.state = { ...room.state, phase: 'coinflip', teamNames: names, actor: null };
      if (question) {
        next.coin = { question, guesses: [null, null], revealed: false, winner: null };
      } else {
        // no coin question available: the first team is picked at random
        const winner = Math.random() < 0.5 ? 0 : 1;
        next.coin = { question: null, guesses: [null, null], revealed: true, winner };
        next.state.winnerIdx = winner;
        next.state.actor = winner;
      }
      return { room: next };
    });
    if (out.error) return res.status(out.error.status).json({ error: out.error.error });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ code, side: 1, token });
  } catch (err) {
    console.error('join room error:', err);
    return res.status(500).json({ error: 'Room storage is not available' });
  }
}
