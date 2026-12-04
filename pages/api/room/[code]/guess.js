// POST /api/room/[code]/guess  { guess: number }  (header x-room-token)
// A hidden coin-flip guess. The other phone cannot see it until both have locked.
import { normalizeCode, sideOfToken, coinWinner, publicRoom } from '../../../../lib/roomLogic';
import { mutateRoom } from '../../../../lib/roomStore';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const code = normalizeCode(req.query.code);
  const guess = Number.parseInt(req.body?.guess, 10);
  if (!Number.isFinite(guess) || Math.abs(guess) > 1000000) return res.status(400).json({ error: 'Bad guess' });
  const token = req.headers['x-room-token'];
  try {
    let side = -1;
    const out = await mutateRoom(code, (room) => {
      side = sideOfToken(room, token);
      if (side === -1) return { error: { status: 403, error: 'Not in this room' } };
      if (room.state.phase !== 'coinflip' || room.coin.revealed || !room.coin.question) {
        return { error: { status: 409, error: 'No coin flip to guess' } };
      }
      if (room.coin.guesses[side] !== null) return { error: { status: 409, error: 'Already locked' } };
      const guesses = [...room.coin.guesses];
      guesses[side] = guess;
      const coin = { ...room.coin, guesses };
      let state = room.state;
      if (guesses[0] !== null && guesses[1] !== null) {
        const winner = coinWinner(coin.question.answer, guesses);
        coin.revealed = true;
        coin.winner = winner;
        state = { ...state, winnerIdx: winner, actor: winner };
      }
      return { room: { ...room, coin, state } };
    });
    if (out.error) return res.status(out.error.status).json({ error: out.error.error });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(publicRoom(out.room, [true, true]));
  } catch (err) {
    console.error('guess error:', err);
    return res.status(500).json({ error: 'Room storage is not available' });
  }
}
