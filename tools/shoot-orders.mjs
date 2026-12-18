// Screenshot the /admin Sponsor orders card (local server; run test/sponsor-self.mjs first to have orders).
//   MEM=1300M chromium-run node tools/shoot-orders.mjs [base]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import { makeMember } from '../test/lib-member.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, n);
const run = rnd(6);
const m = await makeMember(BASE, { email: `boss${run}@example.com`, pid: rnd(10), token: rnd(24), name: 'Boss' + run });
await fetch(BASE + '/api/admin/admin-flag', { method: 'POST', headers: { 'x-admin-key': 'local-admin-key-for-dev-only-123', 'content-type': 'application/json' }, body: JSON.stringify({ email: `boss${run}@example.com`, on: true }) });
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=384'] });
for (const [w, h, tag] of [[1100, 900, 'wide'], [390, 844, 'phone']]) {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.goto(BASE + '/admin');
  await page.evaluate((pid, token) => { localStorage.setItem('sd.pid', JSON.stringify(pid)); localStorage.setItem('sd.token', JSON.stringify(token)); }, m.pid, m.token);
  await page.goto(BASE + '/admin', { waitUntil: 'networkidle0' }); await sleep(800);
  await page.click('#orders details'); await sleep(300);
  const el = await page.$('#orders'); await el.screenshot({ path: `${OUT}orders-${tag}.png` });
  await page.click('[data-soshow=unpaid]'); await sleep(300);
  const d = await page.$('#orders details'); if (d) { await d.click(); await page.click('#orders [data-socheck]'); await sleep(1500); }
  await el.screenshot({ path: `${OUT}orders-unpaid-${tag}.png` });
  await page.close();
}
await browser.close(); console.log('saved');
