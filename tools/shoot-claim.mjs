// The winner's claim card on a LOCAL server. First: CASH=1 NOCLAIM=1 node test/sponsored.mjs (prints CODE PID TOKEN).
//   MEM=1300M chromium-run node tools/shoot-claim.mjs CODE PID TOKEN [out-name]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const [code, pid, token, name = 'claim'] = process.argv.slice(2);
const BASE = 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage(); const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/play', { waitUntil: 'load' });
await page.evaluate(async (pid, token) => {
  localStorage.setItem('sd.pid', JSON.stringify(pid)); localStorage.setItem('sd.token', JSON.stringify(token));
  const r = await fetch('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid, token }) });
  localStorage.setItem('sd.member', JSON.stringify((await r.json()).member));
}, pid, token);
await page.goto(BASE + '/m/' + code, { waitUntil: 'load' }); await sleep(2500);
await page.screenshot({ path: OUT + name + '-1.png', fullPage: true });
const btn = await page.$('#cedit'); if (btn) { await page.evaluate(() => document.querySelector('#cedit').click()); await sleep(300); await page.screenshot({ path: OUT + name + '-2-change.png', fullPage: true }); }
console.log('claimto', !!btn, 'errors', logs);
await browser.close();
