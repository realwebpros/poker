// Screenshot the big-tournament flow on a phone: setup sheet, sign-ups, my table, standings.
//   MEM=1300M chromium-run node tools/shoot-mtt.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const WS = BASE.replace('http', 'ws');
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=384'] });
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('sd.name', JSON.stringify('Scott')));
await page.reload({ waitUntil: 'load' });
await page.click('#new');
await sleep(300);
await page.click('[data-mode="mtt"]');
await sleep(300);
await page.screenshot({ path: OUT + 'm1-new.png' });
await page.click('#create');
await page.waitForFunction(() => location.pathname.startsWith('/m/'));
const code = await page.evaluate(() => location.pathname.slice(3));
await page.waitForSelector('#regform');
await page.screenshot({ path: OUT + 'm2-signup-empty.png' });
await page.click('#regform button');
await sleep(500);

// 12 bots sign up, follow their table, always check or call
const names = ['Ana', 'Miles', 'Oona', 'Bodhin', 'Jerry', 'Kim', 'Lee', 'Sam', 'Ravi', 'Tess', 'Uma', 'Vic'];
const bots = names.map((name) => {
  const b = { pid: randomHex(8), token: randomHex(24), name, table: null };
  const follow = (tcode) => {
    if (b.table === tcode) return;
    if (b.tws) { b.tws.onclose = null; b.tws.close(); }
    b.table = tcode;
    const ws = new WebSocket(`${WS}/api/t/${tcode}/ws?pid=${b.pid}&token=${b.token}`);
    b.tws = ws;
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t !== 'state' || ws !== b.tws) return;
      if (m.me.movedTo) return follow(m.me.movedTo);
      if (m.pending) ws.send(JSON.stringify({ t: 'seed', hand: m.pending.no, seed: randomHex(16) }));
      if (m.legal && m.hand && m.hand.toAct === m.me.seat && m.hand.street !== 'done') {
        const shove = Math.random() < 0.25 && m.legal.canRaise;
        setTimeout(() => ws.send(JSON.stringify(shove ? { t: 'act', type: 'raise', to: m.legal.maxTo } : { t: 'act', type: m.legal.canCheck ? 'check' : 'call' })), 300);
      }
    };
  };
  const ws = new WebSocket(`${WS}/api/m/${code}/ws?pid=${b.pid}&token=${b.token}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'register', name }));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state' && m.me.table) follow(m.me.table); };
  return b;
});
await sleep(2000);
await page.screenshot({ path: OUT + 'm3-signed-up.png', fullPage: true });
page.on('dialog', (d) => d.accept());
await page.click('[data-do="start"]');
await page.waitForFunction(() => location.pathname.startsWith('/t/'), { timeout: 15000 });
await page.waitForSelector('#stage .seat', { timeout: 15000 });
await sleep(2500);
await page.screenshot({ path: OUT + 'm4-my-table.png' });
// play along: check/call when it's me
for (let k = 0; k < 25; k++) {
  await sleep(800);
  await page.evaluate(() => { const b = document.querySelector('.actions [data-a="check"], .actions [data-a="call"]'); if (b) b.click(); });
}
await page.screenshot({ path: OUT + 'm5-table-later.png' });
await page.evaluate(() => document.querySelector('[data-tourney]')?.click());
await page.waitForFunction(() => location.pathname.startsWith('/m/'));
await sleep(1500);
await page.screenshot({ path: OUT + 'm6-standings.png', fullPage: true });
await page.setViewport({ width: 1280, height: 860 });
await sleep(500);
await page.screenshot({ path: OUT + 'm7-standings-desktop.png' });
console.log('code', code, 'errors', logs);
await browser.close();
process.exit(0);
