// Computer-sized practice table: is the bar clear of the table, and do chips travel?
// LOCAL server (DEV=1).   MEM=1300M chromium-run node tools/shoot-chips.mjs [view] [width] [height] [tag]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { uiSignIn } from '../test/lib-member.mjs';
const BASE = 'http://127.0.0.1:8799';
const [VIEW = 'table', W = '1366', H = '768', TAG = 'now'] = process.argv.slice(2);
const NAME = 'Pat' + String(Date.now()).slice(-5);
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: +W, height: +H });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate((v, n) => { localStorage.setItem('sd.view', JSON.stringify(v)); localStorage.setItem('sd.name', JSON.stringify(n)); }, VIEW, NAME);
await page.reload({ waitUntil: 'load' }); await sleep(400);
await uiSignIn(page, `success+chips${Date.now()}@simulator.amazonses.com`, sleep);
await page.evaluate((n) => localStorage.setItem('sd.name', JSON.stringify(n)), NAME);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#practice'); await sleep(800);
await page.evaluate(() => document.querySelector('#practice').click());
await page.waitForSelector('#stage [data-seat]', { timeout: 10000 });
const shot = (n) => page.screenshot({ path: `${OUT}c-${TAG}-${VIEW}-${W}-${n}.png` });
// Whatever sits on top of a visible button's middle must be that button.
const covered = () => page.evaluate(() => [...document.querySelectorAll('#actions button, #actions label, #actions a, .topbar button')].filter((b) => b.offsetParent).flatMap((b) => {
  const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return t && (b === t || b.contains(t)) ? [] : [`${b.textContent.trim() || b.ariaLabel} under ${t?.className || t?.tagName || 'offscreen'}`];
}));
// The lowest thing at my seat must end above the bar.
const gap = () => page.evaluate(() => { const bar = document.querySelector('#actions').getBoundingClientRect().top; return Math.round(bar - Math.max(0, ...[...document.querySelectorAll('.seat.me, .seat.me *')].map((e) => e.getBoundingClientRect().bottom))); });
const got = {}; const issues = new Set(); let minGap = 999;
for (let k = 0; k < 700 && !(got.turn && got.idle && got.toPot >= 2 && got.win >= 1 && got.bet >= 2); k++) {
  await sleep(90);
  for (const c of await covered()) issues.add(c);
  minGap = Math.min(minGap, await gap());
  const s = await page.evaluate(() => ({ main: !!document.querySelector('.actions .main'), away: !!document.querySelector('[data-do="away"]'), fly: [...new Set([...document.querySelectorAll('[data-fly]')].map((e) => e.dataset.fly))] }));
  for (const f of s.fly) if ((got[f] || 0) < 3) { got[f] = (got[f] || 0) + 1; await shot(`${f}${got[f]}`); }
  if (s.away && !got.idle) { got.idle = 1; await shot('idle'); }
  if (s.main && !got.turn) { got.turn = 1; await shot('turn'); await page.click('.actions [data-a="raise"]:not([disabled])').catch(() => {}); await sleep(250); await shot('raise'); for (const c of await covered()) issues.add(c); await page.click('[data-rclose]').catch(() => {}); }
  if (s.main) await page.evaluate((fold) => document.querySelector(fold ? '.actions [data-a="fold"]' : '.actions [data-a="call"], .actions [data-a="check"]')?.click(), !got.idle && k % 3 === 0);
}
console.log({ got, issues: [...issues], minGap, logs });
await browser.close();
