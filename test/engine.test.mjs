import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCard as P, cardName } from '../public/js/cards.js';
import { best, score5 } from '../public/js/evaluator.js';
import { startHand, act, legal, nextDeal, buildPots } from '../public/js/engine.js';
import { dealLayout } from '../public/js/shuffle.js';

const cards = (s) => s.split(' ').map(P);

test('hand ranking order', () => {
  const order = [
    'As Kd 9h 7c 3s', '2s 2d 9h 7c 3s', '2s 2d 9h 9c 3s', '2s 2d 2h 9c 3s', 'As 2d 3h 4c 5s',
    '6s 2d 3h 4c 5s', '2h 7h 9h Jh Kh', '2s 2d 2h 9c 9s', '2s 2d 2h 2c 9s', 'As 2s 3s 4s 5s', 'Ts Js Qs Ks As',
  ].map((h) => score5(cards(h)));
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `index ${i}`);
  assert.equal(score5(cards('As Kd 9h 7c 3s')), score5(cards('Ah Kc 9s 7d 3h')));
  assert.ok(score5(cards('As Ad Kh 7c 3s')) > score5(cards('As Ad Qh Jc Ts')));
});

test('best of seven + names', () => {
  assert.equal(best(cards('Ah Kh Qh Jh Th 2c 3d')).name, 'Royal flush');
  assert.equal(best(cards('Kh Kd Ks 7c 7d 2c 3d')).name, 'Full house, Kings over Sevens');
  assert.equal(best(cards('Ah 2d 3s 4c 5h 9c Kd')).name, 'Straight, Five high');
  assert.equal(best(cards('2h 2d 3s 3c 4h 4c Kd')).name, 'Two pair, Fours and Threes');
});

// Build a deck so that the given seats get the given hole cards and board, rest filled in.
function rig(dealOrder, holes, board) {
  const used = new Set([...Object.values(holes).flat(), ...board].map(P));
  const rest = [...Array(52).keys()].filter((c) => !used.has(c));
  const deck = new Array(52).fill(-1);
  const n = dealOrder.length;
  dealOrder.forEach((s, i) => { deck[i] = P(holes[s][0]); deck[n + i] = P(holes[s][1]); });
  const p = 2 * n;
  [1, 2, 3, 5, 7].forEach((k, i) => { deck[p + k] = P(board[i]); });
  for (let i = 0; i < 52; i++) if (deck[i] < 0) deck[i] = rest.shift();
  const lay = dealLayout(dealOrder, deck);
  assert.deepEqual(lay.board.map(cardName), board);
  return deck;
}

function table(stacks, sb = 5, bb = 10) {
  return {
    settings: { sb, bb },
    seats: stacks.map((st, i) => (st == null ? null : { pid: 'p' + i, name: 'P' + i, stack: st, sitOut: false })),
    button: -1,
    hand: null,
  };
}
const total = (t) => t.seats.reduce((a, s) => a + (s ? s.stack : 0), 0) + (t.hand && t.hand.street !== 'done' ? Object.values(t.hand.players).reduce((a, p) => a + p.total, 0) : 0);

test('three-way: blinds, order, everyone folds to big blind', () => {
  const t = table([1000, 1000, 1000]);
  const plan = nextDeal(t);
  assert.equal(plan.button, 0);
  assert.deepEqual(plan.dealOrder, [1, 2, 0]);
  const h = startHand(t, { deck: [...Array(52).keys()], handNo: 1, plan });
  assert.equal(h.sbSeat, 1); assert.equal(h.bbSeat, 2); assert.equal(h.toAct, 0);
  assert.ok(act(t, 0, { type: 'fold' }).ok);
  assert.equal(h.toAct, 1);
  assert.ok(act(t, 1, { type: 'fold' }).ok);
  assert.equal(h.street, 'done');
  assert.equal(t.seats[2].stack, 1005);
  assert.equal(total(t), 3000);
});

test('heads up: button is small blind and acts first preflop, last after', () => {
  const t = table([500, 500]);
  const plan = nextDeal(t);
  const h = startHand(t, { deck: [...Array(52).keys()], handNo: 1, plan });
  assert.equal(h.sbSeat, h.button);
  assert.equal(h.toAct, h.button);
  act(t, h.button, { type: 'call' });
  assert.equal(h.toAct, h.bbSeat, 'big blind gets the option');
  act(t, h.bbSeat, { type: 'check' });
  assert.equal(h.street, 'flop');
  assert.equal(h.toAct, h.bbSeat, 'non-button acts first after the flop');
});

test('min raise and big blind option', () => {
  const t = table([1000, 1000, 1000]);
  const h = startHand(t, { deck: [...Array(52).keys()], handNo: 1 });
  assert.equal(legal(t, 0).minTo, 20);
  assert.equal(act(t, 0, { type: 'raise', to: 15 }).ok, false);
  act(t, 0, { type: 'raise', to: 30 }); // raise by 20
  assert.equal(legal(t, 1).minTo, 50);
  act(t, 1, { type: 'call' });
  act(t, 2, { type: 'call' });
  assert.equal(h.street, 'flop');
  assert.equal(h.toAct, 1);
});

