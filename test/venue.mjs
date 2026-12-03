// A venue's fixed TV address on a LOCAL server: /api/venue/<slug> follows its tournaments.
//   node test/venue.mjs [baseUrl] [adminKey]
import { randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const KEY = process.argv[3] || 'local-admin-key-for-dev-only-123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const admin = { pid: randomHex(8), token: randomHex(24) };
const slug = 'test-bar-' + randomHex(3);
const make = async (name, startIn, sponsor = {}) => {
  const r = await fetch(BASE + '/api/admin/sponsored', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ ...admin, settings: { name, bb: 20, startStack: 200, tableSize: 6, turnSeconds: 15, levelMinutes: 2 },
      sponsor: { name: 'Test Bar', prizes: ['A hat'], value: 10, test: true, venue: slug, startAt: Date.now() + startIn, ...sponsor } }) });
  return r.json();
};
const venue = async (s = slug) => { const r = await fetch(`${BASE}/api/venue/${s}`); return { status: r.status, ...(await r.json()) }; };

check((await venue('no-such-bar-' + randomHex(3))).status === 404, 'unknown venue is a 404');
const later = await make('Next week', 7 * 86400000);
check(later.venue === slug, 'created with the venue ' + later.venue);
check((await venue()).code === later.code, 'one game signing up: the TV shows it');
const sooner = await make('Tonight', 3600000);
let v = await venue();
check(v.code === sooner.code && v.name === 'Test Bar', 'two signing up: the sooner one');
check((await (await fetch(`${BASE}/api/m/${sooner.code}/info`)).json()).sponsor.venue === slug, 'venue kept in the sponsor settings');
const auto = await make("Joe's Pub Night", 3600000, { name: "Joe's Pub", venue: '' });
check(auto.venue === 'joes-pub', 'no venue given: made from the sponsor name (' + auto.venue + ')');

// start the sooner one with bots: it becomes the one on the TV, and stays after it ends
const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/m/${sooner.code}/ws?pid=${admin.pid}&token=${admin.token}`);
await new Promise((res) => (ws.onopen = res));
ws.send(JSON.stringify({ t: 'addbot', count: 2 }));
await sleep(600);
ws.send(JSON.stringify({ t: 'start' }));
await sleep(1500);
v = await venue();
check(v.code === sooner.code && v.status === 'running', 'running: the TV shows it (' + v.status + ')');
// the admin closes it: the TV moves on to next week's
await fetch(BASE + '/api/admin/close', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ id: sooner.code, kind: 'tourney' }) });
v = await venue();
check(v.code === later.code, 'closed by the admin: the TV moves to the next one');
ws.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all good');
process.exit(fails.length ? 1 : 0);
