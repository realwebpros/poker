// Screenshot the Story view: practice table on a phone, a few hands in, plus desktop.
//   MEM=1300M chromium-run node tools/shoot-story.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate(() => { localStorage.setItem('sd.name', JSON.stringify('Scott')); });
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#practice'); await page.click('#practice');
await page.waitForSelector('#stage .viewchip');
await page.screenshot({ path: OUT + 's0-table-chip.png' });
await page.click('[data-view="story"]');
await sleep(500);
let shot = 0, sawResult = false;
for (let k = 0; k < 120 && shot < 3; k++) {
  await sleep(500);
  const myTurn = await page.evaluate(() => !!document.querySelector('.actions .main'));
  if (myTurn && shot === 0) { await page.screenshot({ path: OUT + 's1-story-myturn.png' }); shot++; }
  const result = await page.evaluate(() => !!document.querySelector('.hand.cur .won'));
  if (result && !sawResult && shot >= 1) { sawResult = true; await sleep(400); await page.screenshot({ path: OUT + 's2-story-result.png' }); shot++; }
  if (myTurn) await page.evaluate(() => document.querySelector('.actions [data-a="check"], .actions [data-a="call"]')?.click());
}
await sleep(3000);
await page.screenshot({ path: OUT + 's3-story-later.png' });
await page.setViewport({ width: 1280, height: 860 });
await sleep(800);
await page.screenshot({ path: OUT + 's4-story-desktop.png' });
console.log('errors', logs);
await browser.close();
