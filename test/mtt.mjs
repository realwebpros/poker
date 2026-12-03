// Play a whole multi-table tournament with bots, then check places, chips and every proof.
//   node test/mtt.mjs [baseUrl] [players] [tableSize]
import { verifyHand, randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const N = Number(process.argv[3] || 14);
const SIZE = Number(process.argv[4] || 6);
const START = 1500;
const WS = BASE.replace('http', 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const codes = new Set();
let moves = 0;

const bots = Array.from({ length: N }, (_, i) => ({ pid: randomHex(8), token: randomHex(24), name: 'Bot' + (i + 1), t: null, table: null, tws: null, out: null }));
const r = await fetch(`${BASE}/api/tourneys`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ pid: bots[0].pid, token: bots[0].token, settings: { name: 'Bot MTT', bb: 20, startStack: START, tableSize: SIZE, turnSeconds: 15, proofs: 'end', levelMinutes: 2 } }),
});
const { code: TC } = await r.json();
console.log('tournament', TC, N, 'players, tables of', SIZE);

function joinTable(b, code) {
  if (b.table === code) return;
  if (b.tws) { b.tws.onclose = null; b.tws.onerror = null; b.tws.close(); }
  b.table = code;
  codes.add(code);
  const ws = new WebSocket(`${WS}/api/t/${code}/ws?pid=${b.pid}&token=${b.token}`);
  b.tws = ws;
  const seeds = {};
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello' }));
  ws.onerror = () => errors.push(`${b.name}: socket error at ${code}`);
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'error') { if (!/Not your turn/.test(m.text)) errors.push(`${b.name}: ${m.text}`); return; }
    if (m.t !== 'state' || ws !== b.tws) return;
    if (m.me.out) b.out = m.me.out;
    if (m.me.movedTo) { moves++; return joinTable(b, m.me.movedTo); }
    if (m.hand && m.hand.street !== 'done') for (const [s, p] of Object.entries(m.hand.players)) if (Number(s) !== m.me.seat && p.hole) errors.push(`LEAK: ${b.name} sees seat ${s}`);
    if (m.pending && m.me.seat >= 0 && !seeds[m.pending.no]) {
      seeds[m.pending.no] = randomHex(16);
      ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: seeds[m.pending.no] }));
    }
    if (m.legal && m.hand && m.hand.toAct === m.me.seat && m.hand.street !== 'done') {
      const L = m.legal; const x = Math.random();
      let a;
      if (x < 0.35 && L.canRaise) a = { t: 'act', type: 'raise', to: L.maxTo };
      else if (x < 0.5 && !L.canCheck) a = { t: 'act', type: 'fold' };
      else a = { t: 'act', type: L.canCheck ? 'check' : 'call' };
      setTimeout(() => ws.send(JSON.stringify(a)), 20);
    }
  };
}

const tsocks = await Promise.all(bots.map((b) => new Promise((res) => {
  const ws = new WebSocket(`${WS}/api/m/${TC}/ws?pid=${b.pid}&token=${b.token}`);
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'register', name: b.name })); res(ws); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'error') errors.push(`${b.name} (tourney): ${m.text}`);
    if (m.t !== 'state') return;
    b.t = m;
    if (m.me.table && !b.table) joinTable(b, m.me.table);
  };
})));
await sleep(1500);
console.log('registered', bots[0].t?.tourney.players.length);
tsocks[0].send(JSON.stringify({ t: 'start' }));

const t0 = Date.now();
let lastLog = 0;
for (;;) {
  await sleep(1000);
  const T = bots[0].t?.tourney;
  if (T && T.status === 'finished') break;
  if (T && Date.now() - lastLog > 15000) {
    lastLog = Date.now();
    const chips = T.players.reduce((a, p) => a + p.stack, 0);
    console.log(`  ${Math.round((Date.now() - t0) / 1000)}s: ${T.left} left on ${T.tables.length} tables [${T.tables.map((t) => t.count).join(',')}], chips ${chips}, level ${T.level?.level}`);
  }
  if (Date.now() - t0 > 600000) { console.log('TIMEOUT'); break; }
}
await sleep(2500);
const T = bots[0].t.tourney;
const places = T.places.map((p) => p.place).sort((a, b) => a - b);
const placesOk = places.length === N && places.every((p, i) => p === i + 1);
const winner = T.players.find((p) => p.place === 1);
console.log('places complete 1..N:', placesOk, '| winner', winner?.name, 'stack', winner?.stack, 'expected', N * START, '| moves seen', moves);
const outOk = bots.every((b) => b.out || b.name === winner?.name);
console.log('every loser was told their place:', outOk);

let ok = 0, bad = 0, sealed = 0, hands = 0, drand = 0;
for (const code of codes) {
  const { hands: list } = await (await fetch(`${BASE}/api/t/${code}/hands`)).json();
  for (const h of list) {
    hands++;
    const rec = await (await fetch(`${BASE}/api/t/${code}/hands/${h.no}`)).json();
    if (rec.sealed) { sealed++; console.log("sealed", code, h.no); continue; }
    const v = await verifyHand(rec);
    if (v.ok) ok++; else { bad++; console.log('FAIL', code, h.no, v.checks.filter((c) => !c.ok)); }
    if (rec.drand) drand++;
  }
}
console.log(`tables ${codes.size}, hands ${hands}, verified ${ok}, failed ${bad}, still sealed ${sealed}, drand in ${drand}`);
console.log('errors', errors.slice(0, 10), 'secs', Math.round((Date.now() - t0) / 1000));
process.exit(placesOk && !bad && !errors.some((e) => e.startsWith('LEAK')) ? 0 : 1);
