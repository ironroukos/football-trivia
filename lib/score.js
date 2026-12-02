// lib/score.js
// Helpers for the "Guess the Score" category.
// NOTE: normalize() strips digits, so scores must NOT go through it.
import { normalize } from './normalize.js';

/**
 * Parses "4-0", "4 - 0", "4:0", "4–0" into [4, 0]. Returns null if no two numbers found.
 */
export function parseScore(str) {
  const m = String(str || '').match(/(\d+)\D+(\d+)/);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2], 10)];
}

export function sameScore(a, b) {
  const x = parseScore(a);
  const y = parseScore(b);
  return !!x && !!y && x[0] === y[0] && x[1] === y[1];
}

/**
 * Splits a free-text list of scorers typed by the player.
 * Accepts comma, semicolon, pipe, slash, "+", "&", " και ", " and ".
 */
export function splitNames(str) {
  return String(str || '')
    .split(/\s*[,;|/+&]\s*|\s+(?:και|and)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Removes repeated names (compared after normalize, so "Kane" and "kane" are the same).
 * Only different scorers count, so a hat-trick is one name, in the sheet and in the answer.
 */
export function uniqueNames(names) {
  const seen = new Set();
  return names.filter((n) => {
    const key = normalize(n);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
