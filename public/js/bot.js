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

// What share of all starting hands is at least this good: 0.005 = the very best, 1 = the worst.
let ladder = null;
export function handTop(hole) {
  if (!ladder) {
    ladder = [];
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) ladder.push(preflopStrength([a, b]));
    ladder.sort((x, y) => y - x);
  }
  const s = preflopStrength(hole);
  let lo = 0, hi = ladder.length; // how many hands are as good or better
  while (lo < hi) { const m = (lo + hi) >> 1; if (ladder[m] >= s) lo = m + 1; else hi = m; }
  return lo / ladder.length;
}

// Every bot has its own way to play, and it always goes with the name, so regulars get to know them.
// plays: share of hands it enters at a six-player table. push: how often it bets or raises. nosy: how lightly it calls.
const STYLES = [
  { plays: 0.26, push: 0.5, nosy: 0.75, bluff: 0.12 }, // steady
  { plays: 0.36, push: 0.65, nosy: 0.8, bluff: 0.22 }, // likes to bet
  { plays: 0.46, push: 0.3, nosy: 1.0, bluff: 0.08 }, // likes to see cards
  { plays: 0.52, push: 0.7, nosy: 0.95, bluff: 0.32 }, // wild
];
export const botStyle = (name = '') => STYLES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % STYLES.length];

// Pick a move. rnd is a 0..1 random function (so tests can make it repeatable).
export function botMove({ hole, board, legal: L, stack, bb, players = 6, style = STYLES[1] }, rnd = Math.random) {
  const potAfter = L.pot + L.toCall;
  const odds = L.toCall ? L.toCall / potAfter : 0;
  const to = (f) => Math.min(L.maxTo, Math.max(L.minTo, Math.round(L.currentBet + f * potAfter)));
  const pass = { type: L.canCheck ? 'check' : 'call' };
  const raise = (f) => (L.canRaise ? { type: 'raise', to: to(f) } : pass);
  const heavy = L.toCall / Math.max(1, stack); // how much of what it has left it would cost to call

  if (!board.length) {
    const top = handTop(hole);
    // Fewer players: more hands are worth playing.
    const range = Math.min(0.9, style.plays * (1 + Math.max(0, 6 - players) * 0.2));
    // Ten big blinds or less: move all in or get out.
    if (stack <= bb * 10 && L.canRaise && top < range * 0.6) return { type: 'raise', to: L.maxTo };
    // The more it costs, the better the hand has to be.
    const cost = L.toCall / bb;
    let need = range * (cost <= 1 ? 1 : cost <= 4 ? 0.7 : cost <= 10 ? 0.35 : 0.15);
    if (heavy > 0.35) need = Math.min(need, players <= 2 ? 0.2 : 0.1);
    const raised = L.currentBet / bb;
    if (top < (raised <= 1 ? range * 0.5 : raised <= 5 ? 0.08 : 0.03) && rnd() < style.push + 0.2) return raise(0.6 + rnd() * 0.5);
    if (L.canCheck || top < need) return pass;
    return { type: 'fold' };
  }

  const strength = postflopStrength(hole, board);
  // Calling or raising for a big part of its chips takes a real hand: three of a kind or better raises, two pair calls.
  const deep = stack > bb * 25;
  if (deep && L.toCall > bb * 12 && strength < 0.78) return odds < 0.4 && strength > (heavy > 0.3 ? 0.65 : 0.5) ? { type: 'call' } : { type: 'fold' };
  if (strength > 0.65) return rnd() < style.push + 0.3 ? raise(0.5 + rnd() * 0.6) : pass; // two pair or better
  if (L.canCheck) return rnd() < (strength > 0.36 ? style.push : style.bluff) ? raise(0.35 + rnd() * 0.4) : pass;
  if (heavy > 0.4 && strength < 0.55) return { type: 'fold' }; // not for most of its chips
  if (strength < 0.3 && heavy < 0.15 && rnd() < style.bluff * 0.2) return raise(0.8); // the odd bluff raise
  if (odds < strength * style.nosy) return { type: 'call' };
  return { type: 'fold' };
}
