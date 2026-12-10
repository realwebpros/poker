// A tournament set to "start when 3 sit down" starts by itself on the 3rd seat, not before.
//   node test/autostart.mjs [baseUrl]   (local DEV server)
import { randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = Array.from({ length: 3 }, (_, i) => ({ pid: randomHex(8), token: randomHex(24), name: 'P' + (i + 1) + randomHex(3) }));
const settings = { mode: 'tourney', name: 'Auto ' + randomHex(3), bb: 20, startStack: 1500, maxSeats: 6, turnSeconds: 15, startWhen: 3 };
const { code } = await (await fetch(`${BASE}/api/tables`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ids[0].pid, token: ids[0].token, settings }) })).json();
const last = [];
const socks = [];
const status = () => last[0]?.table?.status;
async function sit(i) {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/t/${code}/ws?pid=${ids[i].pid}&token=${ids[i].token}`);
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state') last[i] = m; };
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello' })); ws.send(JSON.stringify({ t: 'sit', seat: i, name: ids[i].name }));
  socks.push(ws); await sleep(600);
}
let fails = 0;
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails++; };
await sit(0); await sit(1);
check(status() === 'waiting', `2 of 3 seated: still waiting (${status()})`);
await sit(2); await sleep(800);
check(status() === 'running', `3rd sits: running (${status()})`);
socks.forEach((w) => w.close());
process.exit(fails ? 1 : 0);
