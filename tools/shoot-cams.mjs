// Two separate browsers at one table with fake cameras. Checks the spotlight rules on the live site:
// a face shows only on that player's turn, hold-to-talk shows it (with sound), and "always" mode.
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
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/play', { waitUntil: 'load' });
  await page.evaluate((n, v) => { localStorage.setItem('sd.name', JSON.stringify(n)); if (v) localStorage.setItem('sd.view', JSON.stringify(v)); }, name, process.env.VIEW || '');
  await page.reload({ waitUntil: 'load' });
  return page;
}
const remoteTiles = (p) => p.evaluate(() => [...document.querySelectorAll('.camtile:not(.me)')].map((t) => ({ w: t.querySelector('video').videoWidth, spot: t.classList.contains('spot'), talk: t.classList.contains('talk') })));
const myTurn = (p) => p.evaluate(() => !!document.querySelector('.actions .main'));
const act = (p) => p.evaluate(() => document.querySelector('.actions [data-a="check"], .actions [data-a="call"]')?.click());
const a = await player('Scott');
await a.waitForSelector('#practice');
await a.click('#practice');
await a.waitForSelector('#stage [data-seat]');
const code = await a.evaluate(() => location.pathname.slice(3));
const b = await player('Ana');
await b.goto(`${BASE}/t/${code}`, { waitUntil: 'load' });
await b.waitForSelector('[data-sit]');
await b.click('[data-sit]');
await sleep(1500);
for (const p of [a, b]) { await p.click('#cam'); await sleep(300); await p.click('#c-cam'); await sleep(400); await p.click('[data-close]'); }
await sleep(3000);
const results = {};
// 1) When it's A's turn, B sees A's face (big, video flowing). When it's not, B sees nothing of A.
for (let k = 0; k < 60 && !(results.turnShown && results.offHidden); k++) {
  await sleep(500);
  if (await myTurn(a)) {
    await sleep(1800);
    const t = await remoteTiles(b);
    if (t.length && t[0].w > 0 && t[0].spot) { results.turnShown = true; await b.screenshot({ path: OUT + `c4-spot-b-sees-a${process.env.VIEW ? '-' + process.env.VIEW : ''}.png` }); }
    await act(a);
  } else if (!(await myTurn(b))) {
    const t = await remoteTiles(b);
    const aSeat = 0;
    if (!t.length) results.offHidden = true;
    void aSeat;
  }
  if (await myTurn(b)) await act(b);
}
// 2) Hold to talk: A holds T, B sees A's face with the talking ring and hears a live audio track.
await sleep(800);
await a.keyboard.down('t');
await sleep(2500);
const talk = await remoteTiles(b);
results.talkShown = talk.some((t) => t.talk && t.w > 0);
results.talkAudio = await b.evaluate(() => [...document.querySelectorAll('.camlayer audio')].some((x) => x.srcObject && x.srcObject.getAudioTracks()[0]?.readyState === 'live'));
await b.screenshot({ path: OUT + 'c5-talk-b-sees-a.png' });
if (!results.talkAudio) console.log('audio debug', await b.evaluate(async () => {
  const C = (await import('/js/cams.js')).CAMS;
  const stats = C.pullPc ? [...(await C.pullPc.getStats()).values()].filter((s) => s.type === 'inbound-rtp').map((s) => `${s.kind}:${s.bytesReceived}`) : [];
  return { audios: document.querySelectorAll('.camlayer audio').length, streams: [...C.streams.entries()].map(([k, v]) => [k.slice(0, 6), v.getTracks().map((t) => t.kind + ':' + t.readyState)]), mids: [...C.midTo.values()].map((x) => x.slice(0, 6)), stats, layers: document.querySelectorAll('.camlayer').length };
}));
await a.keyboard.up('t');
await sleep(1500);
// 3) "Always show me": A turns off "only on my turn"; B sees A's face even off-turn.
await a.click('#cam'); await sleep(300); await a.click('#c-turn'); await sleep(300); await a.click('[data-close]');
await sleep(2500);
const always = await remoteTiles(b);
results.alwaysShown = always.some((t) => t.w > 0);
console.log(results, '| errors', logs.slice(0, 5));
await browser.close();
process.exit(Object.values(results).every(Boolean) && Object.keys(results).length === 5 ? 0 : 1);
