// Two separate browsers at one table, both cameras on (fake camera), check each sees the other's video.
//   MEM=1500M chromium-run node tools/shoot-cams.mjs [baseUrl]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'https://wpn.us';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const logs = [];
async function player(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`${name} PAGEERROR ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`${name} ${m.text()}`); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate((n) => localStorage.setItem('sd.name', JSON.stringify(n)), name);
  await page.reload({ waitUntil: 'load' });
  return page;
}
const a = await player('Scott');
await a.waitForSelector('#practice');
await a.click('#practice');
await a.waitForSelector('#stage .seat');
const code = await a.evaluate(() => location.pathname.slice(3));
const b = await player('Ana');
await b.goto(`${BASE}/t/${code}`, { waitUntil: 'load' });
await b.waitForSelector('[data-sit]');
await b.click('[data-sit]');
await sleep(1500);
for (const p of [a, b]) { await p.click('#cam'); await sleep(300); await p.click('#c-cam'); await sleep(500); await p.click('[data-close]'); }
const t0 = Date.now();
let ok = false;
while (Date.now() - t0 < 30000) {
  await sleep(1000);
  const sa = await a.evaluate(() => [...document.querySelectorAll('.camtile')].map((t) => `${t.dataset.key === 'me' ? 'me' : 'remote'}:${t.querySelector('video').videoWidth}`));
  const sb = await b.evaluate(() => [...document.querySelectorAll('.camtile')].map((t) => `${t.dataset.key === 'me' ? 'me' : 'remote'}:${t.querySelector('video').videoWidth}`));
  const good = (s) => s.some((x) => x.startsWith('me:') && !x.endsWith(':0')) && s.some((x) => x.startsWith('remote:') && !x.endsWith(':0'));
  if (good(sa) && good(sb)) { ok = true; console.log('A sees', sa, '| B sees', sb, 'after', Date.now() - t0, 'ms'); break; }
  if (Date.now() - t0 > 29000) console.log('A', sa, 'B', sb);
}
await sleep(1500);
await a.screenshot({ path: OUT + 'c2-cams-a.png' });
await b.screenshot({ path: OUT + 'c3-cams-b.png' });
// audio flowing too?
const audio = await a.evaluate(async () => {
  const v = [...document.querySelectorAll('video[data-remote]')][0];
  return v && v.srcObject ? v.srcObject.getTracks().map((t) => `${t.kind}:${t.readyState}`) : [];
});
console.log('both see video:', ok, '| remote tracks at A:', audio, '| errors', logs.slice(0, 6));
await browser.close();
process.exit(ok ? 0 : 1);
