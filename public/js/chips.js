// Chips, for the app and the TV: casino colours, piles on the felt, and chips that travel
// player -> their bet -> the pot -> the winner.
export const CHIP_MS = 620;
const CHIPS = [[5000, 'gold'], [1000, 'purple'], [500, 'purple'], [100, 'black'], [25, 'green'], [5, 'red'], [1, 'white']];
export function chipColours(amount, max) { // biggest first, so a big bet looks big
  const out = [];
  for (const [v, colour] of CHIPS) while (amount >= v && out.length < max) { out.push(colour); amount -= v; }
  return out;
}
export const chipStack = (amount, max) => (amount > 0 ? `<span class="stk">${chipColours(amount, max).map((c) => `<i class="${c}"></i>`).join('')}</span>` : '');
// What is already in the middle: the pot less the bets still in front of people.
export const inMiddle = (h) => h.pot - Object.values(h.players).reduce((a, p) => a + p.committed, 0);
export const calm = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const middleOf = (el) => { const r = el?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

// Works out what moved since the last update, from the hand's public log. Nothing is replayed when a table is
// first opened, when the tab was hidden, or when the device asks for less motion.
export const chipFlow = () => ({
  was: null, betLand: {}, boardAt: 0, boardFrom: 0,
  reset() { this.was = null; this.betLand = {}; this.boardAt = 0; this.boardFrom = 0; },
  skip(S) { // remember where things stand, move nothing
    const h = S.hand;
    this.was = { table: S.table.id, no: h ? h.no : 0, len: h ? h.log.length : 0, board: h ? h.board.length : 0, bets: h ? Object.fromEntries(Object.entries(h.players).map(([k, p]) => [k, p.committed])) : {} };
  },
  plan(S) {
    const h = S.hand, was = this.was, now = Date.now();
    const plan = { moves: [], boardAt: 0, winAt: 0 };
    this.skip(S);
    const same = was && h && was.table === S.table.id && was.no === h.no;
    if (same) plan.boardAt = this.boardAt; else { this.betLand = {}; this.boardAt = 0; this.boardFrom = 0; }
    if (!h || !was || was.table !== S.table.id || calm()) return plan;
    const bets = same ? { ...was.bets } : {};
    let t = 0, dealt = false;
    const gather = () => {
      const from = Object.entries(bets).filter(([, v]) => v > 0);
      if (!from.length) return;
      for (const [seat, amount] of from) { plan.moves.push({ kind: 'toPot', seat, amount, at: t }); bets[seat] = 0; }
      t += CHIP_MS + 120;
    };
    for (const l of h.log.slice(same ? was.len : 0)) {
      if (l.type === 'deal') { gather(); if (!dealt) { dealt = true; this.boardFrom = same ? was.board : 0; plan.boardAt = this.boardAt = now + t; } continue; }
      const add = l.to != null ? l.to - (bets[l.seat] || 0) : l.amount || 0;
      if (!(add > 0)) continue;
      plan.moves.push({ kind: 'bet', seat: l.seat, amount: add, at: t });
      bets[l.seat] = (bets[l.seat] || 0) + add;
      this.betLand[l.seat] = now + t + CHIP_MS - 60;
      t += ['sb', 'bb'].includes(l.type) ? 150 : CHIP_MS;
    }
    if (h.street === 'done' && h.result) { gather(); plan.winAt = now + t; }
    return plan;
  },
  // Chips still in the air: the pile (or the new board card) shows when they land.
  betWait(seat) { return Math.max(0, (this.betLand[seat] || 0) - Date.now()); },
  cardWait(i) { return i >= this.boardFrom ? Math.max(0, this.boardAt - Date.now()) : 0; },
});

// Throw a few chips from a to b on a fixed layer. kind: bet, toPot or win. size: px across.
export function tossChips(layer, a, b, amount, at, kind, size = 24) {
  const win = kind === 'win', k = size / 24;
  chipColours(amount, win ? 12 : 7).forEach((colour, i) => {
    const c = document.createElement('i');
    c.className = `flychip ${colour}`;
    c.dataset.fly = kind;
    const jx = (Math.random() - 0.5) * 18 * k, jy = (Math.random() - 0.5) * 10 * k;
    c.style.cssText = `left:${a.x}px;top:${a.y}px;--fs:${size}px`;
    layer.appendChild(c);
    const dx = b.x - a.x, dy = b.y - a.y, lift = Math.min(46 * k, Math.hypot(dx, dy) * 0.16);
    const move = c.animate([
      { transform: 'translate(0, 0) scale(.75)', opacity: 0 },
      { transform: `translate(${dx * 0.08}px, ${dy * 0.08 - lift * 0.4}px) scale(1.05)`, opacity: 1, offset: 0.1 },
      { transform: `translate(${dx * 0.5 + jx}px, ${dy * 0.5 - lift + jy}px) scale(1.2)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx + jx * 0.5}px, ${dy + jy * 0.5}px) scale(1)`, opacity: 1, offset: 0.93 },
      { transform: `translate(${dx}px, ${dy}px) scale(.95)`, opacity: 0 },
    ], { duration: win ? CHIP_MS * 1.5 : CHIP_MS, delay: at + i * (win ? 55 : 28), easing: 'cubic-bezier(.35,0,.25,1)', fill: 'both' });
    move.onfinish = move.oncancel = () => c.remove();
  });
}
