// Poker hand ranking. score5() gives a number where bigger always wins; best7() picks the best five of seven.
import { RANK_NAME, RANK_PLURAL } from './cards.js';

export const CATEGORY = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

export function score5(cards) {
  const ranks = cards.map((c) => c >> 2).sort((a, b) => b - a);
  const flush = cards.every((c) => (c & 3) === (cards[0] & 3));
  const count = new Map();
  for (const r of ranks) count.set(r, (count.get(r) || 0) + 1);
  // [count, rank] sorted by count then rank, both high first: gives kickers in the right order
  const groups = [...count.entries()].map(([r, n]) => [n, r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let straightHigh = -1;
  if (count.size === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 12 && ranks[1] === 3) straightHigh = 3; // A-2-3-4-5, the wheel
  }
  let cat, kick;
  if (straightHigh >= 0 && flush) { cat = 8; kick = [straightHigh]; }
  else if (groups[0][0] === 4) { cat = 7; kick = [groups[0][1], groups[1][1]]; }
  else if (groups[0][0] === 3 && groups[1][0] === 2) { cat = 6; kick = [groups[0][1], groups[1][1]]; }
  else if (flush) { cat = 5; kick = ranks; }
  else if (straightHigh >= 0) { cat = 4; kick = [straightHigh]; }
  else if (groups[0][0] === 3) { cat = 3; kick = groups.map((g) => g[1]); }
  else if (groups[0][0] === 2 && groups[1][0] === 2) { cat = 2; kick = groups.map((g) => g[1]); }
  else if (groups[0][0] === 2) { cat = 1; kick = groups.map((g) => g[1]); }
  else { cat = 0; kick = ranks; }
  let s = cat;
  for (let i = 0; i < 5; i++) s = s * 13 + (kick[i] ?? 0);
  return s;
}

export function categoryOf(score) {
  return Math.floor(score / 13 ** 5);
}

// Best five-card hand out of any number of cards (5 to 7).
export function best(cards) {
  let top = -1, topCards = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
      const s = score5(five);
      if (s > top) { top = s; topCards = five; }
    }
  return { score: top, cards: topCards, name: describe(top) };
}

// Plain words for a score: "Full house, Kings over Sevens".
export function describe(score) {
  const k = [];
  let s = score;
  for (let i = 0; i < 5; i++) { k.unshift(s % 13); s = Math.floor(s / 13); }
  const cat = s;
  switch (cat) {
    case 8: return k[0] === 12 ? 'Royal flush' : `Straight flush, ${RANK_NAME[k[0]]} high`;
    case 7: return `Four ${RANK_PLURAL[k[0]]}`;
    case 6: return `Full house, ${RANK_PLURAL[k[0]]} over ${RANK_PLURAL[k[1]]}`;
    case 5: return `Flush, ${RANK_NAME[k[0]]} high`;
    case 4: return `Straight, ${RANK_NAME[k[0]]} high`;
    case 3: return `Three ${RANK_PLURAL[k[0]]}`;
    case 2: return `Two pair, ${RANK_PLURAL[k[0]]} and ${RANK_PLURAL[k[1]]}`;
    case 1: return `Pair of ${RANK_PLURAL[k[0]]}`;
    default: return `${RANK_NAME[k[0]]} high`;
  }
}
