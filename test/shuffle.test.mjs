import test from 'node:test';
import assert from 'node:assert/strict';
import { shuffleDeck, sha256Hex, hexToBytes, randomHex, verifyHand, dealLayout, roundAt, roundTime } from '../public/js/shuffle.js';

const base = { serverSeed: 'ab'.repeat(32), tableId: 'TEST01', handNo: 1, drandRound: 5, drandRandomness: 'cd'.repeat(32), clientSeeds: { b: '11', a: '22' } };

test('deterministic, a real permutation, and every input matters', async () => {
  const d1 = await shuffleDeck(base);
  assert.deepEqual([...d1].sort((a, b) => a - b), [...Array(52).keys()]);
  assert.deepEqual(await shuffleDeck(base), d1);
  assert.deepEqual(await shuffleDeck({ ...base, clientSeeds: { a: '22', b: '11' } }), d1, 'seed order does not matter');
  for (const change of [{ serverSeed: 'ac'.repeat(32) }, { handNo: 2 }, { drandRandomness: 'ce'.repeat(32) }, { clientSeeds: { a: '22', b: '12' } }, { tableId: 'TEST02' }]) {
    assert.notDeepEqual(await shuffleDeck({ ...base, ...change }), d1, JSON.stringify(change));
  }
});

test('no visible bias: each card lands in each position about equally', async () => {
  const N = 4000;
  const counts = Array.from({ length: 52 }, () => new Array(52).fill(0));
  for (let i = 0; i < N; i++) {
    const d = await shuffleDeck({ ...base, handNo: i });
    d.forEach((c, pos) => counts[c][pos]++);
  }
  // Chi-square over the 52x52 table: 52 rows x 51 degrees of freedom = 2652 expected, sd ~73.
  // Cut-off is 4 sd above (a control shuffle using Math.random scored 2568-2772 over 8 runs).
  const e = N / 52;
  let chi = 0;
  for (const row of counts) for (const o of row) chi += (o - e) ** 2 / e;
  assert.ok(chi < 2950, `chi-square ${chi.toFixed(0)}`);
});

test('verifyHand passes an honest record and catches tampering', async () => {
  const serverSeed = randomHex();
  const signature = randomHex(48);
  const drand = { round: 100, signature, randomness: await sha256Hex(hexToBytes(signature)) };
  const input = { serverSeed, tableId: 'T', handNo: 3, drandRound: 100, drandRandomness: drand.randomness, clientSeeds: { x: 'ff' } };
  const deck = await shuffleDeck(input);
  const order = [2, 5, 0];
  const lay = dealLayout(order, deck);
  const rec = {
    table: 'T', hand: 3, commit: await sha256Hex(hexToBytes(serverSeed)), committedRound: 98, serverSeed, drand,
    clientSeeds: { x: 'ff' }, dealOrder: order, holes: lay.holes, board: lay.board.slice(0, 4), deck,
  };
  const ok = await verifyHand(rec);
  assert.ok(ok.ok, JSON.stringify(ok.checks));
  const bad = structuredClone(rec);
  bad.holes[2] = [bad.holes[2][1], bad.holes[2][0]];
  assert.equal((await verifyHand(bad)).ok, false);
  const bad2 = { ...rec, clientSeeds: {} };
  assert.equal((await verifyHand(bad2)).ok, false);
  const bad3 = { ...rec, committedRound: 100 };
  assert.equal((await verifyHand(bad3)).ok, false);
});

test('drand round clock', () => {
  const now = Date.now();
  const r = roundAt(now);
  assert.ok(roundTime(r) <= now && roundTime(r + 1) > now);
});
