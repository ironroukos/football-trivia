// lib/coinQuestion.js
// One random coin-flip question ({ q, answer }) from the SHEET_Coin_Flip tab, or null when unavailable.
export async function fetchCoinQuestion() {
  const url = process.env.SHEET_Coin_Flip;
  if (!url) return null;
  try {
    const r = await fetch(url);
    const csv = await r.text();
    const lines = csv.trim().split('\n').filter(Boolean);
    if (lines.length < 2) return null;
    const idx = Math.floor(Math.random() * (lines.length - 1)) + 1;
    const cols = lines[idx].split(',').map((s) => s.replace(/^"|"$/g, '').trim());
    if (!cols[0] || !/\d/.test(cols[1] || '')) return null;
    return { q: cols[0], answer: cols[1] };
  } catch {
    return null;
  }
}
