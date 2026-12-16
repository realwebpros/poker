// Hand history on a LOCAL server: at a table whose proofs open at the end, a sealed hand gives each player their own
// two cards and nobody else's; a stranger, or a wrong token, gets none; each person's net adds up to zero.
//   node test/history.mjs
import { randomHex } from '../public/js/shuffle.js';
const BASE = 'http://127.0.0.1:8799', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = []; const check = (ok, w) => { console.log(ok ? 'ok  ' : 'FAIL', w); if (!ok) fails.push(w); };
const ids = [0, 1, 2].map((i) => ({ pid: randomHex(8), token: randomHex(24), name: 'H' + i + randomHex(2), holes: {} }));
const { code } = await (await fetch(BASE + '/api/tables', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ids[0].pid, token: ids[0].token, settings: { mode: 'cash', name: 'Hist ' + randomHex(2), bb: 20, startStack: 2000, maxSeats: 6, turnSeconds: 15, proofs: 'end' } }) })).json();
const socks = ids.map((id, i) => { const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/t/${code}/ws?pid=${id.pid}&token=${id.token}`);
  ws.onopen = () => { ws.send('{"t":"hello"}'); ws.send(JSON.stringify({ t: 'sit', seat: i, name: id.name })); };
  ws.onmessage = (e) => { if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t !== 'state') return; id.S = m;
    const hole = m.hand?.players[i]?.hole; if (hole) id.holes[m.hand.no] = hole;
    if (m.legal && m.hand.toAct === i && m.hand.street !== 'done') setTimeout(() => ws.send(JSON.stringify({ t: 'act', type: 'fold' })), 250); }; return ws; });
for (let k = 0; k < 120 && !(ids[0].S?.proofs.latest >= 2); k++) await sleep(500);
const get = async (h = {}) => (await fetch(`${BASE}/api/t/${code}/hands/1`, { headers: h })).json();
const H = (p, t) => ({ 'x-pid': p, 'x-token': t });
const open = await get();
check(open.sealed && Object.keys(open.holes).length === 0 && !open.deck && !open.serverSeed, 'sealed: a stranger sees no cards, deck or secret');
for (const id of ids) { const r = await get(H(id.pid, id.token)); check(Object.keys(r.holes).length === 1 && Object.values(r.holes)[0].join() === id.holes[1].join() && !r.deck, `${id.name} sees only their own two cards`); }
check(Object.keys((await get(H(ids[0].pid, ids[1].token))).holes).length === 0, "someone else's id with the wrong token sees nothing");
const { hands } = await (await fetch(`${BASE}/api/t/${code}/hands`)).json();
check(hands.every((h) => Object.keys(h.net).length === 3 && Object.values(h.net).reduce((a, b) => a + b, 0) === 0), 'what each person won or lost adds up to zero');
socks.forEach((w) => w.close()); console.log(fails.length ? 'FAILED' : 'all good'); process.exit(fails.length ? 1 : 0);