test('short all-in raise does not reopen betting', () => {
  // seat 0 button, 1 SB, 2 BB, 3 UTG with only 35 chips
  const t = table([1000, 1000, 1000, 35]);
  t.button = -1;
  const h = startHand(t, { deck: [...Array(52).keys()], handNo: 1 });
  assert.deepEqual(h.dealOrder, [1, 2, 3, 0]);
  act(t, 3, { type: 'call' }); // UTG limps 10
  act(t, 0, { type: 'raise', to: 30 }); // button raises to 30 (full raise of 20)
  act(t, 1, { type: 'fold' });
  act(t, 2, { type: 'call' });
  // UTG goes all-in to 35: only 5 more, not a full raise
  act(t, 3, { type: 'raise', to: 35 });
  assert.equal(h.toAct, 0);
  assert.equal(legal(t, 0).canRaise, false, 'button already acted on a full raise; may only call');
  act(t, 0, { type: 'call' });
  assert.equal(legal(t, 2).canRaise, false);
  act(t, 2, { type: 'call' });
  assert.equal(h.street, 'flop');
});

test('side pots: short stack wins main, big stack wins side', () => {
  const order = [1, 2, 0];
  const deck = rig(order,
    { 1: ['As', 'Ad'], 2: ['Ks', 'Kd'], 0: ['Qs', 'Qd'] },
    ['2c', '7h', '9d', 'Jc', '3s']);
  const t = table([1000, 100, 500]);
  const h = startHand(t, { deck, handNo: 1 });
  act(t, 0, { type: 'raise', to: 1000 });
  act(t, 1, { type: 'call' });
  act(t, 2, { type: 'call' });
  assert.equal(h.street, 'done');
  assert.equal(h.board.length, 5);
  // main 300 to seat 1 (aces); side 800 (seats 0,2) to seat 2 (kings); 500 back to seat 0
  assert.equal(t.seats[1].stack, 300);
  assert.equal(t.seats[2].stack, 800);
  assert.equal(t.seats[0].stack, 500);
  assert.equal(h.result.hands[1].name, 'Pair of Aces');
});

test('split pot with odd chip goes left of button', () => {
  const order = [1, 2, 0];
  const deck = rig(order,
    { 1: ['2s', '3d'], 2: ['2h', '3c'], 0: ['4s', '5d'] },
    ['Ac', 'Kh', 'Qd', 'Jc', 'Ts']);
  const t = table([1000, 1000, 1000], 5, 10);
  const h = startHand(t, { deck, handNo: 1 });
  act(t, 0, { type: 'fold' });
  act(t, 1, { type: 'call' });
  act(t, 2, { type: 'check' });
  for (const _ of [1, 2, 3]) { act(t, h.toAct, { type: 'check' }); act(t, h.toAct, { type: 'check' }); }
  assert.equal(h.street, 'done');
  assert.equal(t.seats[1].stack + t.seats[2].stack, 2000);
  assert.equal(t.seats[1].stack, 1000);
});

test('random play never creates or destroys chips', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let game = 0; game < 300; game++) {
    const n = 2 + Math.floor(rnd() * 8);
    const t = table(Array.from({ length: n }, () => 20 + Math.floor(rnd() * 400)));
    const start = total(t);
    for (let hand = 0; hand < 20 && nextDeal(t); hand++) {
      const deck = [...Array(52).keys()].sort(() => rnd() - 0.5);
      const h = startHand(t, { deck, handNo: hand + 1 });
      let guard = 0;
      while (h.street !== 'done') {
        assert.ok(guard++ < 200, 'hand never ends');
        const L = legal(t, h.toAct);
        assert.ok(L, 'toAct has legal moves');
        const r = rnd();
        let a;
        if (r < 0.15) a = { type: 'fold' };
        else if (r < 0.65) a = { type: 'call' };
        else if (L.canRaise) a = { type: 'raise', to: L.minTo + Math.floor(rnd() * (L.maxTo - L.minTo + 1)) };
        else a = { type: 'call' };
        const res = act(t, h.toAct, a);
        assert.ok(res.ok, res.error);
        assert.equal(total(t), start);
      }
      assert.equal(total(t), start);
      for (const s of t.seats) assert.ok(s.stack >= 0);
    }
  }
});

test('pots math', () => {
  const h = { dealOrder: [0, 1, 2], players: { 0: { total: 50, folded: false }, 1: { total: 100, folded: true }, 2: { total: 200, folded: false } } };
  const pots = buildPots(h);
  assert.deepEqual(pots, [{ amount: 150, eligible: [0, 2] }, { amount: 200, eligible: [2] }]);
});
