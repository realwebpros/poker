// The sign-in gate on a LOCAL server (DEV=1): open an invite link signed out, sign in, land on the table.
//   MEM=1300M chromium-run node tools/shoot-gate.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { randomHex } from '../public/js/shuffle.js';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { code } = await (await fetch(BASE + '/api/tables', { method: 'POST', body: JSON.stringify({ pid: randomHex(8), token: randomHex(24), settings: { name: 'Friday game' } }) })).json();
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/t/${code}`, { waitUntil: 'load' }); await sleep(800);
await page.screenshot({ path: OUT + 'g1-gate.png' });
await page.type('#sem', `success+gate${Date.now()}@simulator.amazonses.com`);
await page.click('#sf1 button'); await sleep(800);
await page.click('#sf2 button'); await sleep(2000);
await page.screenshot({ path: OUT + 'g2-after.png' });
console.log('url', page.url(), 'stage', !!(await page.$('#stage')), 'errors', logs);
await browser.close();
