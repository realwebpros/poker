// Play a few practice hands, then open the hand history: the list, one hand, phone and computer.
// LOCAL server (DEV=1).   MEM=1300M chromium-run node tools/shoot-history.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { uiSignIn } from '../test/lib-member.mjs';
const BASE = 'http://127.0.0.1:8799', NAME = 'Hist' + String(Date.now()).slice(-5), OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' }); await sleep(400);
await uiSignIn(page, `success+hist${Date.now()}@simulator.amazonses.com`, sleep);
await page.evaluate((n) => localStorage.setItem('sd.name', JSON.stringify(n)), NAME);
await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#practice'); await sleep(800);
await page.evaluate(() => document.querySelector('#practice').click());
let hands = 0, was = false;
for (let k = 0; k < 280 && hands < 2; k++) {
  await sleep(300);
  await page.evaluate(() => document.querySelector('.actions [data-a="check"], .actions [data-a="call"]')?.click());
  const now = !!(await page.$('.whathap')); if (now && !was) hands++; was = now;
}
await page.screenshot({ path: OUT + 'h1-table.png' });
await page.evaluate(() => document.querySelector('.whathap').click()); await sleep(1200);
await page.screenshot({ path: OUT + 'h2-hand.png' });
const text = await page.evaluate(() => document.querySelector('.sheet-body').innerText);
await page.evaluate(() => document.querySelector('[data-back]').click()); await sleep(300);
await page.screenshot({ path: OUT + 'h3-list.png' });
const side = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await page.setViewport({ width: 1366, height: 900, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.evaluate(() => document.querySelector('.hh-row').click()); await sleep(800);
await page.screenshot({ path: OUT + 'h4-desktop.png' });
// Nobody else's unshown cards: card faces on the page = mine (2) + the ones shown at the end.
const leak = await page.evaluate(() => [...document.querySelectorAll('.hh-p')].filter((p) => p.querySelector('.hh-n b').textContent !== 'You' && /Folded|did not/i.test(p.innerText) && p.querySelector('.hh-cards .c:not(.back)')).length);
console.log('folded cards showing:', leak); console.log(text, '\n---\nhands', hands, 'sideways', side, 'errors', errs);
await browser.close();
