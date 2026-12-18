// /admin "Start now": an admin starts a sponsored game before its set time. LOCAL server (DEV=1): node test/admin-start.mjs
import { randomHex } from '../public/js/shuffle.js';
const BASE = 'http://127.0.0.1:8799', WS = BASE.replace('http', 'ws'), KEY = 'local-admin-key-for-dev-only-123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = []; const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const post = async (p, body, h = { 'x-admin-key': KEY }) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const admin = { pid: randomHex(8), token: randomHex(24) };
const mk = (await post('/api/admin/sponsored', { ...admin, settings: { name: 'Early ' + randomHex(3), bb: 20, startStack: 400, tableSize: 6, turnSeconds: 15, levelMinutes: 2, proofs: 'hand' },
  sponsor: { name: 'Test Pub', prizes: ['$5'], value: 5, test: true, startAt: Date.now() + 86400000 } })).j;
const TC = mk.code; check(!!TC, 'made ' + TC + ', set to start tomorrow');
check((await post('/api/admin/start', { id: TC }, {})).status === 403, 'not an admin: refused');
const empty = await post('/api/admin/start', { id: TC });
check(empty.status === 409 && /two/.test(empty.j.error), 'nobody signed up: refused (' + empty.j.error + ')');
const host = await new Promise((res) => { const ws = new WebSocket(`${WS}/api/m/${TC}/ws?pid=${admin.pid}&token=${admin.token}`); ws.onopen = () => res(ws); });
host.send(JSON.stringify({ t: 'addbot', count: 3 })); await sleep(600);
const go = await post('/api/admin/start', { id: TC });
check(go.status === 200 && go.j.status === 'running', 'started early: ' + JSON.stringify(go.j));
const info = await (await fetch(`${BASE}/api/admin/tourney/${TC}`, { headers: { 'x-admin-key': KEY } })).json();
check(info.status === 'running', 'it is playing');
check((await post('/api/admin/start', { id: TC })).status === 409, 'a second Start now: refused');
await post('/api/admin/close', { id: TC, kind: 'tourney' });
host.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall good'); process.exit(fails.length ? 1 : 0);
