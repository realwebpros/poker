// Real Stripe TEST purchase through the live sponsor page (card 4242): form -> checkout.stripe.com -> thanks page.
//   MEM=1300M chromium-run node tools/try-sponsor-checkout.mjs [base]
import puppeteer from '/home/koobos/realay-app/build/uiharness/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { findChrome } from '/home/koobos/ebike-compare/tools/lib/chrome.mjs';
const BASE = process.argv[2] || 'https://abesden.com';
const OUT = new URL('./shots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--js-flags=--max-old-space-size=384'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 1000 });
page.on('console', (m) => console.log('console:', m.text()));
try {
  await page.goto(BASE + '/sponsors/start/', { waitUntil: 'networkidle0' });
  const t = new Date(Date.now() + 2 * 86400000); t.setHours(19, 0, 0, 0);
  const local = new Date(t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  await page.type('[name=business]', 'Claude Test Pub');
  await page.type('[name=email]', 'success@simulator.amazonses.com');
  await page.type('[name=p1]', '$25 bar tab');
  await page.type('[name=redeemAt]', 'Claude Test Pub, 1 Main St');
  await page.$eval('[name=start]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, local);
  for (const n of ['value', 'game']) { if (await page.$(`[name=${n}]`)) await page.$eval(`[name=${n}]`, (e, v) => { if (!e.value) e.value = v; }, n === 'value' ? '25' : ''); }
  await page.click('[name=agree]');
  await page.screenshot({ path: OUT + 'sp-try-form.png', fullPage: true });
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.click('#sbtn')]);
  console.log('at', page.url());
  await sleep(6000);
  for (const fr of page.frames()) { const ids = await fr.$$eval('input,button', (els) => els.map((e) => e.id || e.name || e.getAttribute('aria-label') || e.className.slice(0, 30))).catch(() => []); if (ids.length) console.log('FRAME', fr.url().slice(0, 80), ids.join(' | ')); }
  const acc = await page.$('[data-testid="card-accordion-item-button"], button[aria-label*="Card" i]'); if (acc) { await acc.click(); await sleep(1500); }
  await page.waitForSelector('#cardNumber', { timeout: 30000 });
  await sleep(1500);
  await page.type('#cardNumber', '4242424242424242'); await page.type('#cardExpiry', '1230'); await page.type('#cardCvc', '123');
  if (await page.$('#billingName')) await page.type('#billingName', 'Claude Test');
  if (await page.$('#billingPostalCode')) await page.type('#billingPostalCode', '84101');
  await page.screenshot({ path: OUT + 'sp-try-stripe.png', fullPage: true });
  await Promise.all([page.waitForNavigation({ timeout: 60000 }), page.click('.SubmitButton')]);
  console.log('back at', page.url());
  await page.waitForFunction(() => /TV address|report|night/i.test(document.body.innerText) && !/Checking your payment/i.test(document.body.innerText), { timeout: 40000 }).catch(() => {});
  console.log('THANKS:', (await page.evaluate(() => document.querySelector('main')?.innerText || document.body.innerText)).slice(0, 1200));
  await page.screenshot({ path: OUT + 'sp-try-thanks.png', fullPage: true });
} catch (e) { console.log('ERR', e.message, page.url()); await page.screenshot({ path: OUT + 'sp-try-err.png', fullPage: true }); }
await browser.close();
