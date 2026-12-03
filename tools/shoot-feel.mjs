// The table must not move when the bet panel opens; chips slide to a pot's winner.
// LOCAL server (DEV=1).   MEM=1300M chromium-run node tools/shoot-feel.mjs [view]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = 'http://127.0.0.1:8799';
const VIEW = process.argv[2] || 'across';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate((v) => { localStorage.setItem('sd.view', JSON.stringify(v)); localStorage.setItem('sd.name', JSON.stringify('Scott')); }, VIEW);
await page.reload({ waitUntil: 'load' }); await sleep(400);
await page.type('#sem', `success+feel${Date.now()}@simulator.amazonses.com`); await page.click('#sf1 button'); await sleep(800); await page.click('#sf2 button'); await sleep(1200);
if (await page.$('#sf1')) { console.log('profile step?'); }
await page.waitForSelector('#practice'); await sleep(800); await page.evaluate(() => document.querySelector('#practice').click());
await page.waitForSelector('#stage [data-seat]', { timeout: 8000 }).catch(async () => { await page.screenshot({ path: OUT + 'f0-fail.png' }); console.log('url', page.url(), logs); process.exit(1); });
const feltBox = () => page.evaluate(() => { const r = document.querySelector('#stage .felt').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; });
let did = false, won = 0;
for (let k = 0; k < 200 && (!did || won < 1); k++) {
  await sleep(250);
  const raise = await page.$('.actions [data-a="raise"]:not([disabled])');
  if (raise && !did) {
    const before = await feltBox();
    await raise.click(); await sleep(400);
    const after = await feltBox();
    await page.screenshot({ path: OUT + `f1-raise-${VIEW}.png` });
    console.log('felt top/height before', before, 'after', after, before[0] === after[0] ? 'STEADY' : 'MOVED');
    await page.click('[data-to]'); await sleep(200);
    await page.click('.actions [data-a="raise"]');
    did = true; continue;
  }
  if (await page.$('.potchip')) { await sleep(330); await page.screenshot({ path: OUT + `f2-win-${VIEW}-${won}.png` }); won++; await sleep(1500); }
  if (did && await page.$('.actions [data-a="call"]')) await page.click('.actions [data-a="call"]').catch(() => {});
}
console.log('win shots', won, 'errors', logs);
await browser.close();
