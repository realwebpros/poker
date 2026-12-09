// Screenshot the app: home, new-table sheet, and a live table with two bots, phone + desktop.
//   MEM=1300M chromium-run node tools/shoot.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=384'] });
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.setItem('sd.name', JSON.stringify('Scott')));
await page.reload({ waitUntil: 'networkidle0' });
await page.screenshot({ path: OUT + '1-home.png' });
await page.click('#new');
await sleep(400);
await page.screenshot({ path: OUT + '2-new.png' });
await page.click('[data-mode="tourney"]');
await sleep(200);
await page.screenshot({ path: OUT + '2b-new-tourney.png' });
await page.click('[data-mode="cash"]');
await sleep(200);
await page.click('#create');
await page.waitForFunction(() => location.pathname.startsWith('/t/'));
const code = await page.evaluate(() => location.pathname.slice(3));
await sleep(800);
await page.screenshot({ path: OUT + '3-empty-table.png' });
// sit me in seat 0
await page.click('[data-sit="0"]');
await sleep(600);

// two bots: always call/check
const bots = ['Ana', 'Miles'].map((name, i) => new Promise((res) => {
  const pid = randomHex(8), token = randomHex(24);
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/t/${code}/ws?pid=${pid}&token=${token}`);
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'sit', seat: [3, 6][i], name })); res(ws); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'state' && m.legal && m.hand && m.hand.toAct === m.me.seat) setTimeout(() => ws.send(JSON.stringify({ t: 'act', type: m.legal.canCheck ? 'check' : 'call' })), 400);
    if (m.t === 'state' && m.pending) ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: randomHex(16) }));
  };
}));
await Promise.all(bots);
// wait for my turn
await page.waitForSelector('.actions .main', { timeout: 30000 });
await sleep(500);
await page.screenshot({ path: OUT + '4-my-turn.png' });
await page.click('[data-a="raise"]');
await sleep(300);
await page.screenshot({ path: OUT + '5-raise.png' });
await page.click('[data-a="call"]');
// play check/call through to showdown
for (let k = 0; k < 40; k++) {
  await sleep(700);
  const done = await page.evaluate(() => !!document.querySelector('.result'));
  if (done) break;
  const btn = await page.$('.btn.call');
  if (btn) await btn.click().catch(() => {});
}
await sleep(400);
await page.screenshot({ path: OUT + '6-showdown.png' });
await page.click('#fair');
await sleep(400);
await page.screenshot({ path: OUT + '7-fair.png' });
await page.keyboard.press('Escape');
await page.evaluate(() => document.querySelector('.sheet-wrap')?.remove());
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await sleep(1500);
await page.screenshot({ path: OUT + '8-desktop.png' });
await page.goto(`${BASE}/verify?t=${code}&h=1`, { waitUntil: 'load' });
await sleep(4000);
await page.screenshot({ path: OUT + '9-verify.png', fullPage: true });
console.log('code', code, 'errors', logs);
await browser.close();
process.exit(0);
