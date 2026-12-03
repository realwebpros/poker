// A simple house bot. It decides from ONLY what a player at its seat could know: its own two cards,
// the board, the pot and the bet in front of it. It never looks at the deck or anyone else's cards.
import { best, categoryOf } from './evaluator.js';

const rank = (c) => c >> 2;
const suit = (c) => c & 3;

// 0..1: how good two starting cards are (a loose take on the Chen formula).
export function preflopStrength([a, b]) {
  const hi = Math.max(rank(a), rank(b)), lo = Math.min(rank(a), rank(b));
  let pts = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10][hi]; // 2..A
  if (hi === lo) pts = Math.max(5, pts * 2);
  if (suit(a) === suit(b)) pts += 2;
  const gap = hi - lo - 1;
  if (hi !== lo) pts -= [0, 1, 2, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5][Math.max(0, gap)];
  if (hi !== lo && gap <= 1 && hi < 10) pts += 1;
  return Math.max(0, Math.min(1, pts / 20)) ** 0.8;
}

// 0..1 after the flop: what it has made, plus a bit for draws.
export function postflopStrength(hole, board) {
  const all = [...hole, ...board];
  const b = best(all);
  const cat = categoryOf(b.score);
  const boardCat = board.length >= 5 ? categoryOf(best(board).score) : -1;
  const boardHigh = Math.max(...board.map(rank));
  let s;
  if (cat >= 4) s = 0.86 + cat * 0.015;
  else if (cat === 3) s = 0.8;
  else if (cat === 2) s = 0.68;
  else if (cat === 1) {
    // Which pair: a pocket pair or a hole card paired with the board, and how high.
    const pairRank = [...all.map(rank)].find((r, i, arr) => arr.indexOf(r) !== i);
    const mine = hole.some((c) => rank(c) === pairRank);
    s = !mine ? 0.2 : pairRank >= boardHigh ? 0.58 : 0.4;
  } else s = 0.12 + Math.max(...hole.map(rank)) / 100;
  if (boardCat >= cat && board.length >= 5) s = Math.min(s, 0.35); // playing the board
  if (board.length < 5) {
    const suits = [0, 0, 0, 0];
    all.forEach((c) => suits[suit(c)]++);
    if (suits.some((n, i) => n === 4 && hole.some((c) => suit(c) === i))) s += 0.15;
    const ranks = new Set(all.map(rank));
    for (let lo = 0; lo <= 9; lo++) {
      let run = 0;
      for (let r = lo; r < lo + 4; r++) if (ranks.has(r)) run++;
      if (run === 4) { s += 0.08; break; }
    }
  }
  return Math.min(1, s);
}

// Pick a move. rnd is a 0..1 random function (so tests can make it repeatable).
export function botMove({ hole, board, legal: L, stack, bb }, rnd = Math.random) {
  const strength = board.length ? postflopStrength(hole, board) : preflopStrength(hole);
  const potAfter = L.pot + L.toCall;
  const odds = L.toCall ? L.toCall / potAfter : 0;
  const r = rnd();
  const to = (f) => Math.min(L.maxTo, Math.max(L.minTo, Math.round(L.currentBet + f * potAfter)));
  const raise = (f) => (L.canRaise ? { type: 'raise', to: to(f) } : { type: L.canCheck ? 'check' : 'call' });
  const short = stack <= bb * 10;

  if (short && strength > 0.55 && L.canRaise) return { type: 'raise', to: L.maxTo };
  if (strength > 0.78) return r < 0.75 ? raise(0.6 + r * 0.5) : { type: L.canCheck ? 'check' : 'call' };
  if (strength > 0.5) {
    if (L.canCheck) return r < 0.4 ? raise(0.5) : { type: 'check' };
    if (odds < strength * 0.55 || L.toCall <= bb) return { type: 'call' };
    return { type: 'fold' };
  }
  if (L.canCheck) return r < 0.08 ? raise(0.5) : { type: 'check' }; // the odd bluff
  if (L.toCall <= bb && odds < 0.25 && r < 0.6) return { type: 'call' };
  if (odds < 0.18 && strength > 0.3) return { type: 'call' };
  return { type: 'fold' };
}
