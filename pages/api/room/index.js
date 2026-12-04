// POST /api/room  { name? }  → { code, side: 0, token }
// Creates a 2-player room; the creator is the red team.
import { initialGame } from '../../../lib/gameState';
import { newRoom, makeCode } from '../../../lib/roomLogic';
import { getStore } from '../../../lib/roomStore';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  try {
    const store = getStore();
    const name = req.body?.name;
    for (let i = 0; i < 5; i++) {
      const code = makeCode();
      const room = newRoom(code, name, initialGame());
      if (await store.create(code, room)) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ code, side: 0, token: room.tokens[0] });
      }
    }
    return res.status(503).json({ error: 'Could not create a room, try again' });
  } catch (err) {
    console.error('create room error:', err);
    return res.status(500).json({ error: 'Room storage is not available' });
  }
}
