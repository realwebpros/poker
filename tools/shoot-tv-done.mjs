// Screenshot the TV screen of an already-finished tournament.  MEM=1300M chromium-run node tools/shoot-tv-done.mjs CODE
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const code = process.argv[2], base = process.env.BASE || 'http://127.0.0.1:8799';
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: 1920, height: 1080 });
await page.goto(`${base}/tv/${code}`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 3000));
await page.screenshot({ path: 'tools/shots/tv5-done.png' });
console.log('done screen', !!(await page.$('.tvdone')), 'errors', errors);
await browser.close();
