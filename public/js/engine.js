// No-limit Texas Hold'em rules. Pure functions over a plain JSON table object, so the server can
// save it anywhere and the tests can run it in Node.
//
// table = {
//   settings: { sb, bb, ... },
//   seats: [ null | { pid, name, stack, sitOut } ],
//   button: seat index of the last button (-1 before the first hand),
//   hand: null | the hand in play (see startHand)
// }
import { best } from './evaluator.js';
import { dealLayout } from './shuffle.js';

export const STREETS = ['preflop', 'flop', 'turn', 'river'];

export function readySeats(table) {
  return table.seats.map((s, i) => (s && !s.sitOut && s.stack > 0 ? i : -1)).filter((i) => i >= 0);
}

// Seats that will be dealt in next hand, in dealing order (starting left of the button).
export function nextDeal(table) {
  const ready = readySeats(table);
  if (ready.length < 2) return null;
  const button = ready.find((i) => i > table.button) ?? ready[0];
  const bi = ready.indexOf(button);
  const dealOrder = [...ready.slice(bi + 1), ...ready.slice(0, bi + 1)];
  return { button, dealOrder };
}

export function startHand(table, { deck, handNo, plan }) {
  const { button, dealOrder } = plan || nextDeal(table);
  const layout = dealLayout(dealOrder, deck);
  const heads = dealOrder.length === 2;
  const sbSeat = heads ? button : dealOrder[0];
  const bbSeat = heads ? dealOrder[0] : dealOrder[1];
  const players = {};
  for (const s of dealOrder) {
    players[s] = { hole: layout.holes[s], committed: 0, total: 0, folded: false, allIn: false, acted: false, canRaise: true };
  }
  const h = {
    no: handNo, button, sbSeat, bbSeat, dealOrder, players, deck,
    fullBoard: layout.board, board: [], street: 'preflop',
    currentBet: 0, minRaise: table.settings.bb, toAct: null, log: [], result: null,
  };
  table.button = button;
  table.hand = h;
  put(table, sbSeat, table.settings.sb);
  put(table, bbSeat, table.settings.bb);
  h.log.push({ street: 'preflop', seat: sbSeat, type: 'sb', amount: players[sbSeat].committed });
  h.log.push({ street: 'preflop', seat: bbSeat, type: 'bb', amount: players[bbSeat].committed });
  h.currentBet = table.settings.bb;
  h.toAct = findNext(h, bbSeat);
  if (h.toAct == null) endStreet(table);
  return h;
}

// Move chips from a seat's stack into the pot (as much as they have).
function put(table, seat, amount) {
  const p = table.hand.players[seat];
  const pay = Math.min(amount, table.seats[seat].stack);
  table.seats[seat].stack -= pay;
  p.committed += pay;
  p.total += pay;
  if (table.seats[seat].stack === 0) p.allIn = true;
  return pay;
}

const canAct = (p) => !p.folded && !p.allIn;
const activeCount = (h) => Object.values(h.players).filter(canAct).length;
const live = (h) => h.dealOrder.filter((s) => !h.players[s].folded);

function needsAction(h, seat) {
  const p = h.players[seat];
  if (!canAct(p)) return false;
  if (p.committed < h.currentBet) return true;
  return !p.acted && activeCount(h) > 1;
}

// The next seat after `from` (in dealing order) that still has to act, or null.
function findNext(h, from) {
  const n = h.dealOrder.length;
  const start = h.dealOrder.indexOf(from);
  for (let k = 1; k <= n; k++) {
    const seat = h.dealOrder[(start + k + n) % n];
    if (needsAction(h, seat)) return seat;
  }
  return null;
}

export function pot(h) {
  return Object.values(h.players).reduce((a, p) => a + p.total, 0);
}

// What the seat may do right now.
export function legal(table, seat) {
  const h = table.hand;
  if (!h || h.street === 'done' || h.toAct !== seat) return null;
  const p = h.players[seat];
  const stack = table.seats[seat].stack;
  const toCall = Math.min(stack, h.currentBet - p.committed);
  const others = h.dealOrder.filter((s) => s !== seat && canAct(h.players[s])).length;
  const maxTo = p.committed + stack;
  const canRaise = p.canRaise && stack > toCall && others > 0 && maxTo > h.currentBet;
  return {
    toCall,
    canCheck: toCall === 0,
    canRaise,
    minTo: Math.min(h.currentBet + h.minRaise, maxTo),
    maxTo,
    currentBet: h.currentBet,
    committed: p.committed,
    pot: pot(h),
  };
}

