// Sit out pressed in the middle of a hand waits for the hand to end, then sits you out; "I'm back" returns you.
// LOCAL server (DEV=1).   MEM=1300M chromium-run node tools/try-sitout.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { uiSignIn } from '../test/lib-member.mjs';
const BASE = 'http://127.0.0.1:8799', NAME = 'Sit' + String(Date.now()).slice(-5);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.setViewport({ width: 1366, height: 700 });
await page.goto(BASE + '/play', { waitUntil: 'load' }); await sleep(400);
await uiSignIn(page, `success+sit${Date.now()}@simulator.amazonses.com`, sleep);
await page.evaluate((n) => { localStorage.setItem('sd.name', JSON.stringify(n)); localStorage.setItem('sd.view', '"table"'); }, NAME);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#practice'); await sleep(800);
await page.evaluate(() => document.querySelector('#practice').click());
await page.waitForSelector('.actions .main', { timeout: 60000 });
const look = () => page.evaluate(() => ({ btn: document.querySelector('#sitout').textContent.trim(), me: document.querySelector('.seat.me .plate')?.innerText.replace(/\n/g, ' | '), myTurn: !!document.querySelector('.actions .main') }));
await page.click('#sitout'); await sleep(400);
const mid = await look(); console.log('pressed on my turn', mid);
let end = mid;
for (let k = 0; k < 200 && end.btn !== "I'm back"; k++) { await page.evaluate(() => document.querySelector('.actions [data-a="check"], .actions [data-a="call"]')?.click()); await sleep(300); end = await look(); }
console.log('after the hand', end);
await page.click('#sitout'); await sleep(600);
const back = await look(); console.log('back', back);
const ok = mid.btn === 'Sitting out next hand' && mid.myTurn && end.btn === "I'm back" && back.btn === 'Sit out' && !errs.length;
console.log(ok ? 'all good' : 'FAILED', errs);
await browser.close(); process.exit(ok ? 0 : 1);
