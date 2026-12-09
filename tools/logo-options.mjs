// Logo options that are a picture of the app itself (Scott, 12-09: "the logo might want to be a picture of our app").
// Writes brand/app-logo-<x>.svg and a compare page at public/logo-options/ (noindex), each beside the current seal at
// the sizes people really see: the site header, an iPhone home screen, a browser tab, and big.
//   node tools/logo-options.mjs
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
const ROOT = new URL('../', import.meta.url).pathname;

const INK = '#16130f', RED = '#a32638', FELT = '#1d6b4a', FELT2 = '#23825a', GOLD = '#e2ad3b', IVORY = '#fbf7ee', CARD = '#fffaf0', SUITRED = '#c8202f';

// A playing card, centred on (x, y), w wide, turned by rot degrees.
function card(x, y, w, rot, rank, suit) {
  const h = w * 1.4, red = suit === '♥' || suit === '♦';
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${w * 0.14}" fill="${CARD}" stroke="rgba(0,0,0,.18)" stroke-width="${w * 0.03}"/>
    <text x="${-w / 2 + w * 0.12}" y="${-h / 2 + w * 0.48}" font-family="Inter Tight, Inter, Arial, sans-serif" font-weight="900" font-size="${w * 0.46}" fill="${red ? SUITRED : INK}">${rank}</text>
    <text x="0" y="${h * 0.3}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${w * 0.72}" fill="${red ? SUITRED : INK}">${suit}&#xFE0E;</text></g>`;
}
// A person, head and shoulders, in a round frame (no particular person: the faces at the table).
function face(cx, cy, r, ring = GOLD, bg = '#f4d58d', skin = '#e9b48a', shirt = RED) {
  const id = `c${Math.round(cx * 7 + cy * 13 + r)}`;
  return `<g><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${bg}"/>
    <g clip-path="url(#${id})"><ellipse cx="${cx}" cy="${cy + r * 0.95}" rx="${r * 0.78}" ry="${r * 0.62}" fill="${shirt}"/>
    <circle cx="${cx}" cy="${cy - r * 0.12}" r="${r * 0.4}" fill="${skin}"/>
    <path d="M${cx - r * 0.42} ${cy - r * 0.2} a${r * 0.42} ${r * 0.4} 0 0 1 ${r * 0.84} 0 q${-r * 0.42} ${-r * 0.16} ${-r * 0.84} 0z" fill="#3b2a1e"/></g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ring}" stroke-width="${r * 0.16}"/></g>`;
}
// C, the logo Scott picked 12-09. rx = corner (0 for icons the phone rounds itself); scale < 1 shrinks the picture
// into the middle (Android "maskable" icons crop to a circle, so the art must sit inside the centre 80%).
function handLogo({ rx = 22, scale = 1, size = 512 } = {}) {
  const art = `${card(38, 60, 34, -12, 'A', '♠')}${card(60, 58, 34, 10, 'A', '♥')}${face(74, 24, 15)}`;
  const t = (1 - scale) * 50;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
    <defs><radialGradient id="abg" cx=".7" cy=".2" r="1"><stop offset="0" stop-color="${FELT2}"/><stop offset="1" stop-color="#134d35"/></radialGradient></defs>
    <rect width="100" height="100" rx="${rx}" fill="url(#abg)"/><g transform="translate(${t} ${t}) scale(${scale})">${art}</g></svg>`;
}
const svg = (inner, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${bg}"/>${inner}</svg>`;

const OPTIONS = {
  // A: the phone in your hand, the table on it, whoever's turn it is up top.
  a: { name: 'The phone', why: 'Exactly what people do: a phone with the table on it and a friend’s face up top.', svg: svg(`
    <rect x="25" y="6" width="50" height="88" rx="11" fill="${INK}"/>
    <rect x="29" y="11" width="42" height="78" rx="7.5" fill="${FELT}"/>
    <ellipse cx="50" cy="60" rx="16" ry="23" fill="${FELT2}" stroke="${GOLD}" stroke-width="1.6"/>
    ${face(50, 27, 9)}
    ${card(44, 62, 13, -12, 'A', '♠')}${card(56, 62, 13, 12, 'A', '♥')}`, RED) },
  // B: the table from above: seats around the rail, one glowing gold (their turn), cards in the middle.
  b: { name: 'The table', why: 'The table from above, like the game screen: friends around the rail, the one whose turn it is lit up.', svg: svg(`
    <rect x="14" y="10" width="72" height="80" rx="36" fill="#6b3a1f"/>
    <rect x="18" y="14" width="64" height="72" rx="32" fill="${FELT}"/>
    <rect x="18" y="14" width="64" height="72" rx="32" fill="none" stroke="${GOLD}" stroke-width="1.2" stroke-dasharray="2 3" opacity=".7"/>
    ${card(43, 50, 15, -10, 'A', '♠')}${card(57, 50, 15, 10, 'K', '♥')}
    ${face(50, 13, 9)}${face(15, 36, 6.5, IVORY, '#cfe3d8', '#c98d66', '#2f5d9b')}${face(85, 36, 6.5, IVORY, '#cfe3d8', '#f0c9a4', '#4a7a3a')}
    ${face(15, 66, 6.5, IVORY, '#cfe3d8', '#8d5a3b', '#7a4a9a')}${face(85, 66, 6.5, IVORY, '#cfe3d8', '#e9b48a', '#c2742f')}${face(50, 88, 7, IVORY, '#cfe3d8', '#f0c9a4', INK)}`, IVORY) },
  // C: your hand and a friend's face: the two things you look at most.
  c: { name: 'Your hand', why: 'Two aces and a friend’s face on the felt: the two things you look at most, big enough to read on a home screen.', svg: handLogo() },
  // D: the phone again, sideways, with the whole table: how people play in landscape.
  d: { name: 'Game night', why: 'A phone held sideways with the whole table and faces round it, on Abe red. Reads as “poker on your phone” at any size.', svg: svg(`
    <rect x="6" y="22" width="88" height="56" rx="10" fill="${INK}"/>
    <rect x="11" y="26" width="78" height="48" rx="6.5" fill="${FELT}"/>
    <ellipse cx="50" cy="50" rx="30" ry="17" fill="${FELT2}" stroke="${GOLD}" stroke-width="1.4"/>
    ${card(44, 50, 10, -8, 'A', '♠')}${card(56, 50, 10, 8, 'A', '♥')}
    ${face(50, 31, 6.5)}${face(22, 50, 5, IVORY, '#cfe3d8', '#c98d66', '#2f5d9b')}${face(78, 50, 5, IVORY, '#cfe3d8', '#f0c9a4', '#4a7a3a')}${face(50, 69, 5, IVORY, '#cfe3d8', '#8d5a3b', '#7a4a9a')}`, RED) },
};

mkdirSync(ROOT + 'public/logo-options', { recursive: true });
for (const [k, o] of Object.entries(OPTIONS)) {
  writeFileSync(ROOT + `brand/app-logo-${k}.svg`, o.svg);
  writeFileSync(ROOT + `public/logo-options/${k}.svg`, o.svg);
}
const seal = readFileSync(ROOT + 'public/logo-seal.svg', 'utf8');
const ALL = [['now', { name: 'Today: the seal', why: 'The red penny seal, for comparison.', svg: seal }], ...Object.entries(OPTIONS)];
const img = (k, size) => `<img src="${k === 'now' ? '/logo-seal.svg' : `/logo-options/${k}.svg`}" width="${size}" height="${size}" alt="">`;
// Other apps on the home screen, as plain coloured tiles (no real brands).
const others = ['#34c759', '#0a84ff', '#ff9f0a', '#5e5ce6', '#ff375f', '#30b0c7', '#8e8e93'];

const page = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Logo options · Abe’s Den</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Inter+Tight:wght@800;900&display=swap">
<style>
body { margin: 0; background: #fbf7ee; color: ${INK}; font: 16px/1.5 Inter, sans-serif; }
.wrap { max-width: 1180px; margin: 0 auto; padding: 32px 20px 60px; }
h1 { font: 900 44px/1 'Inter Tight', Inter, sans-serif; letter-spacing: -.04em; margin: 0 0 8px; }
.sub { color: #5b554c; margin: 0 0 28px; }
.opt { display: grid; grid-template-columns: 200px 1fr; gap: 28px; align-items: center; background: #fff; border: 1px solid #e6dcc6; border-radius: 22px; padding: 22px; margin-bottom: 16px; }
.opt.now { background: #f3ecdc; }
.big img { width: 200px; height: 200px; display: block; filter: drop-shadow(0 10px 24px rgba(0,0,0,.18)); }
.opt h2 { font: 900 30px/1 'Inter Tight', Inter, sans-serif; letter-spacing: -.03em; margin: 0 0 6px; }
.opt h2 small { font: 700 14px Inter; color: #a32638; letter-spacing: 0; margin-left: 8px; }
.opt p { margin: 0 0 16px; color: #5b554c; max-width: 640px; }
.uses { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-end; }
.use { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #8a8174; font-weight: 600; }
.hdr { color: ${INK}; display: flex; align-items: center; gap: 10px; background: rgba(251,247,238,.95); border: 1px solid #e6dcc6; border-radius: 12px; padding: 10px 16px; font: 900 22px 'Inter Tight', sans-serif; letter-spacing: -.03em; }
.hdr img { border-radius: 9px; }
.phone { display: grid; grid-template-columns: repeat(4, 60px); gap: 18px 16px; padding: 18px 16px; border-radius: 22px; background: linear-gradient(160deg, #3a6ea5, #6a4c93); }
.phone div { display: flex; flex-direction: column; align-items: center; gap: 4px; color: #fff; font-size: 11px; }
.phone i, .phone img { width: 60px; height: 60px; border-radius: 14px; display: block; }
.tab { display: flex; align-items: center; gap: 8px; background: #fff; border: 1px solid #ddd; border-radius: 10px 10px 0 0; padding: 8px 14px; font-size: 13px; color: #333; width: 200px; }
.tab img { border-radius: 3px; }
.felt { display: flex; align-items: center; gap: 12px; background: #1d6b4a; border-radius: 14px; padding: 12px 16px; color: #fff; font: 900 20px 'Inter Tight', sans-serif; letter-spacing: -.03em; }
.felt img { border-radius: 8px; }
@media (max-width: 700px) { .opt { grid-template-columns: 1fr; } }
</style></head><body><div class="wrap">
<h1>Logo options: a picture of the app</h1>
<p class="sub">Each one at the sizes people really see it: the website header, an iPhone home screen among other apps, a browser tab, and on the green game screen. The seal you have today is first, for comparison.</p>
${ALL.map(([k, o]) => `<div class="opt ${k === 'now' ? 'now' : ''}"><div class="big">${img(k, 200)}</div><div>
  <h2>${k === 'now' ? o.name : `${k.toUpperCase()}. ${o.name}`}</h2><p>${o.why}</p>
  <div class="uses">
    <div class="use"><span class="hdr">${img(k, 40)}Abe’s Den</span>Website header</div>
    <div class="use"><div class="phone">${others.slice(0, 3).map((c) => `<div><i style="background:${c}"></i>App</div>`).join('')}<div>${img(k, 60)}Abe’s Den</div>${others.slice(3).map((c) => `<div><i style="background:${c}"></i>App</div>`).join('')}</div>iPhone home screen</div>
    <div class="use"><span class="tab">${img(k, 16)}Abe’s Den · Poker…</span><span class="tab">${img(k, 32)}Abe’s Den (big tab)</span>Browser tab, 16 and 32 px</div>
    <div class="use"><span class="felt">${img(k, 36)}Abe’s Den</span>Game screen</div>
  </div></div></div>`).join('')}
</div></body></html>`;
writeFileSync(ROOT + 'public/logo-options/index.html', page);
console.log('logo options: a, b, c, d -> public/logo-options/');

// The live logo files, all from C: the site and app (rounded), the iPhone icon (square: iOS rounds it), Android maskable.
writeFileSync(ROOT + 'public/logo.svg', handLogo());
writeFileSync(ROOT + 'public/icons/icon.svg', handLogo());
writeFileSync(ROOT + 'brand/icon-square.svg', handLogo({ rx: 0 }));
writeFileSync(ROOT + 'brand/icon-maskable.svg', handLogo({ rx: 0, scale: 0.78 }));
console.log('live logo: public/logo.svg, public/icons/icon.svg, brand/icon-square.svg, brand/icon-maskable.svg (run brand/render.mjs for the PNGs)');

