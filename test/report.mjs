// A bar's night report. 1) The math on made-up nights (plain Node). 2) With a URL: the live endpoints on a LOCAL
// server after test/sponsored.mjs has played a night at joes-pub: private link, wrong key refused, sales saved.
//   node test/report.mjs                      (math only)
//   node test/sponsored.mjs && node test/report.mjs http://127.0.0.1:8799
import { venueReport } from '../public/js/venuereport.js';
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const night = (code, day, keys, extra = {}) => ({ code, name: 'Tuesday', status: 'finished', startedAt: Date.UTC(2026, 11, day, 2), endedAt: Date.UTC(2026, 11, day, 4),
  players: keys.map((k, i) => ({ k, minutes: 30 + i * 10 })), optIns: 1, messageViews: 12, top: [], ...extra });
const R = venueReport([
  night('BBBBBB', 9, ['a', 'b', 'c', 'd']),
  night('AAAAAA', 2, ['a', 'b', 'x']),
  night('CCCCCC', 16, ['a', 'b', 'e']),
  night('TTTTTT', 17, ['q', 'r'], { test: true }),
  { ...night('WWWWWW', 23, []), startedAt: null, status: 'waiting' },
], { baseline: 1000, nights: { BBBBBB: 1600, CCCCCC: 900 } });
check(R.nights.length === 3, 'test runs and nights not started are left out');
check(R.nights[0].code === 'CCCCCC', 'newest night first');
const [c, b, a] = R.nights;
check(a.newPlayers === 3 && a.returning === 0, 'first night: everyone is new');
check(b.newPlayers === 2 && b.returning === 2, 'second night: a and b came back, c and d new');
check(c.newPlayers === 1 && c.returning === 2, 'third night: e new');
check(b.lift === 600 && c.lift === -100 && a.lift === null, 'sales against the typical night');
check(R.totals.uniquePlayers === 6 && R.totals.regulars === 2, '6 different people, 2 regulars (a, b)');
check(R.totals.avgLift === 250 && R.totals.salesNights === 2, 'average lift over the nights with sales');
check(b.avgMinutes === 45, 'average minutes stayed');
check(venueReport([night('TTTTTT', 17, ['q'], { test: true })], undefined, { test: true }).nights.length === 1, 'test runs shown when asked');

const BASE = process.argv[2];
if (BASE) {
  const KEY = 'local-admin-key-for-dev-only-123';
  const slug = 'joes-pub';
  const vk = await (await fetch(BASE + '/api/admin/venue-key', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ slug }) })).json();
  check(typeof vk.key === 'string' && vk.key.length >= 20, 'admin made a private link');
  const get = (k) => fetch(`${BASE}/api/venue/${slug}/report`, { headers: k ? { 'x-venue-key': k } : {} });
  check((await get('')).status === 403, 'no key: refused');
  check((await get('x'.repeat(36))).status === 403, 'wrong key: refused');
  let d = await (await get(vk.key)).json();
  check(d.nights && d.nights.length >= 1 && d.nights[0].players === 3, `report has the night with 3 players (${d.nights?.[0]?.players})`);
  check(!JSON.stringify(d).includes('@'), 'no emails in the report');
  const post = (body) => fetch(`${BASE}/api/venue/${slug}/sales`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-venue-key': vk.key }, body: JSON.stringify(body) });
  await post({ baseline: 1200 }); await post({ code: d.nights[0].code, sales: 1750 });
  d = await (await get(vk.key)).json();
  check(d.baseline === 1200 && d.nights[0].lift === 550, 'sales saved, lift +550');
  const old = vk.key;
  const vk2 = await (await fetch(BASE + '/api/admin/venue-key', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': KEY }, body: JSON.stringify({ slug }) })).json();
  check((await get(old)).status === 403 && (await get(vk2.key)).status === 200, 'a new link turns off the old one');
}
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
