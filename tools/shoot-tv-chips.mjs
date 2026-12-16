// Chips on the TV (1920x1080): a bots-only test tournament, one shot while bets fly, one while the pot is gathered,
// one while the winner is paid.   LOCAL server.   MEM=1500M chromium-run node tools/shoot-tv-chips.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { randomHex } from '../public/js/shuffle.js';
const BASE = 'http://127.0.0.1:8799', OUT = new URL('./shots/', import.meta.url).pathname, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const host = { pid: randomHex(8), token: randomHex(24) };
const { code } = await (await fetch(BASE + '/api/admin/sponsored', { method: 'POST', headers: { 'x-admin-key': 'local-admin-key-for-dev-only-123', 'content-type': 'application/json' }, body: JSON.stringify({ ...host,
  settings: { name: 'Chips ' + randomHex(2), bb: 20, startStack: 2000, levelMinutes: 5, tableSize: 6, turnSeconds: 15 }, sponsor: { name: "Joe's Pub", prizes: ['$50 tab'], adText: 'Half-price wings until 9pm', test: true } }) })).json();
const ws = new WebSocket(`ws://127.0.0.1:8799/api/m/${code}/ws?pid=${host.pid}&token=${host.token}`); await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'addbot', count: 6 })); await sleep(600); ws.send(JSON.stringify({ t: 'start' }));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.setViewport({ width: 1920, height: 1080 }); await page.goto(`${BASE}/tv/${code}`, { waitUntil: 'load' });
const got = {}, seen = {};
for (let k = 0; k < 900 && !(process.env.ONLY ? got[process.env.ONLY] : got.bet && got.toPot && got.win); k++) {
  await sleep(100);
  const f = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-fly]')].map((e) => e.dataset.fly))]);
  for (const x of f.filter((y) => !process.env.ONLY || y === process.env.ONLY)) { seen[x] = (seen[x] || 0) + 1; if (!got[x] && (x === 'bet' ? k > 60 : true)) { got[x] = 1; await page.evaluate((x) => document.querySelectorAll('.flychip').forEach((e) => e.getAnimations().forEach((a) => { if (e.dataset.fly !== x) return a.cancel(); a.pause(); a.currentTime = a.effect.getTiming().delay + a.effect.getTiming().duration * 0.45; })), x);
    await page.screenshot({ path: `${OUT}tc-${x}.png` }); await page.evaluate(() => document.querySelectorAll('.flychip').forEach((e) => e.getAnimations().forEach((a) => a.finish()))); } }
}
await sleep(2500);
console.log({ got, left: await page.evaluate(() => document.querySelectorAll('.flychip').length), errs });
ws.close(); await browser.close();
