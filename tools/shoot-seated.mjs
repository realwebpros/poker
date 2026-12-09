// Screenshot the Seated view (practice table): phone mid-hand + desktop.
//   MEM=1300M chromium-run node tools/shoot-seated.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const VIEW = process.env.VIEW || 'across';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate((v) => { localStorage.setItem('sd.name', JSON.stringify('Scott')); localStorage.setItem('sd.view', JSON.stringify(v)); }, VIEW);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#practice'); await page.click('#practice');
await page.waitForSelector('#stage [data-seat]');
// add more bots for a fuller table
for (let k = 0; k < 3; k++) await page.evaluate(() => window.__sdSend && window.__sdSend({ t: 'addbot' }));
let shot = 0;
for (let k = 0; k < 120 && shot < 2; k++) {
  await sleep(500);
  const myTurn = await page.evaluate(() => !!document.querySelector('.actions .main'));
  const flop = await page.evaluate(() => document.querySelectorAll('.board .c:not(.slot)').length >= 3);
  if (myTurn && shot === 0) { await page.screenshot({ path: OUT + `x1-${VIEW}-phone.png` }); shot++; }
  else if (myTurn && flop && shot === 1) { await page.screenshot({ path: OUT + `x2-${VIEW}-flop.png` }); shot++; }
  if (myTurn) await page.evaluate(() => document.querySelector('.actions [data-a="check"], .actions [data-a="call"]')?.click());
}
await page.setViewport({ width: 1366, height: 820 });
await sleep(1500);
await page.screenshot({ path: OUT + `x3-${VIEW}-desktop.png` });
console.log('errors', logs);
await browser.close();
