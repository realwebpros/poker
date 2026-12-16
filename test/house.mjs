// Always-open public tournaments + rankings on a LOCAL server (DEV=1): the four are listed, two members sit at
// Heads-up, it starts by itself when full, a fresh Heads-up opens at once, they shove to the end, the winner
// gets the points.   node test/house.mjs [baseUrl]
import { randomHex, verifyHand } from '../public/js/shuffle.js';
import { makeMember } from './lib-member.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const lobby = async () => (await (await fetch(BASE + '/api/lobby')).json()).tables;

let L = await lobby();
const hu = L.find((t) => t.house === 'hu' && t.status === 'waiting');
check(['hu', 'four', 'six', 'nine'].every((k) => L.some((t) => t.house === k && t.status === 'waiting')), 'all four tournaments are open');
const people = [];
for (const n of ['Ace', 'Duke']) {
  const id = { pid: randomHex(8), token: randomHex(24) };
  const m = await makeMember(BASE, { email: `success+house${n}${Date.now()}@simulator.amazonses.com`, ...id, name: n });
  people.push({ pid: m.pid || id.pid, token: m.token || id.token, name: n + Math.floor(Math.random() * 1000) });
}
const states = [], seeds = {};
const socks = await Promise.all(people.map((id, i) => new Promise((res) => {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/t/${hu.id}/ws?pid=${id.pid}&token=${id.token}`);
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello' })); ws.send(JSON.stringify({ t: 'sit', seat: i, name: id.name })); res(ws); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t !== 'state') return;
    states[i] = m;
    if (m.pending && m.me.seat >= 0 && !seeds[`${i}:${m.pending.no}`]) { seeds[`${i}:${m.pending.no}`] = randomHex(16); ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: seeds[`${i}:${m.pending.no}`] })); }
    if (m.legal && m.hand && m.hand.toAct === m.me.seat) {
      const a = m.legal.canRaise ? { t: 'act', type: 'raise', to: m.legal.maxTo } : { t: 'act', type: m.legal.canCheck ? 'check' : 'call' };
      setTimeout(() => ws.send(JSON.stringify(a)), 30);
    }
  };
})));
await sleep(1500);
{
  const { settings } = await (await fetch(`${BASE}/api/t/${hu.id}/hands`)).json();
  check(settings.proofs === 'end', 'shuffle proofs wait for the end of the game');
}
check(states[0]?.table.status === 'running', 'it started by itself when the second player sat down');
L = await lobby();
const next = L.find((t) => t.house === 'hu' && t.status === 'waiting');
check(next && next.id !== hu.id, `a fresh Heads-up opened (${next?.id})`);
const t0 = Date.now();
while (states[0]?.table.status !== 'finished' && Date.now() - t0 > -1 && Date.now() - t0 < 120000) await sleep(500);
check(states[0]?.table.status === 'finished', 'played to the end');
await sleep(1500);
{
  const { hands } = await (await fetch(`${BASE}/api/t/${hu.id}/hands`)).json();
  let good = 0; for (const h of hands) if ((await verifyHand(await (await fetch(`${BASE}/api/t/${hu.id}/hands/${h.no}`)).json())).ok) good++;
  check(hands.length && good === hands.length, `every proof opened at the end and checks out (${good} of ${hands.length})`);
}
await sleep(1000);
const places = states[0].tourney.places;
const winner = places.find((p) => p.place === 1);
const wi = people.findIndex((p) => p.pid === winner.pid);
const R = await (await fetch(BASE + '/api/rankings', { headers: { 'x-pid': people[wi].pid } })).json();
check(R.me && R.me.wins === 1 && R.me.pts === 1 && R.me.name === people[wi].name, `winner ${people[wi].name} ranked with 1 win, 1 point`);
const R2 = await (await fetch(BASE + '/api/rankings?period=all', { headers: { 'x-pid': people[1 - wi].pid } })).json();
check(R2.me && R2.me.wins === 0 && R2.me.pts === 0 && R2.me.played === 1, 'runner-up: played 1, 0 points');
check(!JSON.stringify(R).includes('@'), 'no emails in the rankings');
socks.forEach((w) => w.close());
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
