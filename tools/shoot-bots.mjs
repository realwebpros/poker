// Screenshot: practice against bots, then a big tournament filled with bots. Phone size.
//   MEM=1300M chromium-run node tools/shoot-bots.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=384'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
page.on('dialog', (d) => d.accept());
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('sd.name', JSON.stringify('Scott')));
await page.reload({ waitUntil: 'load' });
await page.screenshot({ path: OUT + 'b1-home.png' });
await page.click('#practice');
await page.waitForSelector('.actions .main', { timeout: 30000 });
await sleep(400);
await page.screenshot({ path: OUT + 'b2-practice-my-turn.png' });
let hands = 0;
for (let k = 0; k < 60; k++) {
  await sleep(700);
  await page.evaluate(() => { const b = document.querySelector('.actions [data-a="check"], .actions [data-a="call"]'); if (b) b.click(); });
  if (await page.evaluate(() => !!document.querySelector('.result'))) { hands++; if (hands === 1) await page.screenshot({ path: OUT + 'b3-practice-result.png' }); }
}
const handNo = await page.evaluate(() => document.title);
console.log('practice ok, title', handNo);
// big tournament with bots
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.click('#new');
await sleep(300);
await page.click('[data-mode="mtt"]');
await sleep(200);
await page.evaluate(() => document.querySelector('[data-key="tableSize"] [data-v="6"]').click());
await sleep(200);
await page.click('#create');
await page.waitForSelector('#regform');
await page.click('#regform button');
await sleep(500);
await page.click('[data-bots="5"]');
await sleep(400);
await page.click('[data-bots="5"]');
await sleep(800);
await page.screenshot({ path: OUT + 'b4-mtt-bots.png' });
await page.click('[data-do="start"]');
await page.waitForFunction(() => location.pathname.startsWith('/t/'), { timeout: 15000 });
await page.waitForSelector('#stage .seat');
for (let k = 0; k < 15; k++) {
  await sleep(800);
  await page.evaluate(() => { const b = document.querySelector('.actions [data-a="check"], .actions [data-a="call"]'); if (b) b.click(); });
}
await page.screenshot({ path: OUT + 'b5-mtt-table.png' });
console.log('errors', logs);
await browser.close();
process.exit(0);
