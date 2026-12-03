// A TEST-RUN sponsored tournament on a LOCAL server (DEV=1): admin makes it, signs in, enters with the opt-in,
// adds 20 bots, starts; shots of the entry form and the sponsor card on the table; then the sponsor report.
//   MEM=1300M chromium-run node tools/shoot-sptest.mjs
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
const code = await page.evaluate(async (KEY) => {
  const c = document.createElement('canvas'); c.width = c.height = 200;
  const x = c.getContext('2d'); x.fillStyle = '#7a1f2b'; x.beginPath(); x.arc(100, 100, 96, 0, 7); x.fill();
  x.fillStyle = '#f4d58d'; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.fillText('JP', 100, 122);
  const sget = (k) => JSON.parse(localStorage.getItem('sd.' + k));
  const r = await fetch('/api/admin/sponsored', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({
    pid: sget('pid'), token: sget('token'), logo: c.toDataURL('image/png'),
    settings: { name: 'Test Freeroll', bb: 20, startStack: 1000, levelMinutes: 2, tableSize: 9, turnSeconds: 15 },
    sponsor: { name: "Joe's Pub", url: 'https://example.com', prizes: ['$100 bar tab'], value: 100, adText: 'Half-price wings until 9pm, every Thursday', offer: 'Show this screen at Joe\'s Pub for a free appetizer, until Dec 31', optIn: true, test: true } }) });
  return (await r.json()).code;
}, KEY);
await page.goto(BASE + '/', { waitUntil: 'load' }); await sleep(500);
await page.type('#sem', `success+sptest${Date.now()}@simulator.amazonses.com`); await page.click('#sf1 button'); await sleep(800); await page.click('#sf2 button'); await sleep(1200);
const lobby = await (await fetch(BASE + '/api/lobby')).json();
await page.goto(BASE + '/m/' + code, { waitUntil: 'load' }); await sleep(1500);
await page.type('#rname', 'Scott'); await page.select('#rstate', 'UT');
await page.click('#radult'); await page.click('#rrules'); await page.click('#roptin');
await page.screenshot({ path: OUT + 'st1-entry.png', fullPage: true });
await page.click('#spform button'); await sleep(800);
await page.click('[data-bots="20"]'); await sleep(800);
const n = await page.evaluate(() => document.querySelectorAll('.standings .list-item').length);
page.on('dialog', (d) => d.accept());
await page.click('[data-do="start"]'); await sleep(2500);
await page.screenshot({ path: OUT + 'st2-started.png' });
await page.waitForSelector('#stage [data-seat]', { timeout: 15000 }).catch(() => {});
await sleep(2500);
const card = !!(await page.$('.spcard'));
await page.screenshot({ path: OUT + 'st3-card.png' });
const rep = await (await fetch(`${BASE}/api/admin/tourney/${code}`, { headers: { 'x-admin-key': KEY } })).json();
console.log('listed publicly?', lobby.tables.some((t) => t.id === code), '| entries', n, '| on table url', page.url(), '| card', card);
console.log('report', JSON.stringify(rep.report), '| optIn', rep.players.filter((p) => p.optIn).map((p) => p.email));
console.log('errors', logs);
await browser.close();
