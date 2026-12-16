// A sponsored TEST game ends by itself once the last real person is out, with the bots placed by their chips.
// One person (who folds for 22 s so both tables are mid-game, then shoves every hand) + 11 bots on two tables.   LOCAL server (DEV=1): node test/testgame.mjs
import { randomHex, verifyHand } from '../public/js/shuffle.js';
import { makeMember } from './lib-member.mjs';
const BASE = 'http://127.0.0.1:8799', WS = BASE.replace('http', 'ws'), KEY = 'local-admin-key-for-dev-only-123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = []; const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const admin = { pid: randomHex(8), token: randomHex(24) };
const mk = await (await fetch(BASE + '/api/admin/sponsored', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ ...admin,
  settings: { name: 'Bots ' + randomHex(3), bb: 20, startStack: 200, tableSize: 6, turnSeconds: 15, levelMinutes: 2, proofs: 'hand' }, sponsor: { name: 'Test Pub', prizes: ['$5'], value: 5, test: true, cash: true } }) })).json();
const TC = mk.code; check(!!TC, 'made ' + TC);
const me = { pid: randomHex(8), token: randomHex(24), name: 'P' + randomHex(3), email: `success+tg${Date.now()}@simulator.amazonses.com` };
await makeMember(BASE, { ...me, profile: {} });
const sock = (p) => new Promise((res) => { const ws = new WebSocket(`${WS}/api/m/${TC}/ws?pid=${p.pid}&token=${p.token}`); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state') p.last = m; if (m.t === 'error') console.log('error:', m.text); }; ws.onopen = () => res(ws); });
const mine = await sock(me), host = await sock(admin);
mine.send(JSON.stringify({ t: 'register', name: me.name, rules: true })); await sleep(500);
host.send(JSON.stringify({ t: 'addbot', count: 11 })); await sleep(500);
host.send(JSON.stringify({ t: 'start' })); await sleep(1500);
check(me.last.tourney.status === 'running' && me.last.tourney.players.length === 12, 'running with 12');
const codes = me.last.tourney.tables.map((t) => t.code); check(codes.length === 2, 'two tables: ' + codes.join(' ')); const t0 = Date.now(); let table = null, tws = null;
const join = (code) => { table = code; tws?.close(); tws = new WebSocket(`${WS}/api/t/${code}/ws?pid=${me.pid}&token=${me.token}`);
  tws.onopen = () => tws.send(JSON.stringify({ t: 'hello' }));
  tws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state' && m.legal && m.hand?.toAct === m.me.seat && m.hand.street !== 'done') { const L = m.legal, w = tws; setTimeout(() => w.send(JSON.stringify(Date.now() - t0 < 22000 ? { t: 'act', type: L.canCheck ? 'check' : 'fold' } : L.canRaise ? { t: 'act', type: 'raise', to: L.maxTo } : { t: 'act', type: L.canCheck ? 'check' : 'call' })), 20); } }; };
let outAt = null;
while (Date.now() - t0 < 400000) {
  const T = me.last.tourney;
  if (T.status === 'finished') break;
  if (me.last.me.table && me.last.me.table !== table) join(me.last.me.table);
  if (me.last.me.place && !outAt) outAt = Date.now();
  await sleep(200);
}
const T = me.last.tourney;
console.log('secs', Math.round((Date.now() - t0) / 1000), 'my place', me.last.me.place, '|', T.notice);
check(T.status === 'finished', 'finished');
check(T.places.map((p) => p.place).sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8,9,10,11,12', 'places 1 to 12, each once: ' + T.places.map((p) => `${p.place} ${p.name}`).join(', '));
if (me.last.me.place > 2) check(/only bots were left/.test(T.notice || ''), 'ended because only bots were left');
else console.log('note: I lasted to the end, run again to test the early finish');
check(!outAt || Date.now() - outAt < 3000, 'no waiting after I was out');
await sleep(25000); // a hand still running at the other table plays out; then nothing more is dealt
const n = async () => Promise.all(codes.map(async (c) => (await (await fetch(`${BASE}/api/t/${c}/hands`)).json()).hands.length));
const a = await n(); await sleep(20000); const b = await n();
check(a.join() === b.join(), `no more hands dealt (${a.join()} then ${b.join()})`);
for (const c of codes) {
  const { status } = await (await fetch(`${BASE}/api/t/${c}/info`)).json();
  const { hands } = await (await fetch(`${BASE}/api/t/${c}/hands`)).json(); let ok = 0;
  for (const h of hands) if ((await verifyHand(await (await fetch(`${BASE}/api/t/${c}/hands/${h.no}`)).json())).ok) ok++;
  check(status === 'finished' && ok === hands.length, `table ${c} ${status}: ${ok} of ${hands.length} proofs open and good`);
}
console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'all good'); process.exit(fails.length ? 1 : 0);
