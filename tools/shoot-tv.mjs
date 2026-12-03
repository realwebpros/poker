// The TV screen at 1920x1080 on a LOCAL server (DEV=1): a bot-only TEST sponsored tournament, shot while signing
// up, while playing, and at the finish.   MEM=1500M chromium-run node tools/shoot-tv.mjs [bots]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { randomHex } from '../public/js/shuffle.js';
const BASE = 'http://127.0.0.1:8799', KEY = 'local-admin-key-for-dev-only-123';
const BOTS = Number(process.argv[2] || 12);
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const host = { pid: randomHex(8), token: randomHex(24) };
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 1920, height: 1080 });
await page.goto(BASE + '/terms', { waitUntil: 'load' });
const logo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#7a1f2b'; x.beginPath(); x.arc(100, 100, 96, 0, 7); x.fill(); x.fillStyle = '#f4d58d'; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.fillText('JP', 100, 122); return c.toDataURL('image/png'); });
const r = await fetch(BASE + '/api/admin/sponsored', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ ...host, logo,
  settings: { name: 'Thursday Freeroll', bb: 20, startStack: +(process.env.STACK || 600), levelMinutes: +(process.env.LEVEL || 2), tableSize: 6, turnSeconds: 15 },
  sponsor: { name: "Joe's Pub", prizes: ['$100 bar tab', '$50 bar tab', "Joe's Pub hoodie"], adText: 'Half-price wings until 9pm', offer: 'Show your phone at the bar for a free appetizer', test: true, startAt: Date.now() + 25 * 60000 } }) });
const { code } = await r.json();
const ws = new WebSocket(`ws://127.0.0.1:8799/api/m/${code}/ws?pid=${host.pid}&token=${host.token}`);
await new Promise((res) => (ws.onopen = res));
ws.send(JSON.stringify({ t: 'addbot', count: BOTS }));
await sleep(800);
await page.goto(`${BASE}/tv/${code}`, { waitUntil: 'load' }); await sleep(2500);
await page.screenshot({ path: OUT + 'tv1-signup.png' });
ws.send(JSON.stringify({ t: 'start' }));
await sleep(9000);
await page.screenshot({ path: OUT + 'tv2-playing.png' });
await sleep(14000);
await page.screenshot({ path: OUT + 'tv3-playing.png' });
let done = false;
for (let k = 0; k < 150 && !done; k++) { await sleep(2000); done = !!(await page.$('.tvdone')); }
await sleep(1000);
await page.screenshot({ path: OUT + 'tv4-done.png' });
console.log('code', code, 'finished', done, 'errors', logs);
ws.close();
await browser.close();
