// A sponsored tournament end to end on a LOCAL server (needs DEV=1 in .dev.vars so codes come back without email):
// admin makes it, 3 people become members by code, enter (with the checks), play it out, the winner claims.
// VOUCHER=1: the prizes are vouchers: the winner gets one, the staff mark it used once.
// CASH=1: cash prizes: the claim needs where to pay, the rules and the admin say so.
//   node test/sponsored.mjs [baseUrl] [adminKey]
import { randomHex } from '../public/js/shuffle.js';
import { makeMember, setProfile } from './lib-member.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const KEY = process.argv[3] || 'local-admin-key-for-dev-only-123';
const WS = BASE.replace('http', 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, body, h = {}) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };

const admin = { pid: randomHex(8), token: randomHex(24) };
const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
check((await post('/api/admin/sponsored', { ...admin, settings: {} }, { 'x-admin-key': 'wrong-wrong-wrong-wrong' })).status === 403, 'wrong admin key refused');
const mk = await post('/api/admin/sponsored', { ...admin, logo, settings: { name: 'Test Freeroll', bb: 20, startStack: 400, tableSize: 6, turnSeconds: 15, levelMinutes: 2, proofs: 'hand' },
  sponsor: { name: 'Joe\'s Pub', url: 'https://example.com', prizes: ['$50 gift card', 'T-shirt'], value: 75, excluded: ['NY'], startAt: Date.now() + 3600000, ...(process.env.VOUCHER ? { voucher: true, redeemAt: 'Joe\'s Pub, 12 Main St', voucherDays: 30 } : {}), ...(process.env.CASH ? { cash: true } : {}) } }, { 'x-admin-key': KEY });
const TC = mk.j.code;
check(!!TC, 'admin created sponsored tournament ' + TC);
const info = await (await fetch(`${BASE}/api/m/${TC}/info`)).json();
check(info.sponsor && info.sponsor.prizes[0] === '$50 gift card' && info.sponsor.hasLogo, 'info carries the sponsor + logo flag');
check((await fetch(`${BASE}/api/m/${TC}/logo`)).headers.get('content-type') === 'image/png', 'logo served');
const lobby = await (await fetch(BASE + '/api/lobby')).json();
check(lobby.tables.some((t) => t.id === TC && t.sponsor), 'listed in the lobby before anyone connects');

// members
const RUN = randomHex(3); // names are unique per member (12-10): a fresh set each run
const people = [0, 1, 2].map((i) => ({ pid: randomHex(8), token: randomHex(24), name: 'P' + i + RUN, email: `success+sd${i}${Date.now()}@simulator.amazonses.com` }));
{
  await post('/api/auth/start', { email: people[0].email });
  const bad = await post('/api/auth/verify', { email: people[0].email, code: '000000', pid: people[0].pid, token: people[0].token });
  check(bad.status === 400, 'wrong code refused');
}
for (const p of people) {
  const v = await makeMember(BASE, { ...p, profile: p === people[0] ? { state: 'NY' } : {} });
  check(v.pid === p.pid && v.profileStatus === 200, `${p.name} became a member with a profile`);
}
check((await setProfile(BASE, people[1].pid, people[1].token, { birthday: '2015-01-01' })).error === 'Abe’s Den is for people 18 and older', 'under-18 profile refused');
check(/ZIP/.test((await setProfile(BASE, people[1].pid, people[1].token, { zip: '12' })).error || ''), 'bad ZIP refused');
// a second device for P0 adopts P0's identity
const dev2 = { pid: randomHex(8), token: randomHex(24) };
const s2 = await post('/api/auth/start', { email: people[0].email });
const v2 = await post('/api/auth/verify', { email: people[0].email, code: s2.j.dev, ...dev2 });
check((await post('/api/me', { pid: v2.j.pid, token: v2.j.token })).j.member?.profile?.city === 'Salt Lake City', 'second device sees the profile');
check(v2.j.pid === people[0].pid && v2.j.token === people[0].token, 'second device signs in as the same member');
check((await post('/api/me', { pid: people[1].pid, token: 'x'.repeat(24) })).j.member === null, 'wrong token is not a member');

// a guest can't enter; members need the checks
const guest = { pid: randomHex(8), token: randomHex(24) };
const errs = {};
function tsock(p) {
  return new Promise((res) => {
    const ws = new WebSocket(`${WS}/api/m/${TC}/ws?pid=${p.pid}&token=${p.token}`);
    p.last = null; errs[p.pid] = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'error') errs[p.pid].push(m.text); if (m.t === 'state') p.last = m; };
    ws.onopen = () => res(ws);
  });
}
const gws = await tsock(guest);
gws.send(JSON.stringify({ t: 'register', name: 'Guest', state: 'UT', adult: true, rules: true }));
const socks = [];
for (const p of people) socks.push(await tsock(p));
socks[0].send(JSON.stringify({ t: 'register', name: people[0].name, rules: true }));
socks[1].send(JSON.stringify({ t: 'register', name: people[1].name, rules: false }));
await sleep(600);
check(/Sign in/.test(errs[guest.pid][0] || ''), 'guest refused: ' + errs[guest.pid][0]);
check(/not open to residents/.test(errs[people[0].pid][0] || ''), 'excluded state (from the profile) refused');
check(/rules/.test(errs[people[1].pid][0] || ''), 'must agree to the rules');
await setProfile(BASE, people[0].pid, people[0].token, { state: 'UT' }); // moved: the new state counts on the next connect
socks[0].close(); socks[0] = await tsock(people[0]);
socks.forEach((ws, i) => ws.send(JSON.stringify({ t: 'register', name: people[i].name, rules: true })));
await sleep(600);
check(people.every((p) => p.last && p.last.me.registered), 'all three entered');
const adm = await tsock(admin);
adm.send(JSON.stringify({ t: 'addbot', count: 2 }));
await sleep(300);
check(/No bots/.test(errs[admin.pid][0] || ''), 'no bots in sponsored');
adm.send(JSON.stringify({ t: 'start' }));
await sleep(1200);
check(people[0].last.tourney.status === 'running', 'host started it early');

