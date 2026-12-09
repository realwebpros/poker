// Renders the marketing pages' share picture (public/og-site.png, 1200x630) from /share/ on a LOCAL server.
//   tools/dev.sh start; MEM=1300M chromium-run node tools/share-site.mjs   then bump ?v= in tools/site.mjs
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630 });
await page.goto('http://127.0.0.1:8799/share/', { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
const ok = await page.evaluate(() => document.fonts.check('900 40px "Inter Tight"'));
if (!ok) { console.log('Inter Tight did not load: not saving'); process.exit(1); }
await page.screenshot({ path: new URL('../public/og-site.png', import.meta.url).pathname });
console.log('saved public/og-site.png'); await browser.close();
