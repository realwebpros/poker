// Screenshot the /tv picker.  MEM=1300M chromium-run node tools/shoot-tv-home.mjs [query]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const base = process.env.BASE || 'http://127.0.0.1:8799';
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => console.log('console', m.text())); page.on('response', (r) => { if (/tv|lobby|app.js/.test(r.url())) console.log(r.status(), r.url()); });
await page.setViewport({ width: 1920, height: 1080 });
await page.goto(`${base}/tv${process.argv[2] || ''}`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: 'tools/shots/tv0-home.png' });
console.log('url', page.url(), 'errors', errors);
await browser.close();
