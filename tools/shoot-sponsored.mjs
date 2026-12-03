// Screenshots of members + sponsored tournaments on a LOCAL server (DEV=1): home, tourney page, entry form,
// rules, admin, and the felt with the sponsor logo.   MEM=1300M chromium-run node tools/shoot-sponsored.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const KEY = 'local-admin-key-for-dev-only-123';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/admin#key=' + KEY, { waitUntil: 'load' });
// make a sponsored tournament with a drawn logo, from the admin page's own device
const code = await page.evaluate(async (KEY) => {
  const c = document.createElement('canvas'); c.width = c.height = 200;
  const x = c.getContext('2d'); x.fillStyle = '#7a1f2b'; x.beginPath(); x.arc(100, 100, 96, 0, 7); x.fill();
  x.fillStyle = '#f4d58d'; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.fillText("JP", 100, 122);
  const sget = (k) => JSON.parse(localStorage.getItem('sd.' + k));
  const r = await fetch('/api/admin/sponsored', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({
    pid: sget('pid'), token: sget('token'), logo: c.toDataURL('image/png'),
    settings: { name: 'Thursday Freeroll', bb: 20, startStack: 3000, levelMinutes: 8, tableSize: 9 },
    sponsor: { name: "Joe's Pub", url: 'https://example.com', about: 'Burgers, 12 taps and poker night every Thursday.', prizes: ['$100 bar tab', '$50 bar tab', 'Joe\'s Pub hoodie'], value: 210, excluded: ['NY', 'FL', 'RI'], startAt: Date.now() + 2 * 86400000 } }) });
  return (await r.json()).code;
}, KEY);
await page.reload({ waitUntil: 'load' }); await sleep(1500);
await page.click('#newsp'); await sleep(300);
await page.screenshot({ path: OUT + 'sp1-admin.png', fullPage: true });
await page.goto(BASE + '/', { waitUntil: 'load' }); await sleep(1500);
await page.screenshot({ path: OUT + 'sp2-home.png' });
await page.goto(BASE + '/m/' + code, { waitUntil: 'load' }); await sleep(1500);
await page.screenshot({ path: OUT + 'sp3-tourney-guest.png', fullPage: true });
await page.click('#spsign'); await sleep(300);
await page.type('#sem', `success+shot${Date.now()}@simulator.amazonses.com`);
await page.click('#sf1 button'); await sleep(800);
await page.screenshot({ path: OUT + 'sp4-code.png' });
await page.click('#sf2 button'); await sleep(1500);
await page.screenshot({ path: OUT + 'sp5-entry.png', fullPage: true });
await page.goto(BASE + '/rules?m=' + code, { waitUntil: 'load' }); await sleep(800);
await page.screenshot({ path: OUT + 'sp6-rules.png', fullPage: true });
console.log('code', code, 'errors', logs);
await browser.close();
