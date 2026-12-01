// lib/draw.js
// Helpers for per-question difficulty (the `multiplier` column in the sheets)
// and for drawing the questions of a game so that the points up for grabs add up to an even number.

const SLOTS_PER_CATEGORY = 2;

/**
 * Reads a multiplier cell. Only 1, 2 and 3 are valid; anything else (empty, text, 0, 4, ...)
 * returns the fallback so a typo in the sheet never breaks the game.
 */
export function parseMultiplier(raw, fallback) {
  const s = String(raw ?? '').trim();
  return /^[123]$/.test(s) ? parseInt(s, 10) : fallback;
}

function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Draws SLOTS_PER_CATEGORY random questions from each chosen category.
 * If the sum of their multipliers is odd, one question is swapped for another question of the
 * same category with a different parity, which makes the total even.
 *
 * pools: { [categoryName]: [{ multiplier, ... }] }
 * Returns { drawn, total, balanced }
 *   drawn:    { [categoryName]: [question with slotIndex, ...] }
 *   total:    sum of all multipliers of the drawn questions
 *   balanced: true when total is even (false only if the pools make an even total impossible)
 */
export function drawQuestions(pools, categoryNames, { rng = Math.random } = {}) {
  const picks = {};
  for (const name of categoryNames) {
    picks[name] = shuffle(pools[name] || [], rng).slice(0, SLOTS_PER_CATEGORY);
  }

  const sum = () => categoryNames.reduce(
    (acc, name) => acc + picks[name].reduce((s, q) => s + q.multiplier, 0), 0);

  if (sum() % 2 !== 0) {
    const options = [];
    for (const name of categoryNames) {
      picks[name].forEach((current, idx) => {
        for (const candidate of pools[name] || []) {
          if (picks[name].includes(candidate)) continue;
          if (candidate.multiplier % 2 !== current.multiplier % 2) {
            options.push({ name, idx, candidate });
          }
        }
      });
    }
    if (options.length > 0) {
      const { name, idx, candidate } = options[Math.floor(rng() * options.length)];
      picks[name][idx] = candidate;
    }
  }

  const drawn = {};
  for (const name of categoryNames) {
    drawn[name] = picks[name].map((q, slotIndex) => ({ ...q, slotIndex }));
  }
  const total = sum();
  return { drawn, total, balanced: total % 2 === 0 };
}