// play: everyone shoves
const seen = new Set();
for (const p of people) {
  const code = p.last.me.table;
  const ws = new WebSocket(`${WS}/api/t/${code}/ws?pid=${p.pid}&token=${p.token}`);
  const seeds = {};
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello' }));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t !== 'state') return;
    if (m.table.settings.sponsor) seen.add(p.pid);
    if (m.pending && m.me.seat >= 0 && !seeds[m.pending.no]) { seeds[m.pending.no] = 1; ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: randomHex(16) })); }
    if (m.legal && m.hand && m.hand.toAct === m.me.seat && m.hand.street !== 'done') {
      const L = m.legal;
      setTimeout(() => ws.send(JSON.stringify(L.canRaise ? { t: 'act', type: 'raise', to: L.maxTo } : { t: 'act', type: L.canCheck ? 'check' : 'call' })), 20);
    }
  };
}
for (let k = 0; k < 240 && people[0].last.tourney.status !== 'finished'; k++) await sleep(500);
check(people[0].last.tourney.status === 'finished', 'tournament finished');
check(seen.size === 3, 'tables carry the sponsor (felt logo)');
const win = people.find((p) => p.last.me.place === 1);
const third = people.find((p) => p.last.me.place === 3);
check(win.last.me.claim === 'open' && third.last.me.claim === null, 'winner can claim, 3rd (no prize) cannot');
const wi = people.indexOf(win);
if (process.env.VOUCHER) {
  socks[wi].send(JSON.stringify({ t: 'claim' }));
  await sleep(600);
  const tok = win.last.me.voucher;
  check(win.last.me.claim === 'sent' && /^[a-f0-9]{24}$/.test(tok || ''), 'winner got a voucher with no form');
  const vu = `${BASE}/api/m/${TC}/voucher/${tok}`;
  let v = await (await fetch(vu)).json();
  check(v.prize === '$50 gift card' && !v.usedAt && v.redeemAt.startsWith("Joe's") && !JSON.stringify(v).includes('@'), 'voucher shows the prize, where, no email');
  check((await fetch(`${BASE}/api/m/${TC}/voucher/${'0'.repeat(24)}`)).status === 404, 'a made-up voucher link is refused');
  if (process.env.NOUSE) { console.log('VOUCHER', `/v/${TC}/${tok}`, 'WINNER', win.pid, win.token); process.exit(0); } // leave it live (for screenshots)
  const u1 = await fetch(vu + '/use', { method: 'POST' });
  v = await u1.json();
  check(u1.status === 200 && v.usedAt > 0, 'staff marked it used');
  check((await fetch(vu + '/use', { method: 'POST' })).status === 409, 'it cannot be used twice');
  const av = await (await fetch(`${BASE}/api/admin/tourney/${TC}`, { headers: { 'x-admin-key': KEY } })).json();
  check(av.vouchers[tok]?.usedAt > 0 && Object.values(av.claims)[0]?.voucher === tok, 'admin sees the voucher used');
} else {
if (process.env.NOCLAIM) { console.log('CLAIM', TC, 'WINNER', win.pid, win.token); process.exit(0); } // leave the claim open (for screenshots)
if (process.env.CASH) {
  socks[wi].send(JSON.stringify({ t: 'claim', legalName: 'Pat Winner', address: '1 Main St, Salt Lake City UT', phone: '' }));
  await sleep(500);
  check(win.last.me.claim === 'open' && /every box/.test(errs[win.pid].slice(-1)[0] || ''), 'cash claim without where to pay is refused');
  const info = await (await fetch(`${BASE}/api/m/${TC}/info`)).json();
  check(JSON.stringify(info).includes('"cash":true'), 'the rules page gets the cash setting');
}
socks[wi].send(JSON.stringify({ t: 'claim', legalName: 'Pat Winner', address: '1 Main St, Salt Lake City UT', phone: '', payTo: 'Venmo @pat-winner' }));
await sleep(600);
check(win.last.me.claim === 'sent', 'claim sent');
socks[wi].send(JSON.stringify({ t: 'claim', legalName: 'Again', address: 'x' }));
await sleep(400);
check(/already/.test(errs[win.pid].slice(-1)[0] || ''), 'second claim refused');
const av = await (await fetch(`${BASE}/api/admin/tourney/${TC}`, { headers: { 'x-admin-key': KEY } })).json();
check(Object.values(av.claims)[0]?.legalName === 'Pat Winner' && av.players.every((p) => p.email && p.state === 'UT'), 'admin sees the claim, emails and states');
if (process.env.CASH) check(Object.values(av.claims)[0]?.payTo === 'Venmo @pat-winner', 'admin sees where to pay');
else check(!Object.values(av.claims)[0]?.payTo, 'no pay-to on a non-cash prize');
}
const mem = await (await fetch(`${BASE}/api/admin/members`, { headers: { 'x-admin-key': KEY } })).json();
check(people.every((p) => mem.members.some((m) => m.email === p.email)) && !JSON.stringify(mem).includes(people[0].token), 'admin member list (no tokens in it)');
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall good');
process.exit(fails.length ? 1 : 0);
