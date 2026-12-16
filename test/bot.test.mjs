import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDeal, startHand, act, legal } from '../public/js/engine.js';
import { botMove, botStyle, handTop, preflopStrength, postflopStrength } from '../public/js/bot.js';

const card = (s) => '23456789TJQKA'.indexOf(s[0]) * 4 + 'shdc'.indexOf(s[1]);
const shuffled = () => { const d = [...Array(52).keys()]; for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };

test('starting hands rank sensibly', () => {
  const s = (a, b) => preflopStrength([card(a), card(b)]);
  assert.ok(s('As', 'Ah') > s('Ks', 'Kh'));
  assert.ok(s('Ks', 'Kh') > s('As', 'Kh'));
  assert.ok(s('As', 'Ks') > s('As', 'Kh'));
  assert.ok(s('As', 'Kh') > s('7s', '2h'));
  assert.equal(s('7s', '2h'), 0);
});

test('made hands rank sensibly after the flop', () => {
  const p = (h, b) => postflopStrength(h.map(card), b.map(card));
  const board = ['Ks', '7d', '2c'];
  assert.ok(p(['Kh', 'Qd'], board) > p(['7h', '8d'], board)); // top pair beats middle pair
  assert.ok(p(['7h', '7c'], board) > p(['Kh', 'Qd'], board)); // a set beats top pair
  assert.ok(p(['Kh', 'Qd'], board) > p(['Ah', 'Qc'], board)); // a pair beats ace high
});

test('bots only ever make legal moves and chips are kept', () => {
  for (let game = 0; game < 40; game++) {
    const T = { settings: { sb: 10, bb: 20 }, seats: Array.from({ length: 6 }, (_, i) => ({ pid: 'b' + i, name: 'B' + i, stack: 2000, sitOut: false })), button: -1, hand: null };
    for (let hand = 1; hand <= 40; hand++) {
      const plan = nextDeal(T);
      if (!plan) break;
      startHand(T, { deck: shuffled(), handNo: hand, plan });
      let guard = 0;
      while (T.hand.street !== 'done' && guard++ < 200) {
        const seat = T.hand.toAct;
        const L = legal(T, seat);
        const move = botMove({ hole: T.hand.players[seat].hole, board: T.hand.board, legal: L, stack: T.seats[seat].stack, bb: 20, players: plan.dealOrder.length, style: botStyle('Bot' + seat) });
        const r = act(T, seat, move);
        assert.ok(r.ok, `illegal bot move ${JSON.stringify(move)} with ${JSON.stringify(L)}: ${r.error}`);
      }
      assert.equal(T.hand.street, 'done');
      assert.equal(T.seats.reduce((a, s) => a + s.stack, 0), 12000);
    }
  }
});

test('hands are placed from best to worst', () => {
  const t = (a, b) => handTop([card(a), card(b)]);
  assert.ok(t('As', 'Ah') < 0.01);
  assert.ok(t('As', 'Kh') < 0.12);
  assert.ok(t('7s', '2h') > 0.9);
});

test('bots join in: not too tight, not every hand, and a bot keeps its style', () => {
  assert.equal(botStyle('Juno'), botStyle('Juno'));
  let dealt = 0, played = 0;
  for (let g = 0; g < 400; g++) {
    const names = ['Lou', 'Juno', 'Gus', 'Nell', 'Otto', 'Kit'];
    const T = { settings: { sb: 10, bb: 20 }, seats: names.map((n) => ({ pid: n, name: n, stack: 2000, sitOut: false })), button: g % 6, hand: null };
    const plan = nextDeal(T);
    startHand(T, { deck: shuffled(), handNo: 1, plan });
    while (T.hand.street === 'preflop') {
      const seat = T.hand.toAct;
      act(T, seat, botMove({ hole: T.hand.players[seat].hole, board: [], legal: legal(T, seat), stack: T.seats[seat].stack, bb: 20, players: 6, style: botStyle(names[seat]) }));
    }
    dealt += 6;
    played += new Set(T.hand.log.filter((l) => l.street === 'preflop' && ['call', 'bet', 'raise'].includes(l.type)).map((l) => l.seat)).size;
  }
  const share = played / dealt;
  assert.ok(share > 0.22 && share < 0.55, `bots played ${Math.round(share * 100)}% of hands`);
});