// action = { type: 'fold' | 'check' | 'call' | 'raise', to } ; `to` = total bet this street for a raise.
export function act(table, seat, action) {
  const h = table.hand;
  const L = legal(table, seat);
  if (!L) return { ok: false, error: 'Not your turn' };
  const p = h.players[seat];
  let { type } = action;
  if (type === 'call' && L.toCall === 0) type = 'check';
  if (type === 'check' && !L.canCheck) return { ok: false, error: 'You have to call or fold' };

  if (type === 'fold') {
    p.folded = true;
    h.log.push({ street: h.street, seat, type: 'fold' });
  } else if (type === 'check') {
    h.log.push({ street: h.street, seat, type: 'check' });
  } else if (type === 'call') {
    const paid = put(table, seat, L.toCall);
    h.log.push({ street: h.street, seat, type: 'call', amount: paid, allIn: p.allIn });
  } else if (type === 'raise') {
    if (!L.canRaise) return { ok: false, error: 'You can only call or fold here' };
    let to = Math.floor(Number(action.to));
    if (!Number.isFinite(to)) return { ok: false, error: 'Bad amount' };
    if (to >= L.maxTo) to = L.maxTo;
    if (to < L.minTo) return { ok: false, error: `The smallest raise is to ${L.minTo}` };
    const raiseBy = to - h.currentBet;
    const wasBet = h.currentBet === 0;
    put(table, seat, to - p.committed);
    if (raiseBy >= h.minRaise) {
      // A full raise: everyone else gets to act (and re-raise) again.
      h.minRaise = raiseBy;
      for (const s of h.dealOrder) if (s !== seat) { h.players[s].acted = false; h.players[s].canRaise = true; }
    }
    // A short all-in raise does not reopen the betting: those who already acted may only call or fold.
    h.currentBet = to;
    h.log.push({ street: h.street, seat, type: wasBet ? 'bet' : 'raise', to, allIn: p.allIn });
  } else {
    return { ok: false, error: 'Unknown action' };
  }
  p.acted = true;
  p.canRaise = false;

  if (live(h).length === 1) {
    finish(table);
    return { ok: true };
  }
  const next = findNext(h, seat);
  if (next != null) h.toAct = next;
  else endStreet(table);
  return { ok: true };
}

function endStreet(table) {
  const h = table.hand;
  for (;;) {
    const i = STREETS.indexOf(h.street);
    if (i === 3) { finish(table); return; }
    h.street = STREETS[i + 1];
    h.board = h.fullBoard.slice(0, i === 0 ? 3 : i === 1 ? 4 : 5);
    for (const p of Object.values(h.players)) { p.committed = 0; p.acted = false; p.canRaise = true; }
    h.currentBet = 0;
    h.minRaise = table.settings.bb;
    h.log.push({ street: h.street, type: 'deal', board: h.board.slice() });
    // First to act after the flop is the first seat left of the button still in.
    const first = h.dealOrder.find((s) => needsAction(h, s));
    if (first != null) { h.toAct = first; return; }
    // Nobody can bet (everyone left is all-in): run the board out.
  }
}

// Split the chips into a main pot and side pots by how much each live player could cover.
export function buildPots(h) {
  const entries = h.dealOrder.map((s) => ({ seat: s, total: h.players[s].total, live: !h.players[s].folded }));
  const levels = [...new Set(entries.filter((e) => e.live).map((e) => e.total))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const L of levels) {
    const amount = entries.reduce((a, e) => a + Math.max(0, Math.min(e.total, L) - prev), 0);
    const eligible = entries.filter((e) => e.live && e.total >= L).map((e) => e.seat);
    if (amount > 0) {
      const last = pots[pots.length - 1];
      if (last && last.eligible.join() === eligible.join()) last.amount += amount;
      else pots.push({ amount, eligible });
    }
    prev = L;
  }
  const leftover = entries.reduce((a, e) => a + Math.max(0, e.total - prev), 0);
  if (leftover && pots.length) pots[pots.length - 1].amount += leftover;
  return pots;
}

function finish(table) {
  const h = table.hand;
  const liveSeats = live(h);
  const won = {};
  const give = (seat, n) => { won[seat] = (won[seat] || 0) + n; table.seats[seat].stack += n; };
  const result = { pots: [], shown: {}, hands: {}, byFold: liveSeats.length === 1 };
  h.toAct = null;

  if (result.byFold) {
    give(liveSeats[0], pot(h));
    result.pots.push({ amount: pot(h), winners: [liveSeats[0]] });
  } else {
    h.board = h.fullBoard.slice(0, 5);
    const scores = {};
    for (const s of liveSeats) {
      const b = best([...h.players[s].hole, ...h.board]);
      scores[s] = b.score;
      result.shown[s] = h.players[s].hole;
      result.hands[s] = { name: b.name, cards: b.cards };
    }
    for (const p of buildPots(h)) {
      const top = Math.max(...p.eligible.map((s) => scores[s]));
      const winners = p.eligible.filter((s) => scores[s] === top); // already in order left of the button
      const share = Math.floor(p.amount / winners.length);
      let odd = p.amount - share * winners.length;
      for (const w of winners) give(w, share + (odd-- > 0 ? 1 : 0));
      result.pots.push({ amount: p.amount, winners, returned: p.eligible.length === 1 });
    }
  }
  result.won = won;
  h.result = result;
  h.street = 'done';
  h.log.push({ street: 'done', type: 'result', won });
}

// When the clock runs out: check if free, otherwise fold.
export function timeoutAction(table, seat) {
  const L = legal(table, seat);
  if (!L) return null;
  return act(table, seat, { type: L.canCheck ? 'check' : 'fold' });
}
