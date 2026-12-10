// Play real hands against a running server with bots, then check every proof.
//   node test/bots.mjs [baseUrl] [cash|tourney] [hands]
import { verifyHand, randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const MODE = process.argv[3] || 'cash';
const HANDS = Number(process.argv[4] || 6);
const N = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ids = Array.from({ length: N }, (_, i) => ({ pid: randomHex(8), token: randomHex(24), name: 'Bot' + (i + 1) }));
const settings = MODE === 'cash'
  ? { mode: 'cash', name: 'Bot cash ' + randomHex(3), bb: 20, startStack: 1000, maxSeats: 6, turnSeconds: 15, proofs: 'end' }
  : { mode: 'tourney', name: 'Bot tourney ' + randomHex(3), bb: 20, startStack: 1500, maxSeats: 6, turnSeconds: 15, proofs: 'end', levelMinutes: 2 };
const r = await fetch(`${BASE}/api/tables`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ids[0].pid, token: ids[0].token, settings }) });
const { code } = await r.json();
console.log('table', code, MODE);

const states = new Array(N).fill(null);
const errors = [];
const seeds = {};
const socks = ids.map((id, i) => new Promise((res) => {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/t/${code}/ws?pid=${id.pid}&token=${id.token}`);
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello' })); ws.send(JSON.stringify({ t: 'sit', seat: i, name: id.name })); res(ws); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'error') errors.push(`${id.name}: ${m.text}`);
    if (m.t !== 'state') return;
    states[i] = m;
    // privacy: I must never see another live player's hole cards before showdown
    if (m.hand && m.hand.street !== 'done') for (const [s, p] of Object.entries(m.hand.players)) if (Number(s) !== m.me.seat && p.hole) errors.push(`LEAK: ${id.name} sees seat ${s}`);
    if (m.pending && m.me.seat >= 0 && !seeds[`${i}:${m.pending.no}`]) {
      seeds[`${i}:${m.pending.no}`] = randomHex(16);
      ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: seeds[`${i}:${m.pending.no}`] }));
    }
    if (m.legal && m.hand && m.hand.toAct === m.me.seat) {
      const L = m.legal; const x = Math.random();
      let a;
      if (MODE === 'tourney' && x < Number(process.env.SHOVE || 0.5) && L.canRaise) a = { t: 'act', type: 'raise', to: L.maxTo };
      else if (x < 0.15 && !L.canCheck) a = { t: 'act', type: 'fold' };
      else if (x < 0.75 || !L.canRaise) a = { t: 'act', type: L.canCheck ? 'check' : 'call' };
      else a = { t: 'act', type: 'raise', to: L.minTo };
      setTimeout(() => ws.send(JSON.stringify(a)), 30);
    }
  };
}));
const ws = await Promise.all(socks);
if (MODE === 'tourney') { await sleep(500); ws[0].send(JSON.stringify({ t: 'start' })); }

const t0 = Date.now();
for (;;) {
  await sleep(500);
  const s = states[0];
  if (!s) continue;
  if (MODE === 'tourney' && s.table.status === 'finished') break;
  if (MODE === 'cash' && s.proofs.latest >= HANDS && (!s.hand || s.hand.street === 'done')) break;
  if (Date.now() - t0 > 240000) { console.log('TIMEOUT at hand', s.table.handNo); break; }
}
const s0 = states[0];
const chips = s0.table.seats.filter(Boolean).reduce((a, x) => a + x.stack, 0);
const buyIns = s0.table.seats.filter(Boolean).reduce((a, x) => a + x.buyIns, 0);
console.log('hands played', s0.proofs.latest, 'chips', chips, 'expected', buyIns * settings.startStack, 'sealed', s0.proofs.sealed);
if (s0.tourney) console.log('places', s0.tourney.places.map((p) => `${p.place}:${p.name}`).join(' '));

// Sealed: the record must not leak the deck or the secret.
const sealed = await (await fetch(`${BASE}/api/t/${code}/hands/1`)).json();
if (MODE === 'cash') console.log('sealed hand 1 hides secret:', !sealed.serverSeed && !sealed.deck, 'sealed flag', sealed.sealed);
if (MODE === 'cash') { ws[0].send(JSON.stringify({ t: 'reveal' })); await sleep(800); }

const { hands } = await (await fetch(`${BASE}/api/t/${code}/hands`)).json();
let ok = 0, bad = 0, seedHits = 0, seedTotal = 0, drandOk = 0;
for (const h of hands) {
  const rec = await (await fetch(`${BASE}/api/t/${code}/hands/${h.no}`)).json();
  const v = await verifyHand(rec);
  if (v.ok) ok++; else { bad++; console.log('FAIL', h.no, v.checks.filter((c) => !c.ok)); }
  if (rec.drand) drandOk++;
  ids.forEach((id, i) => { const mine = seeds[`${i}:${h.no}`]; if (mine) { seedTotal++; if (rec.clientSeeds[id.pid] === mine) seedHits++; } });
}
console.log(`verified ${ok} ok, ${bad} failed, drand in ${drandOk}/${hands.length}, player seeds included ${seedHits}/${seedTotal}`);
console.log('errors', errors.filter((e) => !/Not your turn/.test(e)).slice(0, 10), 'secs', Math.round((Date.now() - t0) / 1000));
ws.forEach((w) => w.close());
process.exit(0);
