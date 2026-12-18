// A sponsored game with fewer than 2 players at its start time waits (15 min; 4 s on a local DEV test game), then the
// lone player wins (alone:'win') or the night is cancelled (alone:'cancel'). A second player during the wait starts it.
//   LOCAL server (DEV=1): node test/short-night.mjs
import { randomHex } from '../public/js/shuffle.js';
import { makeMember } from './lib-member.mjs';
const BASE = 'http://127.0.0.1:8799', WS = BASE.replace('http', 'ws'), KEY = 'local-admin-key-for-dev-only-123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = []; const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
async function game(alone) {
  const admin = { pid: randomHex(8), token: randomHex(24) };
  const mk = await (await fetch(BASE + '/api/admin/sponsored', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ ...admin,
    settings: { name: 'Short ' + randomHex(3), bb: 20, startStack: 400, tableSize: 6, turnSeconds: 15, levelMinutes: 2 },
    sponsor: { name: 'Test Pub', prizes: ['$5 tab'], value: 5, test: true, voucher: true, redeemAt: 'Test Pub', alone, startAt: Date.now() + 4000 } }) })).json();
  return mk.code;
}
async function player(TC) {
  const p = { pid: randomHex(8), token: randomHex(24), name: 'P' + randomHex(3), email: `success+sn${randomHex(4)}@simulator.amazonses.com` };
  await makeMember(BASE, { ...p, profile: {} });
  p.ws = await new Promise((res) => { const ws = new WebSocket(`${WS}/api/m/${TC}/ws?pid=${p.pid}&token=${p.token}`); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state') p.last = m; if (m.t === 'error') console.log('error:', m.text); }; ws.onopen = () => res(ws); });
  p.ws.send(JSON.stringify({ t: 'register', name: p.name, rules: true })); await sleep(500);
  return p;
}
// 1. lone player wins
let TC = await game('win'); let a = await player(TC);
check(a.last.tourney.status === 'waiting', `win game ${TC}: signing up`);
await sleep(5000);
check(!!a.last.tourney.graceUntil && /one more player/.test(a.last.tourney.notice || ''), 'start time passed with one player: waiting for one more (' + a.last.tourney.notice + ')');
await sleep(5500);
check(a.last.tourney.status === 'finished' && a.last.me.place === 1 && !a.last.tourney.cancelled, 'after the wait: the lone player finished 1st');
check(a.last.me.claim === 'open' || a.last.me.claim, 'and can claim the prize (claim: ' + a.last.me.claim + ')');
a.ws.close();
// 2. cancelled
TC = await game('cancel'); a = await player(TC);
await sleep(10500);
check(a.last.tourney.status === 'finished' && a.last.tourney.cancelled && !a.last.me.place, `cancel game ${TC}: cancelled, no place (${a.last.tourney.notice})`);
const g = (await (await fetch(BASE + '/api/admin/games', { headers: { 'x-admin-key': KEY } })).json());
const row = (g.games || g).find?.((x) => x.id === TC);
check(!row || row.cancelled, 'admin list knows it was cancelled');
a.ws.close();
// 3. second player during the wait starts it
TC = await game('cancel'); a = await player(TC);
await sleep(5000);
check(!!a.last.tourney.graceUntil, `rescue game ${TC}: waiting for one more`);
const b = await player(TC); await sleep(800);
check(a.last.tourney.status === 'running', 'a second player joined during the wait: it started at once');
await fetch(BASE + '/api/admin/close', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ id: TC, kind: 'tourney' }) });
a.ws.close(); b.ws.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall good'); process.exit(fails.length ? 1 : 0);
