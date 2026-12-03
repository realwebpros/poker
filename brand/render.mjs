// Renders the brand PNGs (icons + share card) from the SVGs.  MEM=1300M chromium-run node brand/render.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
import fs from 'node:fs';
const dir = new URL('.', import.meta.url).pathname, pub = dir + '../public/';
const font = '<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@700;800;900&family=Inter:wght@500&display=swap" rel="stylesheet">';
const b = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();
const shot = async (html, w, h, out, transparent) => {
  await p.setViewport({ width: w, height: h });
  await p.setContent(`<html><head>${font}<style>body{margin:0}svg{display:block}</style></head><body>${html}</body></html>`, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out, omitBackground: !!transparent, clip: { x: 0, y: 0, width: w, height: h } });
};
const svg = (f, sz) => fs.readFileSync(f, 'utf8').replace(/width="\d+" height="\d+"/, `width="${sz}" height="${sz}"`);
await shot(svg(pub + 'icons/icon.svg', 192), 192, 192, pub + 'icons/icon-192.png', true);
await shot(svg(pub + 'icons/icon.svg', 512), 512, 512, pub + 'icons/icon-512.png', true);
await shot(svg(dir + 'icon-square.svg', 180), 180, 180, pub + 'icons/apple-touch-icon.png');
await shot(svg(dir + 'icon-maskable.svg', 512), 512, 512, pub + 'icons/icon-maskable-512.png');
await shot(`<div style="width:1200px;height:630px;background:#fbf7ee;display:flex;align-items:center;gap:64px;padding:0 90px;box-sizing:border-box;font-family:'Inter Tight',sans-serif">
  ${svg(pub + 'logo-seal.svg', 430)}
  <div><div style="font-weight:900;font-size:92px;letter-spacing:-.03em;color:#1b1f1c;line-height:1">Abe&#8217;s Den</div>
  <div style="font-family:Inter,sans-serif;font-weight:500;font-size:34px;color:#5e1720;margin-top:22px;line-height:1.3">Card nights with friends.<br>Play chips only, honest deals.</div></div></div>`, 1200, 630, pub + 'og.png');
await b.close();
console.log('rendered');
