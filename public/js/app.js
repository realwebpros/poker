// Abe’s Den app: home screen, table screen, fairness checks. No build step, plain modules.
import { RANKS, SUITS, SUIT_SYMBOL } from './cards.js';
import { randomHex, verifyHand } from './shuffle.js';
import { CAMS } from './cams.js';
import { best } from './evaluator.js';

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString();

// ---------- icons (Lucide style line icons) ----------
const ICONS = {
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  menu: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  tv: '<rect width="20" height="15" x="2" y="3" rx="2"/><path d="m17 21-5-3-5 3"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  mic: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
};
const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// ---------- who am I (kept on this device) ----------
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('sd.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('sd.' + k, JSON.stringify(v)); } catch {} },
};
const ME = (() => {
  let pid = store.get('pid');
  let token = store.get('token');
  if (!pid || !token) { pid = randomHex(10); token = randomHex(24); store.set('pid', pid); store.set('token', token); }
  return { pid, token };
})();
// Members: sign in with an emailed code. The device then carries the member's identity (pid + token).
const member = () => store.get('member', null);
async function refreshMember() {
  try {
    const { member: m } = await api('/api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ME.pid, token: ME.token }) });
    store.set('member', m);
    if (m?.name && m.name !== store.get('name', '')) store.set('name', m.name); // the server's name is the one that counts
    return m;
  } catch { return member(); }
}
// "Continue with Google": Google's own button (Google Identity Services), shown only when the server has a client id.
// Email codes stay as the way that always works (an installed iPhone app may not open Google's window).
let GCFG;
async function googleButton(el, onToken) {
  if (!el) return;
  try {
    GCFG = GCFG || await api('/api/auth/config');
    if (!GCFG.google) return;
    if (!window.google?.accounts?.id) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    google.accounts.id.initialize({ client_id: GCFG.google, callback: (r) => onToken(r.credential), ux_mode: 'popup', auto_select: false });
    google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: Math.min(360, el.clientWidth || 320) });
    el.insertAdjacentHTML('afterend', '<div class="orline"><span>or use your email</span></div>');
  } catch { /* no Google today: email codes still work */ }
}
function signInSheet(after, why = '') {
  let email = member()?.email || '';
  const step1 = () => `${why ? `<p class="muted" style="margin-top:0">${esc(why)}</p>` : ''}
    <div id="gbtn" class="gbtn"></div>
    <form id="sf1"><label class="field"><span>Your email</span><input class="input" id="sem" type="email" autocomplete="email" inputmode="email" required value="${esc(email)}" placeholder="you@example.com"></label>
    <button class="btn primary" style="width:100%">Email me a code</button></form>
    <p class="small muted">Free. No password: we email you a 6-digit code each time you sign in on a new device. We use your email only to sign you in and to reach you if you win a prize.</p>`;
  const step2 = (dev) => `<p style="margin-top:0">We sent a code to <b>${esc(email)}</b>.</p>
    <form id="sf2"><label class="field"><span>6-digit code</span><input class="input code-input" id="scode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required value="${dev || ''}"></label>
    <button class="btn primary" style="width:100%">Sign in</button></form>
    <p class="small muted">Not there? Check spam, or <a href="#" id="sback">use a different email</a>.</p>`;
  const done = async (r) => {
    ME.pid = r.pid; ME.token = r.token; store.set('pid', r.pid); store.set('token', r.token);
    store.set('member', { email: r.email, name: r.name, created: r.created });
    if (r.name && !getName()) setName(r.name);
    const m = await refreshMember();
    closeSheet();
    toast(`Signed in as ${r.email}`);
    if (m && !m.complete) return profileSheet(after, true);
    after && after();
  };
  sheet('Sign in or join', step1(), function mount(body) {
    googleButton(body.querySelector('#gbtn'), async (credential) => {
      try { await done(await api('/api/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential, pid: ME.pid, token: ME.token, name: getName() }) })); }
      catch (err) { toast(err.message); }
    });
    const f1 = body.querySelector('#sf1');
    if (f1) f1.onsubmit = async (e) => {
      e.preventDefault();
      email = body.querySelector('#sem').value.trim();
      const btn = f1.querySelector('button'); btn.disabled = true;
      try {
        const r = await api('/api/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
        body.innerHTML = step2(r.dev); mount(body); body.querySelector('#scode').focus();
      } catch (err) { toast(err.message); btn.disabled = false; }
    };
    const back = body.querySelector('#sback');
    if (back) back.onclick = (e) => { e.preventDefault(); body.innerHTML = step1(); mount(body); };
    const f2 = body.querySelector('#sf2');
    if (f2) f2.onsubmit = async (e) => {
      e.preventDefault();
      const btn = f2.querySelector('button'); btn.disabled = true;
      try {
        await done(await api('/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, code: body.querySelector('#scode').value, pid: ME.pid, token: ME.token, name: getName() }) }));
      } catch (err) { toast(err.message); btn.disabled = false; }
    };
  });
}
// The profile every member fills in once (and can change later): name, birthday, mailing address.
const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
function profileSheet(after, first = false) {
  const m = member() || {};
  const p = m.profile || {};
  const v = (k) => esc(p[k] || '');
  const html = `<form id="pf">
    ${first ? '<p class="muted" style="margin-top:0">One time only. We need this to check ages and to send prizes. It is never shown to other players.</p>' : ''}
    <label class="field"><span>Name at the table</span><input class="input" name="name" maxlength="20" required value="${esc(getName() || m.name || '')}" autocomplete="nickname"></label>
    <div class="two"><label class="field"><span>First name</span><input class="input" name="first" maxlength="40" required value="${v('first')}" autocomplete="given-name"></label>
    <label class="field"><span>Last name</span><input class="input" name="last" maxlength="40" required value="${v('last')}" autocomplete="family-name"></label></div>
    <label class="field"><span>Birthday</span><input class="input" type="date" name="birthday" required value="${v('birthday')}" autocomplete="bday" max="${new Date(Date.now() - 18 * 365.25 * 86400000).toISOString().slice(0, 10)}"></label>
    <label class="field"><span>Street address</span><input class="input" name="street" maxlength="120" required value="${v('street')}" autocomplete="address-line1"></label>
    <label class="field"><span>Apartment, suite (optional)</span><input class="input" name="street2" maxlength="120" value="${v('street2')}" autocomplete="address-line2"></label>
    <div class="three"><label class="field"><span>City</span><input class="input" name="city" maxlength="60" required value="${v('city')}" autocomplete="address-level2"></label>
    <label class="field"><span>State</span><select class="input" name="state" autocomplete="address-level1"><option value="">-</option>${US_STATES.map((c) => `<option ${p.state === c ? 'selected' : ''}>${c}</option>`).join('')}<option value="XX" ${p.state === 'XX' ? 'selected' : ''}>Not US</option></select></label>
    <label class="field"><span>ZIP</span><input class="input" name="zip" maxlength="12" required value="${v('zip')}" autocomplete="postal-code" inputmode="numeric"></label></div>
    <label class="field" id="ctry" ${p.state === 'XX' ? '' : 'hidden'}><span>Country</span><input class="input" name="country" maxlength="60" value="${p.country && p.country !== 'US' ? v('country') : ''}" autocomplete="country-name"></label>
    <label class="field"><span>Mobile phone (optional, for prize winners)</span><input class="input" type="tel" name="phone" maxlength="25" value="${v('phone')}" autocomplete="tel"></label>
    <label class="check"><input type="checkbox" name="news" ${p.news ? 'checked' : ''}> Email me about new sponsored tournaments (optional)</label>
    <button class="btn primary" style="width:100%;margin-top:8px">${first ? 'Finish' : 'Save'}</button>
    ${first ? '' : '<button type="button" class="btn ghost" id="pfout" style="width:100%;margin-top:8px">Sign out on this device</button>'}
  </form>`;
  sheet(first ? 'About you' : 'Your account', html, (body) => {
    const f = body.querySelector('#pf');
    f.state.onchange = () => { body.querySelector('#ctry').hidden = f.state.value !== 'XX'; };
    const out = body.querySelector('#pfout'); if (out) out.onclick = signOut;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      const btn = f.querySelector('button.primary'); btn.disabled = true;
      const profile = { ...fd, news: !!fd.news, country: fd.state === 'XX' ? fd.country : 'US' };
      try {
        const pr = await api('/api/me/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ME.pid, token: ME.token, name: fd.name, profile }) });
        await refreshMember();
        if (pr.nameError) setTimeout(() => toast(pr.nameError + ' Change it on the home page.'), 1500);
        closeSheet();
        toast(first ? "You're all set" : 'Saved');
        after && after();
      } catch (err) { toast(err.message); btn.disabled = false; }
    };
  });
}
function renderProfileGate() {
  document.title = 'Abe’s Den';
  app.innerHTML = `<div class="home gate"><div class="brand"><img class="mark" src="/icons/icon.svg" alt="">Abe’s Den</div>
    <div class="card-panel"><h2>One more step</h2><p class="muted" style="margin-top:0">Tell us a little about you, once. Abe’s Den is for people 18 and older.</p>
    <button class="btn primary" id="gate" style="width:100%">${icon('user')} Finish my profile</button>
    <button class="btn ghost" id="gout" style="width:100%;margin-top:8px">Sign out</button></div></div>`;
  app.querySelector('#gate').onclick = () => profileSheet(route, true);
  app.querySelector('#gout').onclick = signOut;
  profileSheet(route, true);
}

function signOut() {
  if (!confirm('Sign out on this device? You can sign back in any time with your email.')) return;
  ME.pid = randomHex(10); ME.token = randomHex(24);
  store.set('pid', ME.pid); store.set('token', ME.token); store.set('member', null);
  route();
}
const getName = () => store.get('name', '');
// Names are unique (12-10): a member's name is saved only once the server says it's theirs.
// -> {} when saved, { error, suggest } when someone else has it.
const setName = async (n) => {
  const v = String(n || '').trim().slice(0, 20);
  if (!v || v === store.get('name', '')) return {};
  if (!member()) { store.set('name', v); return {}; }
  const r = await fetch('/api/me/name', { method: 'POST', body: JSON.stringify({ pid: ME.pid, token: ME.token, name: v }) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : { error: 'No connection. Try again.' };
  if (r && r.ok) { store.set('name', j.name || v); return {}; }
  return { error: j.error || 'Could not save that name', suggest: j.suggest || '' };
};

function forget(code) { store.set('recent', store.get('recent', []).filter((r) => r.code !== code)); }
// "Your tables" lives on this device, so it can't know a table was closed or cleared away: ask, and drop the gone ones.
async function pruneRecent() {
  const list = store.get('recent', []);
  const gone = [];
  await Promise.all(list.map(async (r) => {
    const a = await fetch(`/api/${r.kind === 'm' ? 'm' : 't'}/${r.code}/info`).catch(() => null);
    if (a && a.status === 404) gone.push(r.code);
  }));
  if (!gone.length) return;
  store.set('recent', store.get('recent', []).filter((r) => !gone.includes(r.code)));
  for (const c of gone) app.querySelector(`#recent [href$="/${c}"]`)?.remove();
  const el = app.querySelector('#recent');
  if (el && !el.querySelector('.list-item')) el.innerHTML = '<div class="empty">Tables you join show up here.</div>';
}
function remember(code, name, kind = 't') {
  const list = store.get('recent', []).filter((r) => r.code !== code);
  list.unshift({ code, name, kind, at: Date.now() });
  store.set('recent', list.slice(0, 12));
}

// ---------- tiny UI helpers ----------
function toast(text, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
function sheet(title, html, mount) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="sheet-head"><h3>${esc(title)}</h3><button class="iconbtn" data-close aria-label="Close">${icon('x')}</button></div><div class="sheet-body">${html}</div></div>`;
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) closeSheet(); });
  document.body.appendChild(wrap);
  if (mount) mount(wrap.querySelector('.sheet-body'));
  return wrap;
}
function closeSheet() { document.querySelectorAll('.sheet-wrap').forEach((w) => w.remove()); UI.sheet = null; }
function cardHTML(c, extra = '') {
  if (c == null) return `<span class="c back ${extra}"></span>`;
  const r = RANKS[c >> 2], s = SUITS[c & 3];
  // \uFE0E keeps iPhones from drawing the suit as an emoji.
  return `<span class="c s-${s} ${s === 'h' || s === 'd' ? 'red' : ''} ${extra}" data-s="${SUIT_SYMBOL[s]}\uFE0E"><span class="r">${r === 'T' ? '10' : r}</span><span class="s">${SUIT_SYMBOL[s]}\uFE0E</span></span>`;
}
async function api(path, opts) {
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}
async function shareLink(code, name, kind = 't') {
  const url = `${location.origin}/${kind}/${code}`;
  const text = kind === 'm' ? `Sign up for my poker tournament "${name}" on Abe’s Den. Code ${code}` : `Join my poker table "${name}" on Abe’s Den. Code ${code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Abe’s Den', text, url }); return; } catch { /* closed */ } }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); }
}

// ---------- router ----------
// Everyone signs in (free, email code) before playing or watching.
function renderGate() {
  document.title = 'Abe’s Den';
  app.innerHTML = `<div class="home gate">
    <div class="hhero"><div class="hhero-top"><a class="hlogo" href="/"><img src="/logo.svg" alt="">Abe’s Den</a><a class="hlink" href="/">What is it?</a></div>
      <h1>Poker night,<br><em>anywhere.</em></h1><p>Hold’em with friends on your phones. Play chips only, every shuffle checked.</p><div class="hfan" aria-hidden="true"><span class="hk f1"><i>A</i><b>♠&#xFE0E;</b></span><span class="hk red f2"><i>K</i><b>♥&#xFE0E;</b></span><span class="hk red f3"><i>A</i><b>♦&#xFE0E;</b></span></div></div>
    <div class="card-panel">
      <h2>Sign in or join</h2>
      <p class="muted" style="margin-top:0">It's free, and there's no password: type your email and we send you a 6-digit code. ${/^\/[tm]\//.test(location.pathname) ? 'Then you go straight to the game you were invited to.' : ''}</p>
      <button class="btn primary" id="gate" style="width:100%">${icon('user')} Continue with email</button>
    </div>
    <p class="foot"><a href="/fair">How the shuffle is kept honest</a> · <a href="/terms">Terms</a> · Play chips only, no real money.</p>
  </div>`;
  const open = () => signInSheet(route);
  app.querySelector('#gate').onclick = open;
  open();
}

let tvMod = null;
function route() {
  closeSheet();
  if (TABLE.ws || TABLE.code) TABLE.leave();
  if (TOURNEY.code) TOURNEY.leave();
  if (tvMod) tvMod.closeTV();
  // The TV screen is a display, not a player: no sign-in.
  // /tv/CODE (one game) or /tv/joes-pub (a venue: always its current or next game).
  const tv = location.pathname.match(/^\/tv\/([A-Za-z0-9-]{3,40})\/?$/);
  const H = { esc, fmt, cardHTML, icon, ordinal, go };
  if (tv) return import('./tv.js').then((m) => { tvMod = m; m.openTVPath(tv[1], H); });
  if (/^\/tv\/?$/.test(location.pathname)) return import('./tv.js').then((m) => { tvMod = m; m.openTVHome(H); });
  // A bar's poker-night report: opened from the private link we send the bar, no sign-in.
  // A prize voucher (the link is the key, no sign-in): /v/CODE/TOKEN, shown to the staff at the sponsor.
  const vo = location.pathname.match(/^\/v\/([A-Z0-9]{6})\/([a-f0-9]{24})\/?$/i);
  if (vo) return import('./voucher.js').then((m) => m.openVoucher(vo[1].toUpperCase(), vo[2].toLowerCase(), H));
  const rp = location.pathname.match(/^\/report\/([a-z0-9-]{3,40})\/?$/i);
  if (rp) return import('./report.js').then((m) => m.openReport(rp[1].toLowerCase(), H));
  // The game lives at /play (and /t/…, /m/…); abesden.com/ is the marketing home (tools/site.mjs).
  if (!member()) return renderGate();
  if (!member().complete) return renderProfileGate();
  const m = location.pathname.match(/^\/([tm])\/([A-Za-z0-9]{6})\/?$/);
  if (m && m[1] === 't') TABLE.open(m[2].toUpperCase());
  else if (m) TOURNEY.open(m[2].toUpperCase());
  else renderHome();
}
function go(path, replace = false) { history[replace ? 'replaceState' : 'pushState']({}, '', path); route(); }
window.addEventListener('popstate', route);

// ======================================================================
// HOME
// ======================================================================
const CASH_BLINDS = [[1, 2], [5, 10], [10, 20], [25, 50], [50, 100]];
const CF = { tableSize: 9, mode: 'cash', bb: 20, stackBB: 100, seats: 9, clock: 30, proofs: 'end', public: false, tStack: 3000, tBB: 20, level: 10, startWhen: 0 };

function renderHome() {
  document.title = 'Abe’s Den';
  const recent = store.get('recent', []);
  app.innerHTML = `
  <div class="home">
    <div class="hhero">
      <div class="hhero-top"><a class="hlogo" href="/"><img src="/logo.svg" alt="">Abe’s Den</a>
        <span class="hacct" id="acct"><button class="linkbtn" id="myacct" title="${esc(member()?.email || '')}">${icon('user')} Your account</button>${member()?.admin ? '<a class="linkbtn" href="/admin">Admin</a>' : ''}</span></div>
      <h1>Pull up<br>a chair${getName() ? `, <em>${esc(getName())}</em>` : ''}.</h1>
      <div class="hname">${getName() ? `<span class="hn-show">Playing as <b>${esc(getName())}</b><button class="hbtn" id="nameedit">Change name</button></span>` : '<span class="hn-lab">Pick the name others see at the table</span>'}
        <form class="hn-edit" id="nameform" ${getName() ? 'hidden' : ''}><input id="name" maxlength="20" placeholder="e.g. Scott" value="${esc(getName())}" autocomplete="nickname"><button class="hbtn solid" type="submit">Save</button></form></div>
      <div class="hfan" aria-hidden="true"><span class="hk f1"><i>A</i><b>♠&#xFE0E;</b></span><span class="hk red f2"><i>K</i><b>♥&#xFE0E;</b></span><span class="hk red f3"><i>A</i><b>♦&#xFE0E;</b></span></div>
    </div>

    <div id="sitgo"></div>
    <p class="hwarm">New to Hold’em, or want to warm up? <button class="linkbtn" id="practice">${icon('bot')} Practice against bots</button></p>
    <div class="htiles">
      ${member()?.admin ? `<button class="htile red" id="new"><span class="hnum">${icon('plus')}</span><b>New table</b><small>Admin only. Cash game or tournament.</small></button>` : ''}
      <form class="htile gold" id="joinform"><span class="hnum">${icon('users')}</span><b>Join with a code</b>
        <span class="hjoin"><input class="code-input" id="code" maxlength="6" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn primary" type="submit">Join</button></span></form>
    </div>
    <div id="sponsored"></div>
    <div id="ranks"></div>

    <div class="card-panel">
      <h2>Your tables</h2>
      <div id="recent">${recent.length ? recent.map((r) => `
        <a class="list-item" href="/${r.kind || 't'}/${r.code}" data-link><span><b>${esc(r.name)}</b><br><span class="small muted">${r.code}${r.kind === 'm' ? ' · tournament' : ''}</span></span><span class="pill">Open</span></a>`).join('')
        : '<div class="empty">Tables you join show up here.</div>'}</div>
    </div>

    <div class="card-panel">
      <h2 class="row">${icon('globe')} Being played now</h2>
      <div id="lobby"><div class="empty">Looking…</div></div>
    </div>

    <p class="foot"><a href="/fair">How the shuffle is kept honest</a> · <a href="/terms">Terms</a> · Play chips only, no real money.</p>
  </div>`;

  const wireAcct = () => {
    const si = app.querySelector('#signin'); if (si) si.onclick = () => signInSheet(renderHome);
    const so = app.querySelector('#myacct'); if (so) so.onclick = () => profileSheet(renderHome);
  };
  wireAcct();
  pruneRecent();
  refreshMember().then((m) => { if (!m || !m.complete) route(); });
  const nameEl = app.querySelector('#name');
  const ne = app.querySelector('#nameedit');
  if (ne) ne.onclick = () => { app.querySelector('.hn-show').hidden = true; app.querySelector('#nameform').hidden = false; nameEl.focus(); nameEl.select(); };
  app.querySelector('#nameform').onsubmit = async (e) => {
    e.preventDefault();
    if (!nameEl.value.trim()) return toast('Type a name first');
    const r = await setName(nameEl.value);
    if (r.error) { toast(r.error); if (r.suggest) { nameEl.value = r.suggest; nameEl.select(); } return; }
    toast('Saved'); renderHome();
  };
  const nb = app.querySelector('#new'); if (nb) nb.onclick = () => { setName(nameEl.value); newTableSheet(); };
  app.querySelector('#practice').onclick = async (e) => {
    setName(nameEl.value);
    e.currentTarget.disabled = true; const btn = e.currentTarget;
    const settings = { mode: 'cash', name: 'Practice', bb: 20, sb: 10, startStack: 2000, maxSeats: 6, turnSeconds: 60, proofs: 'hand', public: false };
    try {
      const { code } = await api('/api/tables', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ME.pid, token: ME.token, settings, practice: true }) });
      remember(code, 'Practice');
      UI.practice = code; // on arrival: sit me down and fill three seats with bots
      go(`/t/${code}`);
    } catch (err) { toast(err.message); btn.disabled = false; }
  };
  app.querySelector('#joinform').onsubmit = (e) => {
    e.preventDefault();
    setName(nameEl.value);
    const code = app.querySelector('#code').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return toast('Codes are 6 letters and numbers');
    go(`/t/${code}`);
  };
  app.querySelectorAll('[data-link]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
  api('/api/lobby').then(({ tables: all }) => {
    const el = app.querySelector('#lobby');
    if (!el) return;
    const sponsored = all.filter((t) => t.sponsor);
    const house = all.filter((t) => t.house && t.status === 'waiting').sort((a, b) => a.maxSeats - b.maxSeats);
    const tables = all.filter((t) => !t.sponsor && !(t.house && t.status === 'waiting') && t.status !== 'finished');
    const sg = app.querySelector('#sitgo');
    if (sg && house.length) {
      sg.innerHTML = `<div class="sitgo"><div class="sg-head"><h2>Tournaments, open now</h2><span>Free · each starts the moment it fills · wins count toward the <a href="#ranks">rankings</a></span></div>
        <div class="sg-grid">${house.map((t) => `<a class="sg-card" href="/t/${t.id}" data-link>
          <div class="sg-top"><b>${esc(t.name)}</b><span class="sg-n">${t.maxSeats === 2 ? '1 on 1' : `${t.maxSeats} players`}</span></div>
          <div class="sg-seats">${Array.from({ length: t.maxSeats }, (_, i) => `<i class="${i < t.players ? 'on' : ''}"></i>`).join('')}</div>
          <div class="sg-wait">${t.players ? `<b>${t.players} of ${t.maxSeats}</b> seated · ${t.maxSeats - t.players === 1 ? 'one more starts it!' : `${t.maxSeats - t.players} more to start`}` : 'Be the first to sit down'}</div>
          <div class="sg-meta">${fmt(t.startStack || 0)} chips · blinds up every ${t.levelMinutes || 10} min</div>
          <span class="sg-go">Take a seat</span></a>`).join('')}</div></div>`;
      sg.querySelectorAll('[data-link]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
    }
    const sp = app.querySelector('#sponsored');
    if (sp && sponsored.length) {
      sp.innerHTML = `<div class="card-panel sponsored"><h2 class="row">${icon('trophy')} Play for a real prize <span class="pill green">free to enter</span></h2>${sponsored.map((t) => `
        <a class="list-item" href="/m/${t.id}" data-link><span class="row" style="gap:10px;min-width:0">${t.sponsor.hasLogo ? `<img class="splogo-sm" src="/api/m/${t.id}/logo" alt="">` : ''}<span style="min-width:0"><b>${esc(t.name)}</b><br>
        <span class="small muted">${t.sponsor.charity ? 'For charity · ' : ''}1st: ${esc(t.sponsor.prizes[0] || 'a prize')}${t.sponsor.startAt ? ` · starts ${whenText(t.sponsor.startAt)}` : ''}</span></span></span>
        <span class="pill green">Free · ${t.players} in</span></a>`).join('')}</div>`;
      sp.querySelectorAll('[data-link]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
    }
    el.innerHTML = tables.length ? tables.map((t) => `
      <a class="list-item" href="/${t.mode === 'mtt' ? 'm' : 't'}/${t.id}" data-link><span><b>${esc(t.name)}</b><br>
      <span class="small muted">${t.mode === 'mtt' ? 'Multi-table tournament · sign-ups open' : t.mode === 'tourney' ? (t.status === 'waiting' ? 'Tournament' : 'Tournament · playing now, tap to watch') : 'Cash game'} · blinds ${t.sb}/${t.bb}</span></span>
      <span class="pill ${t.players < t.maxSeats ? 'green' : ''}">${icon('users')} ${t.players}${t.mode === 'mtt' ? ' in' : `/${t.maxSeats}`}</span></a>`).join('')
      : '<div class="empty">No games going right now. Take a seat in a tournament above and get one started.</div>';
    el.querySelectorAll('[data-link]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
  }).catch(() => { const el = app.querySelector('#lobby'); if (el) el.innerHTML = '<div class="empty">Could not load public tables.</div>'; });
  loadRanks(UI.rankPeriod || 'month');
}

// Rankings from the always-open tournaments: a point for every player you outlast.
async function loadRanks(period) {
  UI.rankPeriod = period;
  const el = app.querySelector('#ranks');
  if (!el) return;
  let d;
  try { d = await api('/api/rankings?period=' + period, { headers: { 'x-pid': ME.pid } }); } catch { return; }
  if (!app.querySelector('#ranks')) return;
  const monthName = new Date(d.month + '-15').toLocaleDateString('en-US', { month: 'long' });
  const row = (r) => `<div class="rk-row ${r.me ? 'me' : ''}"><span class="rk-n">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span><b>${esc(r.name)}${r.me ? ' <small>you</small>' : ''}</b>
    <span class="rk-s">${r.wins} win${r.wins === 1 ? '' : 's'}${r.podium ? ` · ${r.podium} top 3` : ''} · ${r.played} played</span><em>${r.pts}<small> pts</small></em></div>`;
  el.innerHTML = `<div class="card-panel ranks"><div class="rk-head"><h2 class="row">${icon('trophy')} Rankings</h2>
    <div class="seg small"><button data-rk="month" class="${period === 'month' ? 'on' : ''}">${monthName}</button><button data-rk="all" class="${period === 'all' ? 'on' : ''}">All time</button></div></div>
    ${d.top.length ? d.top.slice(0, 10).map(row).join('') + (d.me && d.me.rank > 10 ? `<div class="rk-gap">…</div>${row(d.me)}` : '')
      : `<div class="empty">No results yet${period === 'month' ? ' this month' : ''}. Win a tournament above and your name goes here.</div>`}
    <p class="small muted" style="margin:10px 0 0">One point for every player you outlast in the tournaments above: winning a full table of 9 is worth 8, a heads-up win 1. ${d.me ? '' : 'Play one to get on the board.'}</p></div>`;
  el.querySelectorAll('[data-rk]').forEach((b) => (b.onclick = () => loadRanks(b.dataset.rk)));
}

function whenText(ms) {
  const d = new Date(ms);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay ? `today ${t}` : `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ${t}`;
}

function segHTML(key, options, label = (v) => v) {
  return `<div class="seg" data-key="${key}">${options.map((v) => `<button type="button" data-v='${JSON.stringify(v)}' class="${JSON.stringify(CF[key]) === JSON.stringify(v) ? 'on' : ''}">${label(v)}</button>`).join('')}</div>`;
}

function newTableSheet() {
  const body = () => `
    <div class="big-choice">
      <button type="button" data-mode="cash" class="${CF.mode === 'cash' ? 'on' : ''}"><b>Cash game</b><span>Come and go. Out of chips? Buy back in.</span></button>
      <button type="button" data-mode="tourney" class="${CF.mode === 'tourney' ? 'on' : ''}"><b>Tournament</b><span>One table, up to 9. Same chips for all, blinds go up, last one standing wins.</span></button>
      <button type="button" data-mode="mtt" class="${CF.mode === 'mtt' ? 'on' : ''}"><b>Big tournament</b><span>Up to 90 people over many tables. Tables merge as players go out.</span></button>
    </div>
    <label class="field"><span>${CF.mode === 'mtt' ? 'Tournament name' : 'Table name'}</span><input class="input" id="tname" maxlength="40" value="${esc(CF.name || (CF.mode === 'mtt' ? 'Big tournament' : CF.mode === 'tourney' ? 'Friday tournament' : 'Friday game'))}"></label>
    ${CF.mode === 'cash' ? `
      <div class="field"><span>Blinds</span>${segHTML('bb', CASH_BLINDS.map((b) => b[1]), (v) => `${v / 2}/${v}`)}</div>
      <div class="field"><span>Starting chips</span>${segHTML('stackBB', [50, 100, 200], (v) => `${fmt(v * CF.bb)} <span class="muted small">(${v} big blinds)</span>`)}</div>
    ` : `
      <div class="field"><span>Starting chips</span>${segHTML('tStack', [1500, 3000, 5000, 10000], fmt)}</div>
      <div class="field"><span>First blinds</span>${segHTML('tBB', [10, 20, 50, 100], (v) => `${v / 2}/${v}`)}</div>
      <div class="field"><span>Blinds go up every</span>${segHTML('level', [5, 10, 15, 20], (v) => `${v} min`)}</div>
    `}
    ${CF.mode === 'mtt' ? `<div class="field"><span>Players per table</span>${segHTML('tableSize', [6, 9])}</div>` : `<div class="field"><span>Seats</span>${segHTML('seats', [2, 6, 9])}</div>`}
    ${CF.mode === 'tourney' ? `<div class="field"><span>Start</span>${segHTML('startWhen', [0, 2, 4, 6, 9].filter((n) => n <= CF.seats), (v) => (v === 0 ? 'When I press Start' : v === CF.seats ? `When all ${v} seats fill` : `When ${v} sit down`))}</div>` : ''}
    ${CF.mode === 'mtt' ? `<div class="field"><span>Start</span>${segHTML('startWhen', [0, 9, 18, 27, 45], (v) => (v === 0 ? 'When I press Start' : `When ${v} sign up`))}</div>` : ''}
    <div class="field"><span>Time to act</span>${segHTML('clock', [15, 30, 60], (v) => `${v} s`)}</div>
    <div class="field"><span>When to open the shuffle proofs</span>${segHTML('proofs', ['end', 'hand'], (v) => (v === 'end' ? 'When the game ends' : 'After every hand'))}
      <div class="small muted" style="margin-top:6px">${CF.proofs === 'end' ? 'Keeps folded cards private until the game is over. Proofs also open after 30 quiet minutes.' : 'Fastest checks, but anyone can then see what everyone folded.'}</div></div>
    <label class="toggle"><span><b>List it publicly</b><small>Anyone can find it on the home screen. Off = only people with the code.</small></span>
      <input type="checkbox" class="switch" id="pub" ${CF.public ? 'checked' : ''}></label>
    <button class="btn primary" id="create" style="width:100%;margin-top:14px">${CF.mode === 'mtt' ? 'Make the tournament' : 'Make the table'}</button>`;
  sheet('New table', '', (el) => {
    const draw = () => {
      el.innerHTML = body();
      el.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { CF.mode = b.dataset.mode; CF.name = null; draw(); }));
      el.querySelectorAll('.seg').forEach((s) => s.querySelectorAll('button').forEach((b) => (b.onclick = () => { CF.name = el.querySelector('#tname').value; CF[s.dataset.key] = JSON.parse(b.dataset.v); draw(); })));
      el.querySelector('#pub').onchange = (e) => { CF.public = e.target.checked; };
      el.querySelector('#create').onclick = async (e) => {
        e.target.disabled = true;
        const name = el.querySelector('#tname').value.trim();
        const settings = CF.mode === 'cash'
          ? { mode: 'cash', name, bb: CF.bb, sb: CF.bb / 2, startStack: CF.bb * CF.stackBB }
          : { mode: CF.mode, name, bb: CF.tBB, startStack: CF.tStack, levelMinutes: CF.level, tableSize: CF.tableSize, startWhen: CF.mode === 'tourney' ? Math.min(CF.startWhen, CF.seats) : CF.startWhen };
        Object.assign(settings, { maxSeats: CF.seats, turnSeconds: CF.clock, proofs: CF.proofs, public: CF.public });
        try {
          if (CF.mode === 'mtt') {
            const { code } = await api('/api/tourneys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ME.pid, token: ME.token, settings }) });
            remember(code, name, 'm');
            closeSheet();
            return go(`/m/${code}`);
          }
          const { code } = await api('/api/tables', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: ME.pid, token: ME.token, settings }) });
          remember(code, name);
          closeSheet();
          go(`/t/${code}`);
        } catch (err) { toast(err.message); e.target.disabled = false; }
      };
    };
    draw();
  });
}

// ======================================================================
// TABLE
// ======================================================================
// Default screen: Seated on a phone held upright, the flat Table on a computer. A choice in the menu sticks.
const UI = { view: store.get('view', innerWidth < innerHeight && innerWidth < 700 ? 'across' : 'table'), hist: [], raiseOpen: false, raiseTo: 0, pre: null, sheet: null, chatSeen: 0, seen: new Set(), lastTurnKey: '', popped: new Set() };
document.body.classList.toggle('four', !!store.get('four', false));
const FAIR = { checks: new Map(), checkedUpTo: 0, busy: false };

// Chips: casino colours by value, biggest first, so a big bet looks big.
const CHIP_MS = 620;
const CHIPS = [[5000, 'gold'], [1000, 'purple'], [500, 'purple'], [100, 'black'], [25, 'green'], [5, 'red'], [1, 'white']];
function chipColours(amount, max) {
  const out = [];
  for (const [v, colour] of CHIPS) while (amount >= v && out.length < max) { out.push(colour); amount -= v; }
  return out;
}
const chipStack = (amount, max) => (amount > 0 ? `<span class="stk">${chipColours(amount, max).map((c) => `<i class="${c}"></i>`).join('')}</span>` : '');

const TABLE = {
  code: null, ws: null, S: null, offset: 0, backoff: 500, timer: null, ping: null, wake: null, closing: false,

  async open(code) {
    this.code = code;
    this.S = null;
    this.closing = false;
    FAIR.checks = new Map(); FAIR.checkedUpTo = 0;
    UI.seen = new Set(); UI.chatSeen = Date.now(); UI.raiseOpen = false; UI.pre = null; UI.sitNext = false; UI.chips = null; UI.betLand = {}; UI.boardAt = 0;
    app.innerHTML = `<div class="game"><div class="topbar">
      <button class="iconbtn" id="home" aria-label="Home">${icon('back')}</button>
      <div class="title"><b>Loading…</b><span>${code}</span></div></div>
      <div class="stage"><div class="felt"></div></div></div>`;
    app.querySelector('#home').onclick = () => go('/play');
    let info;
    try { info = await api(`/api/t/${code}/info`); } catch (e) {
      if (await api(`/api/m/${code}/info`).then(() => true, () => false)) return go(`/m/${code}`, true);
      forget(code);
      app.innerHTML = `<div class="home"><div class="card-panel"><h2>No table with the code ${esc(code)}</h2><p class="muted">Check the code with whoever made it. Tables that sit unused for 45 days are cleared away.</p><button class="btn" id="h">Back home</button></div></div>`;
      app.querySelector('#h').onclick = () => go('/play');
      return;
    }
    remember(code, info.name);
    CAMS.attach(code, ME, (o) => this.send(o));
    CAMS.onChange = () => this.renderCamButton();
    this.connect();
    this.timer = setInterval(() => this.tick(), 1000);
    this.ping = setInterval(() => { if (this.ws && this.ws.readyState === 1 && !document.hidden) this.ws.send('ping'); }, 25000);
  },

  leave() {
    this.code = null;
    this.closing = true;
    clearInterval(this.timer); clearInterval(this.ping);
    try { this.ws.close(); } catch {}
    this.ws = null;
    CAMS.detach();
    document.querySelector(".fxlayer")?.remove();
    document.querySelector('.talkbtn')?.remove();
    UI.logSeen = null;
    if (this.wake) { this.wake.release().catch(() => {}); this.wake = null; }
    document.querySelector('.conn')?.remove();
  },

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/t/${this.code}/ws?pid=${ME.pid}&token=${ME.token}`);
    this.ws = ws;
    ws.onopen = () => { this.backoff = 500; ws.send(JSON.stringify({ t: 'hello' })); document.querySelector('.conn')?.remove(); };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'state') this.onState(m);
      else if (m.t === 'closed') { this.closing = true; forget(this.code); toast(m.text); go('/play'); }
      else if (m.t === 'error') { toast(m.text); if (/^Sign in to/.test(m.text)) refreshMember().then((x) => { if (!x) route(); }); }
    };
    ws.onclose = () => {
      if (this.closing || this.ws !== ws) return;
      if (!document.querySelector('.conn')) { const c = document.createElement('div'); c.className = 'conn'; c.textContent = 'Reconnecting…'; document.body.appendChild(c); }
      setTimeout(() => { if (!this.closing && this.ws === ws) this.connect(); }, this.backoff);
      this.backoff = Math.min(this.backoff * 2, 8000);
    };
  },

  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); else toast('Not connected yet'); },

  onState(S) {
    const prev = this.S;
    if (S.me.movedTo) { toast('You are moving to another table'); UI.camBack = CAMS.camOn; return go(`/t/${S.me.movedTo}`, true); }
    this.S = S;
    this.offset = S.now - Date.now();
    // New hand: forget per-hand UI choices.
    if (!prev || prev.hand?.no !== S.hand?.no) {
      UI.raiseOpen = false; UI.pre = null;
      // Keep the hand that just ended, so the story can be scrolled back.
      if (prev && prev.hand && prev.hand.log && !UI.hist.some((x) => x.no === prev.hand.no)) {
        UI.hist.push({ ...prev.hand, mySeat: prev.me.seat });
        if (UI.hist.length > 6) UI.hist.shift();
      }
    }
    // Mix my own random number into the next shuffle.
    if (S.pending && S.me.seat >= 0) {
      const key = `${S.table.id}:${S.pending.no}`;
      const seeds = store.get('seeds', {});
      if (!seeds[key]) {
        seeds[key] = randomHex(16);
        const keys = Object.keys(seeds);
        if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete seeds[k];
        store.set('seeds', seeds);
      }
      this.ws.send(JSON.stringify({ t: 'seed', hand: S.pending.no, seed: seeds[key] }));
    }
    // My turn: buzz once, and act on a pre-chosen move.
    const myTurn = S.hand && S.hand.street !== 'done' && S.hand.toAct === S.me.seat && S.legal;
    const turnKey = myTurn ? `${S.hand.no}:${S.hand.street}:${S.hand.currentBet}:${S.hand.last.length}` : '';
    if (myTurn && turnKey !== UI.lastTurnKey) {
      UI.lastTurnKey = turnKey;
      if (UI.pre) {
        const pre = UI.pre; UI.pre = null;
        const L = S.legal;
        if (pre === 'checkfold') { this.send({ t: 'act', type: L.canCheck ? 'check' : 'fold' }); return this.render(); }
        if (pre === 'call') { this.send({ t: 'act', type: 'call' }); return this.render(); }
      }
      navigator.vibrate?.(120);
      UI.raiseOpen = false;
    }
    if (S.me.seat >= 0) this.keepAwake();
    if (S.tourney && S.table.status === 'finished' && prev && prev.table.status !== 'finished') setTimeout(() => this.standings(), 1800);
    if (UI.practice === S.table.id) {
      UI.practice = null;
      if (S.me.seat < 0) this.ws.send(JSON.stringify({ t: 'sit', seat: 0, name: getName() || 'You' }));
      for (const seat of [2, 3, 4]) this.ws.send(JSON.stringify({ t: 'addbot', seat }));
    }
    if (S.me.out && prev && !prev.me.out) toast(`You finished ${ordinal(S.me.out)}`, 5000);
    this.render();
    // Sponsored: the sponsor's card shows on every table when play starts and each time the blinds go up.
    const spn = S.table.settings.sponsor;
    if (spn && S.tourney && S.tourney.level) {
      const seen = store.get('spseen', {});
      const key = S.tourney.mtt;
      if (!seen[key] || S.tourney.level > seen[key]) {
        const first = !seen[key];
        seen[key] = S.tourney.level;
        const keys = Object.keys(seen); if (keys.length > 30) delete seen[keys[0]];
        store.set('spseen', seen);
        this.sponsorCard(spn, first ? 'Welcome! Today\'s tournament is brought to you by' : `Blinds are up to ${fmt(S.tourney.sb)}/${fmt(S.tourney.bb)} · brought to you by`);
      }
    }
    this.syncCams(prev);
    this.checkProofs();
  },

  // Webcams: pull everyone else's, keep my own going only while I have a seat.
  // Spotlight: a face pops up big while it's that player's turn or while they hold Talk.
  syncCams(prev) {
    const S = this.S;
    if (S.me.seat < 0 && CAMS.camOn) CAMS.stopPush(false);
    if (S.me.seat >= 0 && UI.camBack && !CAMS.camOn) { UI.camBack = false; CAMS.start(); }
    const h = S.hand;
    const toAct = h && h.street !== 'done' ? h.toAct : -1;
    const mine0 = h && h.street !== 'done' && S.me.seat >= 0 ? h.players[S.me.seat] : null;
    CAMS.setTurn(toAct >= 0 && toAct === S.me.seat, !!(mine0 && !mine0.folded));
    // The camera remembers itself: turned on once, it comes back on at every table you sit at.
    if (S.me.seat >= 0 && !CAMS.camOn && !CAMS.starting && store.get('camWant', false) && UI.camTried !== S.table.id) { UI.camTried = S.table.id; CAMS.start(); }
    // The server forgets my camera if my connection dropped: tell it again.
    const mine = S.me.seat >= 0 ? S.table.seats[S.me.seat] : null;
    if (mine && CAMS.camOn && !mine.cam && prev) CAMS.announce();
    const cams = S.table.seats.map((x, i) => (x && x.cam && !x.me ? {
      seat: i, name: x.name, session: x.cam.session, talk: x.cam.talk, spot: i === toAct,
      show: x.cam.mode === 'always' || !x.cam.turnOnly || i === toAct || x.cam.talk || (x.cam.mode === 'hand' && h && h.street !== 'done' && h.players[i] && !h.players[i].folded),
    } : null)).filter(Boolean);
    if (CAMS.camOn && S.me.seat >= 0) cams.push({ seat: S.me.seat, session: CAMS.pushSession, me: true, spot: toAct === S.me.seat, show: true });
    CAMS.sync(cams.filter((c) => !c.me));
    CAMS.layout(cams);
    this.renderTalk();
  },

  // Hold to talk (and show your face). On a computer, hold the T key.
  renderTalk() {
    let b = document.querySelector('.talkbtn');
    if (!CAMS.camOn || !this.S || this.S.me.seat < 0) { b?.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.className = 'talkbtn';
      b.setAttribute('aria-label', 'Hold to talk');
      b.innerHTML = `${icon('mic')}<span>Hold to talk</span>`;
      const on = (e) => { e.preventDefault(); CAMS.talk(true); };
      const off = () => CAMS.talk(false);
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, off));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      document.body.appendChild(b);
    }
    b.classList.toggle('on', CAMS.talking);
    b.hidden = CAMS.openMic;
  },

  renderCamButton() {
    const b = app.querySelector('#cam');
    if (b) {
      b.classList.toggle('on', CAMS.camOn);
      b.innerHTML = icon('video') + (CAMS.starting ? '<span class="dot"></span>' : '');
    }
    this.renderTalk();
    if (UI.sheet === 'cam') this.camSheet(true);
  },

  camSheet(refresh) {
    const S = this.S;
    const seated = S.me.seat >= 0;
    const body = `
      ${CAMS.error ? `<div class="check"><span class="no">!</span><span>${esc(CAMS.error)}</span></div>` : ''}
      <label class="toggle"><span><b>My camera</b><small>${seated ? 'Nothing is recorded.' : 'Take a seat to turn on your camera.'}</small></span>
        <input type="checkbox" class="switch" id="c-cam" ${CAMS.camOn || CAMS.starting ? 'checked' : ''} ${seated ? '' : 'disabled'}></label>
      <div class="toggle" style="display:block"><b>Show my face</b>
        <div class="seg" style="margin-top:8px">${[['turn', 'On my turn'], ['hand', 'While I\'m in the hand'], ['always', 'All the time']].map(([v, l]) => `<button type="button" data-cmode="${v}" class="${CAMS.mode === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <small>Holding <b>Talk</b> always shows you. You always see yourself; faded means the others can't right now. Your camera stays on from table to table until you switch it off.</small></div>
      <label class="toggle"><span><b>Open mic</b><small>Off: people hear you only while you hold <b>Talk</b> (or the T key).</small></span>
        <input type="checkbox" class="switch" id="c-mic" ${CAMS.openMic ? 'checked' : ''}></label>
      <label class="toggle"><span><b>Hear the table</b><small>Other players' voices.</small></span>
        <input type="checkbox" class="switch" id="c-snd" ${CAMS.soundOn ? 'checked' : ''}></label>
      <p class="small muted" style="margin-bottom:0">Video goes only to people at this table, through Cloudflare's video relay.</p>`;
    const wire = (el) => {
      el.querySelector('#c-cam').onchange = (e) => { store.set('camWant', e.target.checked); return e.target.checked ? CAMS.start() : CAMS.stopPush(true); };
      el.querySelectorAll('[data-cmode]').forEach((b) => (b.onclick = () => { CAMS.setMode(b.dataset.cmode); this.camSheet(true); }));
      el.querySelector('#c-mic').onchange = (e) => CAMS.setOpenMic(e.target.checked);
      el.querySelector('#c-snd').onchange = (e) => CAMS.setSound(e.target.checked);
    };
    if (refresh) { const el = document.querySelector('.sheet-body'); if (el) { el.innerHTML = body; wire(el); } return; }
    sheet('Cameras and sound', body, (el) => { UI.sheet = 'cam'; wire(el); });
  },

  async keepAwake() {
    if (this.wake || !('wakeLock' in navigator) || document.hidden) return;
    try { this.wake = await navigator.wakeLock.request('screen'); this.wake.addEventListener('release', () => { this.wake = null; }); } catch {}
  },

  tick() {
    const S = this.S;
    if (!S) return;
    const b = app.querySelector('#banner');
    if (b && S.tourney && !b.contains(document.activeElement)) b.innerHTML = this.bannerHTML();
    const w = app.querySelector('#nexthand');
    if (w && S.pending) w.textContent = this.nextHandText();
  },

  nextHandText() {
    const S = this.S;
    const ms = S.pending.dealAt - (Date.now() + this.offset);
    return ms > 500 ? `Shuffling… next hand in ${Math.ceil(ms / 1000)}` : 'Shuffling…';
  },

  bannerHTML() {
    const t = this.S.tourney;
    if (!t) return '';
    const st = this.S.table.status;
    let next = '';
    if (t.next && t.levelEndsIn != null) {
      const since = Date.now() + this.offset - this.S.now;
      const left = Math.max(0, t.levelEndsIn - (t.running ? since : 0));
      const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
      next = ` · next ${t.next[0]}/${t.next[1]} in <b>${mm}:${String(ss).padStart(2, '0')}</b>`;
    }
    if (t.mtt) {
      if (st === 'finished') return `${icon('trophy')} Tournament over · <a href="/m/${t.mtt}" data-tourney>See places</a>`;
      const nx = next ? next.replace(/ · next .* in /, ' · next in ') : '';
      return `${icon('trophy')} <b>${t.sb}/${t.bb}</b>${nx} · <b>${t.left}</b> left${t.tables > 1 ? '' : ' · final table'}${st === 'paused' ? ' · <b>paused</b>' : ''} · <a href="/m/${t.mtt}" data-tourney>Standings</a>`;
    }
    if (st === 'waiting') return this.S.table.settings.startWhen >= 2
      ? `${icon('trophy')} Tournament · starts by itself when ${Math.min(this.S.table.settings.startWhen, this.S.table.settings.maxSeats)} are seated`
      : `${icon('trophy')} Tournament · waiting for the host to start`;
    if (st === 'finished') return `${icon('trophy')} Tournament over · <a href="#" data-standings>See places</a>`;
    return `${icon('trophy')} Level <b>${t.level}</b> · blinds <b>${t.sb}/${t.bb}</b>${next} · <b>${t.left}</b> left${st === 'paused' ? ' · <b>paused</b>' : ''}`;
  },

  render() {
    const S = this.S;
    if (!S) return;
    let game = app.querySelector('.game');
    if (!game || !game.querySelector('#stage')) {
      app.innerHTML = `<div class="game">
        <div class="topbar">
          <button class="iconbtn" id="home" aria-label="Home">${icon('back')}</button>
          <div class="title" id="title"></div>
          <button class="btn small hidden" id="sitout"></button>
          <button class="fair-chip" id="fair">${icon('shield')}<span>Fair</span></button>
          <button class="iconbtn" id="cam" aria-label="Cameras">${icon('video')}</button>
          <button class="iconbtn" id="chat" aria-label="Chat">${icon('chat')}</button>
          <button class="iconbtn" id="menu" aria-label="Table menu">${icon('menu')}</button>
        </div>
        <div class="banner hidden" id="banner"></div>
        <div class="stage" id="stage"></div>
        <div class="actions" id="actions"></div>
      </div>`;
      game = app.querySelector('.game');
      game.querySelector('#home').onclick = () => go('/play');
      game.querySelector('#fair').onclick = () => this.fairSheet();
      game.querySelector('#sitout').onclick = () => this.toggleSitOut();
      game.querySelector('#chat').onclick = () => this.chatSheet();
      game.querySelector('#cam').onclick = () => { CAMS.setSound(CAMS.soundOn); this.camSheet(); };
      this.renderCamButton();
      game.querySelector('#menu').onclick = () => this.menuSheet();
      game.querySelector('#banner').addEventListener('click', (e) => {
        if (e.target.closest('[data-standings]')) { e.preventDefault(); this.standings(); }
        const a = e.target.closest('[data-tourney]');
        if (a) { e.preventDefault(); go(a.getAttribute('href')); }
      });
    }
    const st = S.table.settings;
    game.querySelector('#title').innerHTML = `<b>${esc(st.name)}</b><span>${S.table.id} · ${st.mode === 'mtt' ? `Table ${S.tourney?.tableNo || ''}` : st.mode === 'tourney' ? 'Tournament' : `${st.sb}/${st.bb}`}${S.table.watchers ? ` · ${S.table.watchers} watching` : ''}</span>`;
    const banner = game.querySelector('#banner');
    banner.classList.toggle('hidden', !S.tourney);
    if (S.tourney) banner.innerHTML = this.bannerHTML();
    const unread = S.chat.some((m) => m.at > UI.chatSeen && m.pid !== ME.pid);
    game.querySelector('#chat').innerHTML = icon('chat') + (unread ? '<span class="dot"></span>' : '');
    this.renderFairChip();
    this.renderSitOut();
    this.renderStage();
    this.renderActions();
    if (UI.sheet === 'chat') this.chatSheet(true);
    document.title = S.hand && S.hand.toAct === S.me.seat && S.hand.street !== 'done' ? '● Your turn · Abe’s Den' : `${st.name} · Abe’s Den`;
  },

  renderFairChip() {
    const el = app.querySelector('#fair');
    if (!el) return;
    const bad = [...FAIR.checks.values()].filter((c) => !c.ok).length;
    const good = FAIR.checks.size - bad;
    el.classList.toggle('warn', bad > 0);
    el.innerHTML = bad ? `${icon('warn')}<span>${bad} failed</span>` : `${icon('shield')}<span>${good ? `${good} checked` : 'Fair'}</span>`;
  },

  // Sit out lives in the top bar (wide screens) and the table menu, so the betting buttons never replace it.
  // In the middle of a hand it waits for the hand to end: sitting out at once would fold your cards.
  canSitOut() {
    const S = this.S;
    const seat = S.me.seat >= 0 ? S.table.seats[S.me.seat] : null;
    return !!seat && !seat.place && !(st().mode !== 'cash' && S.table.status === 'finished');
  },
  inMyHand() {
    const h = this.S.hand, me = h && h.players[this.S.me.seat];
    return !!me && h.street !== 'done' && !me.folded;
  },
  sitOutLabel() {
    if (this.S.table.seats[this.S.me.seat].away) return "I'm back";
    return UI.sitNext ? 'Sitting out next hand' : 'Sit out';
  },
  toggleSitOut() {
    if (!this.canSitOut()) return;
    const away = this.S.table.seats[this.S.me.seat].away;
    if (!away && this.inMyHand()) {
      UI.sitNext = !UI.sitNext;
      toast(UI.sitNext ? 'You will sit out after this hand' : 'You are staying in');
      return this.renderSitOut();
    }
    UI.sitNext = false;
    this.send({ t: 'away', on: !away });
  },
  renderSitOut() {
    const b = app.querySelector('#sitout');
    if (!b) return;
    const can = this.canSitOut();
    if (!can) UI.sitNext = false;
    if (UI.sitNext && !this.inMyHand()) { UI.sitNext = false; if (!this.S.table.seats[this.S.me.seat].away) this.send({ t: 'away', on: true }); }
    b.classList.toggle('hidden', !can);
    if (!can) return;
    b.classList.toggle('on', !!UI.sitNext);
    b.innerHTML = `${icon('coffee')} ${this.sitOutLabel()}`;
  },

  // ---------- the table drawing ----------
  renderStage() {
    const S = this.S;
    const stage = app.querySelector('#stage');
    stage.classList.toggle('story', UI.view === 'story');
    stage.classList.toggle('across', UI.view === 'across');
    if (UI.view === 'story') { UI.chips = this.chipSnap(); return this.renderStory(); }
    const fx = this.planChips();
    const n = S.table.seats.length;
    const mySeat = S.me.seat;
    const base = mySeat >= 0 ? mySeat : 0;
    const h = S.hand;
    const live = h && h.street !== 'done';
    // On a tall phone screen the felt fills the width, so seats hug it a little tighter at the sides.
    const tall = innerWidth < innerHeight;
    const betPos = (seat) => (seat === mySeat && !tall ? { x: 61, y: 80 } : pos(seat, 31, 30)); // mine sits beside my cards on a wide screen
    const pos = (seat, rx, ry) => {
      const a = Math.PI / 2 + ((seat - base + n) % n) * (2 * Math.PI / n);
      if (tall && rx === 50) rx = 42;
      return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a) };
    };
    const winners = new Set(h && h.result ? Object.keys(h.result.won).map(Number) : []);
    const winCards = new Set();
    if (h && h.result && !h.result.byFold) for (const s of winners) for (const c of h.result.hands[s]?.cards || []) winCards.add(c);
    const fresh = (key) => { if (UI.seen.has(key)) return ''; UI.seen.add(key); return 'fresh'; };

    let html = '<div class="felt">';
    const spn = st().sponsor;
    if (spn && S.tourney?.mtt) html += `<div class="watermark sponsor">${spn.hasLogo ? `<img src="/api/m/${S.tourney.mtt}/logo" alt="">` : ''}<span>${esc(spn.name)}</span></div>`;
    else html += '<div class="watermark">ABE’S DEN</div>';
    // center: board, pot, result or waiting text
    html += '<div class="center">';
    if (h) {
      html += '<div class="board">';
      for (let i = 0; i < 5; i++) {
        const c = h.board[i];
        html += c == null ? '<span class="c slot"></span>' : cardHTML(c, `${fresh(`${h.no}:b${i}:${c}`)} ${winCards.size && !winCards.has(c) ? 'dim' : ''} ${winCards.has(c) ? 'win' : ''}`).replace('<span class="c', `<span style="animation-delay:${Math.max(0, fx.boardAt - Date.now()) + (i < 3 ? i * 160 : 0)}ms" class="c`);
      }
      html += '</div>';
      if (live) {
        const turn = h.toAct === S.me.seat ? '<b>Your turn</b>' : `<b>${esc(h.names[h.toAct]?.name || '')}'s turn</b>`;
        html += `<div class="pot">${chipStack(h.pot - Object.values(h.players).reduce((a, p) => a + p.committed, 0), 6)}Pot ${fmt(h.pot)}</div><div class="whoseturn">${turn}</div><div class="ticker">${this.tickerText(h)}</div>`;
      }
      else if (h.result) html += `<div class="result">${this.resultText(h)}</div>`;
    }
    const waiting = this.waitingText();
    if (waiting) html += `<div class="waiting" id="nexthand">${waiting}</div>`;
    html += '</div>';

    // seats
    S.table.seats.forEach((s, i) => {
      const p = pos(i, 50, 49);
      if (!s) {
        const canSit = mySeat < 0 && st().mode !== 'mtt' && !(st().mode === 'tourney' && S.table.status !== 'waiting');
        if (canSit) html += `<button class="empty-seat" style="left:${p.x}%;top:${p.y}%" data-sit="${i}">Sit here</button>`;
        else html += `<div class="seat-dot" style="left:${p.x}%;top:${p.y}%" title="Empty seat"></div>`;
        return;
      }
      const hp = h && h.players[i];
      const inHand = hp && !hp.folded;
      const cls = ['seat'];
      if (s.me) cls.push('me');
      if (live && h.toAct === i) cls.push('turn');
      if (hp && hp.folded) cls.push('folded');
      if (s.away || !s.connected || (s.stack === 0 && !inHand)) cls.push('off');
      if (!live && winners.has(i)) cls.push('winner');
      let cards = '';
      if (hp) {
        const order = h.dealOrder ? h.dealOrder.indexOf(i) : 0;
        const delay = (k) => `style="animation-delay:${(k * (h.dealOrder?.length || 6) + order) * 70}ms"`;
        if (hp.hole) cards = hp.hole.map((c, k) => cardHTML(c, `${fresh(`${h.no}:h${i}:${k}:${c}`)} ${winCards.size && winners.has(i) && winCards.has(c) ? 'win' : ''}`).replace('<span class="c', `<span ${delay(k)} class="c`)).join('');
        else if (!hp.folded) cards = cardHTML(null, fresh(`${h.no}:h${i}:back`)).replace('<span class="c', `<span ${delay(0)} class="c`) + cardHTML(null, fresh(`${h.no}:h${i}:back2`)).replace('<span class="c', `<span ${delay(1)} class="c`);
      }
      let tagline = '', tg = '';
      if (s.place && st().mode !== 'cash') tagline = s.place === 1 ? 'Winner' : `Out · ${ordinal(s.place)}`;
      else if (hp && hp.allIn && live) tagline = 'All in';
      else if (hp && hp.folded && live) tagline = 'Folded';
      else if (s.away) tagline = 'Away';
      else if (!s.connected) tagline = 'Offline';
      else if (s.stack === 0 && !inHand && st().mode === 'cash') tagline = 'Needs chips';
      const last = live && h.last.slice().reverse().find((l) => l.seat === i && l.street === h.street);
      if (!tagline && last && ['check', 'call', 'bet', 'raise'].includes(last.type)) tg = last.type === 'check' || last.type === 'call' ? 'tg-call' : 'tg-raise';
      else if (tagline === 'Folded') tg = 'tg-fold';
      else if (tagline === 'All in') tg = 'tg-allin';
      if (!tagline && last && ['check', 'call', 'bet', 'raise'].includes(last.type)) tagline = last.type === 'check' ? 'Checked' : last.type === 'call' ? `Called ${fmt(last.amount)}` : last.type === 'bet' ? `Bet ${fmt(last.to)}` : `Raised to ${fmt(last.to)}`;
      let timer = '';
      if (live && h.toAct === i && h.deadline) {
        const total = st().turnSeconds * 1000;
        const left = Math.max(0, h.deadline - (Date.now() + this.offset));
        timer = `<div class="timer ${left < 6000 ? 'low' : ''}"><i data-left="${left}" style="transform:scaleX(${left / total})"></i></div>`;
      }
      const extra = [];
      if (!live && h && h.result) {
        if (h.result.won[i]) extra.push(`<div class="won">+${fmt(h.result.won[i])}</div>`);
        if (h.result.hands[i] && !h.result.byFold) extra.push(`<div class="handname">${esc(h.result.hands[i].name)}</div>`);
      }
      html += `<div class="${cls.join(' ')}" style="left:${p.x}%;top:${p.y}%" data-seat="${i}">
        <div class="cards">${cards}</div>
        <div class="plate" data-anchor><div class="nm">${esc(s.name)}${s.host ? ' ★' : ''}${s.bot ? ' <span class="bottag">bot</span>' : ''}</div><div class="st">${fmt(s.stack)}</div>${tagline ? `<div class="tagline ${tg}">${tagline}</div>` : ''}${timer}</div>
        ${extra.join('')}${s.me && hp && hp.hole && live && !hp.folded ? `<div class="myhand">${esc(myHandName(hp.hole, h.board))}</div>` : ''}</div>`;
      const b = betPos(i);
      html += `<i class="betspot" data-spot="${i}" style="left:${b.x}%;top:${b.y}%"></i>`;
      if (hp && live && hp.committed > 0) {
        const wait = (UI.betLand?.[i] || 0) - Date.now(); // chips still in the air: the pile shows up when they land
        html += `<div class="bet ${wait > 0 ? 'landing' : ''}" style="left:${b.x}%;top:${b.y}%${wait > 0 ? `;animation-delay:${wait}ms` : ''}">${chipStack(hp.committed, 5)}<span>${fmt(hp.committed)}</span></div>`;
      }
    });
    if (h) {
      const d = pos(h.button, 36, 37);
      const a = Math.PI / 2 + ((h.button - base + n) % n) * (2 * Math.PI / n) + (tall ? 0.62 : 0.35); // clear of the bigger cards
      html += `<div class="dealer" style="left:${50 + 34 * Math.cos(a)}%;top:${50 + 36 * Math.sin(a)}%" title="Dealer">D</div>`;
      void d;
    }
    if (S.table.notice) html += `<div class="notice">${esc(S.table.notice)}</div>`;
    html += '</div>';
    stage.innerHTML = html;

    // run the turn clock smoothly
    stage.querySelectorAll('.timer i').forEach((el) => {
      const left = Number(el.dataset.left);
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = `transform ${left}ms linear`; el.style.transform = 'scaleX(0)'; }));
    });
    stage.querySelectorAll('[data-sit]').forEach((b) => (b.onclick = () => this.sit(Number(b.dataset.sit))));
    this.wireView(stage);
    this.actionFx(h);
    this.flyChips(fx.moves);
    this.winFx(h, Math.max(0, fx.winAt - Date.now()));
    // chat bubbles over seats
    const recentChat = S.chat.filter((m) => Date.now() + this.offset - m.at < 5000 && !UI.popped.has(m.at + m.pid));
    for (const m of recentChat) {
      UI.popped.add(m.at + m.pid);
      const seatIdx = S.table.seats.findIndex((s) => s && s.name === m.name);
      if (seatIdx < 0) continue;
      const p = pos(seatIdx, 50, 49);
      const b = document.createElement('div');
      b.className = 'chatpop';
      b.style.left = `${p.x}%`; b.style.top = `calc(${p.y}% - 34px)`;
      b.textContent = m.text;
      stage.querySelector('.felt').appendChild(b);
      setTimeout(() => b.remove(), 4500);
    }
  },

  sponsorCard(sp, lead) {
    document.querySelector('.spcard')?.remove();
    const el = document.createElement('div');
    el.className = 'spcard';
    el.innerHTML = `${sp.hasLogo ? `<img src="/api/m/${this.S.tourney.mtt}/logo" alt="">` : ''}<div><div class="small">${esc(lead)}</div><div class="spn">${esc(sp.name)}</div>${sp.adText ? `<div class="spad">${esc(sp.adText)}</div>` : ''}</div>
      ${sp.url ? `<a class="btn small" href="${esc(sp.url)}" target="_blank" rel="noopener">Visit</a>` : ''}<button class="iconbtn" aria-label="Close">${icon('x')}</button>`;
    el.querySelector('button').onclick = () => el.remove();
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('bye'); setTimeout(() => el.remove(), 400); }, 9000);
  },

  wireView(root) {
    root.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => {
      UI.view = b.dataset.view;
      store.set('view', UI.view);
      UI.storyStick = true;
      this.renderStage();
      this.syncCams();
    }));
  },

  // ---------- Story view: the hand as a conversation, with a small map of the table on top ----------
  renderStory() {
    const S = this.S;
    const stage = app.querySelector('#stage');
    const h = S.hand;
    const live = h && h.street !== 'done';
    let feed = stage.querySelector('.feed');
    const stick = !feed || UI.storyStick || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
    const keepTop = feed ? feed.scrollTop : 0;

    // the map: the classic table, small, with whose turn it is
    const n = S.table.seats.length;
    const base = S.me.seat >= 0 ? S.me.seat : 0;
    const pos = (seat) => {
      const a = Math.PI / 2 + ((seat - base + n) % n) * (2 * Math.PI / n);
      return { x: 50 + 44 * Math.cos(a), y: 50 + 35 * Math.sin(a) };
    };
    let map = `<div class="map"><div class="mapfelt">`;
    map += `<div class="mapmid">${h ? `<div class="mboard">${[0, 1, 2, 3, 4].map((i) => (h.board[i] == null ? '<span class="c slot"></span>' : cardHTML(h.board[i]))).join('')}</div><div class="mpot">${live ? `Pot ${fmt(h.pot)}` : h.result ? 'Hand over' : ''}</div>` : ''}</div>`;
    S.table.seats.forEach((x, i) => {
      const p = pos(i);
      if (!x) {
        const canSit = S.me.seat < 0 && st().mode !== 'mtt' && !(st().mode === 'tourney' && S.table.status !== 'waiting');
        map += canSit ? `<button class="mempty sit" style="left:${p.x}%;top:${p.y}%" data-sit="${i}" aria-label="Sit here">+</button>` : `<div class="mempty" style="left:${p.x}%;top:${p.y}%"></div>`;
        return;
      }
      const hp = h && h.players[i];
      const cls = ['mseat'];
      if (live && h.toAct === i) cls.push('turn');
      if (hp && hp.folded) cls.push('folded');
      if (x.me) cls.push('me');
      if (!hp && h) cls.push('out');
      if (h && !live && h.result && h.result.won[i]) cls.push('winner');
      map += `<div class="${cls.join(' ')}" style="left:${p.x}%;top:${p.y}%" data-seat="${i}"><div class="mdot" data-anchor style="--c:${seatColor(i)}">${esc(initials(x.name))}</div><div class="mst">${fmt(x.stack)}</div>${h && h.button === i ? '<span class="md">D</span>' : ''}</div>`;
    });
    map += `</div><button class="viewchip" data-view="table">${icon('users')} Table view</button></div>`;

    // the feed: earlier hands, then this one
    let items = '';
    for (const old of UI.hist.filter((x) => !h || x.no !== h.no).slice(-4)) items += this.storyHand(old, old.mySeat, false);
    if (h) items += this.storyHand(h, S.me.seat, true);
    else items += `<div class="sys">${this.waitingText() || 'Waiting for the first hand…'}</div>`;
    if (h && !live) {
      const w = this.waitingText();
      if (w) items += `<div class="sys" id="nexthand">${w}</div>`;
    }

    // my corner: my cards, what I have, and the price
    let mine = '';
    const me = S.me.seat >= 0 ? S.table.seats[S.me.seat] : null;
    if (me) {
      const hp = h && h.players[S.me.seat];
      const L = S.legal;
      const cards = hp && hp.hole ? hp.hole.map((c) => cardHTML(c)).join('') : '<span class="muted small">No cards this hand</span>';
      const what = hp && hp.hole && !hp.folded ? myHandName(hp.hole, h.board) : hp && hp.folded ? 'You folded' : '';
      const price = live && L ? (L.toCall ? `To call <b>${fmt(L.toCall)}</b>` : 'You can check') + ` · pot <b>${fmt(L.pot)}</b>` : live && hp && !hp.folded ? `Pot <b>${fmt(h.pot)}</b>` : '';
      mine = `<div class="mine"><div class="mcards">${cards}</div><div class="minfo"><b>${esc(what)}</b><span>${price || `Stack ${fmt(me.stack)}`}</span></div><div class="mstack">${fmt(me.stack)}<small>chips</small></div></div>`;
    }
    stage.innerHTML = `${map}<div class="feed">${items}</div>${mine}`;
    feed = stage.querySelector('.feed');
    if (stick) feed.scrollTop = feed.scrollHeight; else feed.scrollTop = keepTop;
    UI.storyStick = false;
    feed.querySelectorAll('.timer i').forEach((el) => {
      const left = Number(el.dataset.left);
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = `transform ${left}ms linear`; el.style.transform = 'scaleX(0)'; }));
    });
    this.wireView(stage);
    stage.querySelectorAll('[data-sit]').forEach((b) => (b.onclick = () => this.sit(Number(b.dataset.sit))));
    UI.logSeen = h ? { no: h.no, len: h.logLen } : null; // the feed already shows every move
  },

  // One hand as lines of a conversation.
  storyHand(h, mySeat, current) {
    const name = (s) => esc(h.names[s]?.name || 'Seat ' + (Number(s) + 1));
    const av = (s) => `<span class="av" style="--c:${seatColor(Number(s))}">${esc(initials(h.names[s]?.name || '?'))}</span>`;
    let out = `<div class="hhead"><span>Hand ${h.no}</span><span>${name(h.button)} deals · blinds ${fmt(h.blinds?.sb)}/${fmt(h.blinds?.bb)}</span></div>`;
    const committed = {};
    let pot = 0, shownMine = false;
    const myHole = h.players[mySeat]?.hole;
    for (const l of h.log || []) {
      if (l.type === 'sb' || l.type === 'bb') {
        committed[l.seat] = l.amount;
        out += `<div class="sys">${name(l.seat)} posts the ${l.type === 'sb' ? 'small' : 'big'} blind, ${fmt(l.amount)}</div>`;
        continue;
      }
      if (!shownMine && myHole) {
        shownMine = true;
        out += `<div class="line me"><div class="bubble cards-b"><span class="lbl">Your cards</span>${myHole.map((c) => cardHTML(c)).join('')}</div></div>`;
      }
      if (l.type === 'deal') {
        pot += Object.values(committed).reduce((a, b) => a + b, 0);
        for (const k in committed) delete committed[k];
        const street = l.street === 'flop' ? 'The flop' : l.street === 'turn' ? 'The turn' : 'The river';
        const fresh = l.street === 'flop' ? l.board : l.board.slice(-1);
        out += `<div class="street"><span class="sname">${street}</span><span class="sboard">${l.board.map((c) => cardHTML(c, fresh.includes(c) ? '' : 'old')).join('')}</span><span class="spot">pot ${fmt(pot)}</span></div>`;
        continue;
      }
      if (l.type === 'call') committed[l.seat] = (committed[l.seat] || 0) + l.amount;
      if (l.type === 'bet' || l.type === 'raise') committed[l.seat] = l.to;
      const kind = l.type === 'fold' ? 'fold' : l.type === 'bet' || l.type === 'raise' ? 'raise' : 'call';
      const mine = Number(l.seat) === mySeat;
      out += `<div class="line ${mine ? 'me' : ''}">${mine ? '' : av(l.seat)}<div class="bubble ${kind}">${mine ? '' : `<span class="who">${name(l.seat)}</span>`}${actionWords(l)}</div></div>`;
    }
    if (!shownMine && myHole) out += `<div class="line me"><div class="bubble cards-b"><span class="lbl">Your cards</span>${myHole.map((c) => cardHTML(c)).join('')}</div></div>`;
    if (h.result) {
      if (!h.result.byFold) {
        for (const s of Object.keys(h.result.hands || {})) {
          const hole = h.players[s]?.hole;
          if (!hole) continue;
          out += `<div class="line show">${av(s)}<div class="bubble"><span class="who">${name(s)} shows</span>${hole.map((c) => cardHTML(c)).join('')}<span class="hn">${esc(h.result.hands[s].name)}</span></div></div>`;
        }
      }
      out += `<div class="won">${icon('trophy')} ${this.resultText(h)}</div>`;
    } else if (current && h.street !== 'done' && h.toAct != null) {
      const S = this.S;
      const mineTurn = h.toAct === mySeat;
      const left = h.deadline ? Math.max(0, h.deadline - (Date.now() + this.offset)) : 0;
      const total = st().turnSeconds * 1000;
      out += `<div class="line thinking ${mineTurn ? 'me' : ''}">${mineTurn ? '' : av(h.toAct)}<div class="bubble">${mineTurn ? '<b>Your turn</b>' : `<span class="who">${name(h.toAct)}</span>is thinking<span class="dots"><i></i><i></i><i></i></span>`}<div class="timer ${left < 6000 ? 'low' : ''}"><i data-left="${left}" style="transform:scaleX(${Math.min(1, left / total)})"></i></div></div></div>`;
      void S;
    }
    return `<div class="hand ${current ? 'cur' : 'old'}">${out}</div>`;
  },

  // Plain words for the last few moves of this betting round, in order.
  tickerText(h) {
    const name = (s) => esc(h.names[s]?.name || 'Seat ' + (Number(s) + 1));
    const moves = h.last.filter((l) => ['fold', 'check', 'call', 'bet', 'raise'].includes(l.type) && l.street === h.street).slice(-3);
    if (!moves.length) return h.street === 'preflop' ? '' : `${h.street[0].toUpperCase() + h.street.slice(1)} is out`;
    return moves.map((l) => `${name(l.seat)} ${actionWords(l).toLowerCase()}`).join(' · ');
  },

  // New moves since the last update: a label pops over each player, one after another,
  // and folded cards slide into the middle. Drawn on a layer that survives re-renders.
  actionFx(h) {
    let layer = document.querySelector('.fxlayer');
    if (!layer) { layer = document.createElement('div'); layer.className = 'fxlayer'; document.body.appendChild(layer); }
    if (!h) return;
    // A new street: say so, big, over the board ("The flop"), so the cards sliding in have a name.
    const sk = `${h.no}:${h.street}`;
    if (UI.streetSeen && UI.streetSeen !== sk && ['flop', 'turn', 'river'].includes(h.street)) {
      const b = document.querySelector('#stage .board')?.getBoundingClientRect();
      if (b && b.width) {
        const sp = document.createElement('div');
        sp.className = 'streetpop';
        sp.textContent = `The ${h.street}`;
        sp.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top - 4}px`;
        layer.appendChild(sp);
        setTimeout(() => sp.remove(), 2600);
      }
    }
    UI.streetSeen = sk;
    const seen = UI.logSeen && UI.logSeen.no === h.no ? UI.logSeen.len : null;
    UI.logSeen = { no: h.no, len: h.logLen };
    if (seen == null || h.logLen <= seen) return;
    const fresh = h.last.slice(-Math.min(h.logLen - seen, h.last.length)).filter((l) => ['fold', 'check', 'call', 'bet', 'raise'].includes(l.type));
    const felt = document.querySelector('#stage .felt')?.getBoundingClientRect();
    fresh.forEach((l, k) => {
      const plate = document.querySelector(`#stage .seat[data-seat="${l.seat}"] .plate`);
      if (!plate) return;
      const r = plate.getBoundingClientRect();
      const delay = k * 420;
      const pop = document.createElement('div');
      pop.className = `actpop ${l.type === 'fold' ? 'fold' : l.type === 'bet' || l.type === 'raise' ? 'raise' : 'call'}`;
      pop.textContent = actionWords(l);
      pop.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top - 6}px;animation-delay:${delay}ms`;
      layer.appendChild(pop);
      setTimeout(() => pop.remove(), 3200 + delay);
      if (l.type === 'fold' && felt) {
        for (let c = 0; c < 2; c++) {
          const card = document.createElement('div');
          card.className = 'muck';
          card.style.cssText = `left:${r.left + r.width / 2 - 14 + c * 6}px;top:${r.top - 30}px;animation-delay:${delay}ms;--dx:${felt.left + felt.width / 2 - r.left - r.width / 2}px;--dy:${felt.top + felt.height / 2 - r.top + 30}px`;
          layer.appendChild(card);
          setTimeout(() => card.remove(), 900 + delay);
        }
      }
    });
  },

  // ---------- chips on the move: player -> their bet -> the pot -> the winner ----------
  chipSnap() {
    const h = this.S.hand;
    return { table: this.S.table.id, no: h ? h.no : 0, len: h ? h.log.length : 0, bets: h ? Object.fromEntries(Object.entries(h.players).map(([k, p]) => [k, p.committed])) : {} };
  },

  // What moved since the last update, read from the hand's public log. Nothing is replayed when you first open a
  // table, come back to the tab, or ask your device for less motion.
  planChips() {
    const h = this.S.hand, was = UI.chips, now = Date.now();
    const plan = { moves: [], boardAt: 0, winAt: 0 };
    UI.chips = this.chipSnap();
    const same = was && h && was.table === this.S.table.id && was.no === h.no;
    if (!same) UI.betLand = {};
    if (same) { plan.boardAt = UI.boardAt || 0; } else UI.boardAt = 0;
    if (!h || !was || was.table !== this.S.table.id || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return plan;
    const bets = same ? { ...was.bets } : {};
    let t = 0;
    const gather = () => {
      const from = Object.entries(bets).filter(([, v]) => v > 0);
      if (!from.length) return;
      for (const [seat, amount] of from) { plan.moves.push({ kind: 'toPot', seat, amount, at: t }); bets[seat] = 0; }
      t += CHIP_MS + 120;
    };
    for (const l of h.log.slice(same ? was.len : 0)) {
      if (l.type === 'deal') { gather(); if (!plan.dealt) { plan.dealt = true; plan.boardAt = UI.boardAt = now + t; } continue; }
      const add = l.to != null ? l.to - (bets[l.seat] || 0) : l.amount || 0;
      if (!(add > 0)) continue;
      plan.moves.push({ kind: 'bet', seat: l.seat, amount: add, at: t });
      bets[l.seat] = (bets[l.seat] || 0) + add;
      UI.betLand[l.seat] = now + t + CHIP_MS - 60;
      t += ['sb', 'bb'].includes(l.type) ? 150 : CHIP_MS;
    }
    if (h.street === 'done' && h.result) { gather(); plan.winAt = now + t; }
    return plan;
  },

  flyChips(moves) {
    const layer = document.querySelector('.fxlayer');
    if (!layer || !moves.length) return;
    const mid = (el) => { const r = el?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    for (const m of moves) {
      const spot = mid(document.querySelector(`#stage [data-spot="${m.seat}"]`));
      const plate = mid(document.querySelector(`#stage .seat[data-seat="${m.seat}"] .plate`));
      const pot = this.potXY();
      const [a, b] = m.kind === 'bet' ? [plate, spot] : [spot, pot];
      if (a && b) this.tossChips(layer, a, b, m.amount, m.at, m.kind);
    }
  },

  potXY() {
    const r = (document.querySelector('#stage .pot') || document.querySelector('#stage .result') || document.querySelector('#stage .felt'))?.getBoundingClientRect();
    return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },

  tossChips(layer, a, b, amount, at, kind) {
    chipColours(amount, kind === 'win' ? 12 : 7).forEach((colour, i) => {
      const c = document.createElement('i');
      c.className = `flychip ${colour}`;
      c.dataset.fly = kind;
      const jx = (Math.random() - 0.5) * 18, jy = (Math.random() - 0.5) * 10;
      c.style.left = `${a.x}px`; c.style.top = `${a.y}px`;
      layer.appendChild(c);
      const dx = b.x - a.x, dy = b.y - a.y, lift = Math.min(46, Math.hypot(dx, dy) * 0.16);
      const move = c.animate([
        { transform: 'translate(0, 0) scale(.75)', opacity: 0 },
        { transform: `translate(${dx * 0.08}px, ${dy * 0.08 - lift * 0.4}px) scale(1.05)`, opacity: 1, offset: 0.1 },
        { transform: `translate(${dx * 0.5 + jx}px, ${dy * 0.5 - lift + jy}px) scale(1.2)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx + jx * 0.5}px, ${dy + jy * 0.5}px) scale(1)`, opacity: 1, offset: 0.93 },
        { transform: `translate(${dx}px, ${dy}px) scale(.95)`, opacity: 0 },
      ], { duration: kind === 'win' ? CHIP_MS * 1.5 : CHIP_MS, delay: at + i * (kind === 'win' ? 55 : 28), easing: 'cubic-bezier(.35,0,.25,1)', fill: 'both' });
      move.onfinish = move.oncancel = () => c.remove();
    });
  },

  // A hand just ended: slide chips from the middle of the table to each winner, and pop up what they won.
  winFx(h, wait = 0) {
    if (!h || !h.result || UI.wonShown === `${this.S.table.id}:${h.no}`) return;
    UI.wonShown = `${this.S.table.id}:${h.no}`;
    const layer = document.querySelector('.fxlayer');
    const from = this.potXY();
    if (!layer || !from) return;
    Object.entries(h.result.won).forEach(([seat, amount], w) => {
      const plate = document.querySelector(`#stage .seat[data-seat="${seat}"] .plate`);
      if (!plate || !(amount > 0)) return;
      const r = plate.getBoundingClientRect();
      const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
      const at = wait + w * 250;
      if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.tossChips(layer, from, { x: tx, y: ty }, amount, at, 'win');
      const pop = document.createElement('div');
      pop.className = 'winpop';
      pop.textContent = `${Number(seat) === this.S.me.seat ? 'You win' : (h.names?.[seat]?.name || 'Wins')} +${fmt(amount)}`;
      pop.style.cssText = `left:${tx}px;top:${r.top - 6}px;animation-delay:${at + CHIP_MS}ms`;
      layer.appendChild(pop);
      setTimeout(() => pop.remove(), 3400 + at);
    });
  },

  waitingText() {
    const S = this.S;
    const h = S.hand;
    if (h && h.street !== 'done') return '';
    if (S.table.status === 'paused') return 'Paused by the host';
    if (st().mode === 'mtt' && S.table.status !== 'finished' && !S.pending) {
      const ready = S.table.seats.filter((s) => s && s.stack > 0).length;
      if (ready < 2) return 'Waiting for players from other tables…';
    }
    if (S.table.status === 'finished') return '';
    if (S.table.status === 'waiting') {
      const n = S.table.seats.filter(Boolean).length;
      const want = Math.min(st().startWhen || 0, S.table.seats.length);
      if (want >= 2) return `${n} of ${want} seated. It starts by itself when ${want} are in${S.me.host ? ', or start it now from the bar below' : ''}.`;
      return S.me.host ? `${n} seated. Start the tournament from the bar below when everyone is in.` : `${n} seated. Waiting for the host to start.`;
    }
    if (S.pending) return this.nextHandText();
    const ready = S.table.seats.filter((s) => s && s.stack > 0 && !s.away).length;
    if (ready < 2) return h ? 'Waiting for another player…' : `Waiting for players. Share the code <b>${S.table.id}</b>${S.me.host ? ', or add a bot' : ''}.`;
    return '';
  },

  resultText(h) {
    const r = h.result;
    const name = (s) => esc(h.names[s]?.name || 'Seat ' + (Number(s) + 1));
    const lines = [];
    r.pots.forEach((p, i) => {
      if (p.returned) return;
      const who = p.winners.map(name).join(' and ');
      const label = r.pots.filter((x) => !x.returned).length > 1 ? (i === 0 ? 'the main pot' : 'a side pot') : fmt(p.amount);
      const hand = !r.byFold && r.hands[p.winners[0]] ? ` with ${esc(r.hands[p.winners[0]].name.toLowerCase())}` : '';
      lines.push(`${who} ${p.winners.length > 1 ? 'split' : 'wins'} ${label}${hand}`);
    });
    return lines.join('<br>');
  },

  // ---------- the bar at the bottom ----------
  renderActions() {
    const S = this.S;
    const el = app.querySelector('#actions');
    const h = S.hand;
    const L = S.legal;
    const seat = S.me.seat >= 0 ? S.table.seats[S.me.seat] : null;
    const myTurn = h && h.street !== 'done' && h.toAct === S.me.seat && L;
    const mode = st().mode;

    if (myTurn) {
      const allInCall = L.toCall > 0 && L.toCall >= seat.stack;
      if (UI.raiseOpen) UI.raiseTo = Math.min(L.maxTo, Math.max(L.minTo, UI.raiseTo || L.minTo));
      const potTo = (f) => Math.min(L.maxTo, Math.max(L.minTo, Math.round(L.currentBet + f * (L.pot + L.toCall))));
      const presets = [['Min', L.minTo], ['½ pot', potTo(0.5)], ['¾ pot', potTo(0.75)], ['Pot', potTo(1)], ['All in', L.maxTo]];
      el.innerHTML = `
        ${UI.raiseOpen ? `<div class="raisebox">
          <button class="rbx" data-rclose aria-label="Close">${icon('x')}</button>
          <input class="amt" id="amt" inputmode="numeric" value="${UI.raiseTo}" aria-label="Amount">
          <input type="range" min="${L.minTo}" max="${L.maxTo}" step="${Math.max(1, Math.floor(st().bb / 2))}" value="${UI.raiseTo}" id="slider">
          <div class="presets">${presets.slice().reverse().map(([lab, v]) => `<button data-to="${v}" class="${UI.raiseTo === v ? 'on' : ''}">${lab}</button>`).join('')}</div></div>` : ''}
        <div class="main">
          <button class="btn fold" data-a="fold">Fold</button>
          <button class="btn call" data-a="${L.canCheck ? 'check' : 'call'}">${L.canCheck ? 'Check' : `Call ${fmt(L.toCall)}${allInCall ? ' (all in)' : ''}`}</button>
          <button class="btn raise" data-a="raise" ${L.canRaise ? '' : 'disabled'}>${UI.raiseOpen ? `${UI.raiseTo >= L.maxTo ? 'All in' : (L.currentBet ? 'Raise to' : 'Bet')} ${fmt(UI.raiseTo)}` : (L.currentBet ? 'Raise' : 'Bet')}</button>
        </div>`;
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'raise' && !UI.raiseOpen) { UI.raiseOpen = true; UI.raiseTo = L.minTo; return this.renderActions(); }
        if (a === 'fold' && L.canCheck && !confirm('You can check for free. Fold anyway?')) return;
        this.send(a === 'raise' ? { t: 'act', type: 'raise', to: UI.raiseTo } : { t: 'act', type: a });
        UI.raiseOpen = false;
      }));
      el.querySelectorAll('[data-to]').forEach((b) => (b.onclick = () => { UI.raiseTo = Number(b.dataset.to); this.renderActions(); }));
      const rc = el.querySelector('[data-rclose]'); if (rc) rc.onclick = () => { UI.raiseOpen = false; this.renderActions(); };
      const slider = el.querySelector('#slider');
      const amt = el.querySelector('#amt');
      const raiseBtn = el.querySelector('[data-a="raise"]');
      const label = () => { raiseBtn.textContent = `${UI.raiseTo >= L.maxTo ? 'All in' : (L.currentBet ? 'Raise to' : 'Bet')} ${fmt(UI.raiseTo)}`; };
      if (slider) {
        slider.oninput = () => { UI.raiseTo = Number(slider.value); if (UI.raiseTo > L.maxTo - Number(slider.step)) UI.raiseTo = L.maxTo; amt.value = UI.raiseTo; label(); };
        amt.onchange = () => { const v = Math.floor(Number(amt.value)); UI.raiseTo = Math.min(L.maxTo, Math.max(L.minTo, Number.isFinite(v) ? v : L.minTo)); this.renderActions(); };
      }
      return;
    }

    // Not my turn.
    const parts = [];
    if (!seat) {
      if (S.me.out) parts.push(`<span>You finished <b>${ordinal(S.me.out)}</b>.${st().sponsor?.offer ? ` <b>${esc(st().sponsor.name)}</b> has an offer for you.` : ''}</span><a class="btn primary" href="/m/${S.tourney.mtt}" data-go>${icon('trophy')} ${st().sponsor?.offer ? 'See it' : 'Standings'}</a>`);
      else if (mode === 'mtt') parts.push(`<span>You are watching this table.</span>${S.tourney ? `<a class="btn" href="/m/${S.tourney.mtt}" data-go>${icon('trophy')} Tournament</a>` : ''}`);
      else if (mode === 'tourney' && S.table.status !== 'waiting') parts.push('<span>You are watching this tournament.</span>');
      else parts.push(`<span>Tap <b>Sit here</b> on an empty seat to play.</span>`);
    } else {
      const inLive = h && h.street !== 'done' && h.players[S.me.seat] && !h.players[S.me.seat].folded && !h.players[S.me.seat].allIn;
      if (inLive) {
        el.innerHTML = `<div class="pre">
          <label><input type="checkbox" data-pre="checkfold" ${UI.pre === 'checkfold' ? 'checked' : ''}> Check / fold</label>
          <label><input type="checkbox" data-pre="call" ${UI.pre === 'call' ? 'checked' : ''}> Call any</label></div>`;
        el.querySelectorAll('[data-pre]').forEach((c) => (c.onchange = () => { UI.pre = c.checked ? c.dataset.pre : null; this.renderActions(); }));
        return;
      }
      if (mode === 'cash' && seat.stack === 0 && !(h && h.street !== 'done' && h.players[S.me.seat])) parts.push(`<button class="btn primary" data-do="rebuy">Buy back in · ${fmt(st().startStack)}</button>`);
      const lonely = S.table.seats.filter((x) => x && x.stack > 0).length < 2 || (mode === 'tourney' && S.table.status === 'waiting');
      if (S.me.host && lonely && mode !== 'mtt' && S.table.seats.some((x) => !x)) parts.push(`<button class="btn" data-do="addbot">${icon('bot')} Add a bot</button>`);
      if (S.me.host && mode === 'tourney' && S.table.status === 'waiting') parts.push(`<button class="btn primary" data-do="start">${icon('play')} Start tournament</button>`);
      if (S.me.host && mode === 'tourney' && S.table.status === 'finished') parts.push(`<button class="btn primary" data-do="reset">${icon('refresh')} Play again</button>`);
      if (seat.away) parts.push(`<button class="btn primary" data-do="back">I'm back</button>`);
      else if (!(mode !== 'cash' && S.table.status === 'finished') && !seat.place) parts.push(`<button class="btn sitlow" data-do="away">${icon('coffee')} Sit out</button>`);
      if (mode === 'mtt') parts.push(`<a class="btn ghost" href="/m/${S.tourney.mtt}" data-go>${icon('trophy')} Standings</a>`);
      else if (!(mode === 'tourney' && (S.table.status === 'running' || S.table.status === 'paused') && seat.stack > 0)) parts.push(`<button class="btn ghost" data-do="stand">${icon('out')} Leave seat</button>`);
    }
    el.innerHTML = `<div class="idle">${parts.join('')}</div>`;
    el.querySelectorAll('[data-go]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
    el.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => {
      const d = b.dataset.do;
      if (d === 'rebuy') this.send({ t: 'rebuy' });
      if (d === 'addbot') this.send({ t: 'addbot' });
      if (d === 'start') this.send({ t: 'start' });
      if (d === 'reset') { if (confirm('Start a new tournament with the same players?')) this.send({ t: 'reset' }); }
      if (d === 'away') this.send({ t: 'away', on: true });
      if (d === 'back') this.send({ t: 'away', on: false });
      if (d === 'stand') this.send({ t: 'stand' });
    }));
  },

  sit(seat) {
    const name = getName();
    if (name) return this.send({ t: 'sit', seat, name });
    sheet('Your name', `<form id="nf"><label class="field"><span>What should the table call you?</span>
      <input class="input" id="nm" maxlength="20" autocomplete="nickname" required></label>
      <button class="btn primary" style="width:100%">Sit down</button></form>`, (el) => {
      const input = el.querySelector('#nm');
      setTimeout(() => input.focus(), 50);
      el.querySelector('#nf').onsubmit = async (e) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        const r = await setName(input.value);
        if (r.error) { toast(r.error); if (r.suggest) input.value = r.suggest; return; }
        closeSheet();
        this.send({ t: 'sit', seat, name: getName() });
      };
    });
  },

  // ---------- sheets ----------
  chatSheet(refresh) {
    const S = this.S;
    UI.chatSeen = Date.now() + this.offset;
    const list = S.chat.map((m) => `<div class="m"><b>${esc(m.name)}</b>${esc(m.text)}</div>`).join('') || '<div class="empty">No messages yet. Say hi.</div>';
    if (refresh) {
      const log = document.querySelector('.chatlog');
      if (log) { log.innerHTML = list; log.scrollTop = log.scrollHeight; }
      return;
    }
    sheet('Table chat', `<div class="chatlog">${list}</div>
      <form class="row" id="cf"><input class="input" id="msg" maxlength="200" placeholder="Message" autocomplete="off"><button class="btn primary">Send</button></form>`, (el) => {
      UI.sheet = 'chat';
      const log = el.querySelector('.chatlog');
      log.scrollTop = log.scrollHeight;
      el.querySelector('#cf').onsubmit = (e) => {
        e.preventDefault();
        const input = el.querySelector('#msg');
        if (!input.value.trim()) return;
        this.send({ t: 'chat', text: input.value, name: getName() });
        input.value = '';
      };
    });
    this.render();
  },

  menuSheet() {
    const S = this.S;
    const s = st();
    const host = S.me.host;
    const rows = [
      ['Game', s.mode === 'mtt' ? `Big tournament, blinds up every ${s.levelMinutes} min` : s.mode === 'tourney' ? `Tournament, blinds up every ${s.levelMinutes} min` : `Cash game, blinds ${s.sb}/${s.bb}`],
      ['Starting chips', fmt(s.startStack)],
      ['Time to act', `${s.turnSeconds} seconds`],
      ['Shuffle proofs open', s.proofs === 'hand' ? 'after every hand' : 'when the game ends'],
      ['Listed publicly', s.public ? 'yes' : 'no'],
    ];
    const mtt = S.tourney && S.tourney.mtt;
    let html = mtt ? `<button class="btn primary" id="share" style="width:100%;margin-bottom:14px">${icon('trophy')} Tournament standings</button>`
      : `<button class="btn primary" id="share" style="width:100%;margin-bottom:14px">${icon('share')} Invite friends · code ${S.table.id}</button>`;
    if (this.canSitOut()) html += `<button class="btn" id="msit" style="width:100%;margin-bottom:14px">${icon('coffee')} ${this.sitOutLabel()}</button>`;
    html += rows.map(([a, b]) => `<div class="list-item"><span class="muted">${a}</span><b>${esc(b)}</b></div>`).join('');
    html += `<a class="list-item" href="/tv/${S.tourney?.mtt || S.table.id}" target="_blank"><span>${icon('tv')} Show on a TV</span><span class="small muted">big screen for the room</span></a>`;
    html += `<label class="toggle list-item"><span><b>Four-colour cards</b><small>Diamonds blue, clubs green: easier to tell apart at a glance.</small></span><input type="checkbox" class="switch" id="four" ${store.get('four', false) ? 'checked' : ''}></label>`;
    html += `<div class="list-item"><span class="muted">Screen</span><span class="seg" style="margin:0"><button type="button" data-view="table" class="${UI.view === 'table' ? 'on' : ''}">Table</button><button type="button" data-view="across" class="${UI.view === 'across' ? 'on' : ''}">Seated</button><button type="button" data-view="story" class="${UI.view === 'story' ? 'on' : ''}">Story</button></span></div>`;
    if (S.tourney && !mtt) html += `<button class="btn" id="places" style="width:100%;margin-top:12px">${icon('trophy')} Places so far</button>`;
    if (S.table.seats.some((x) => x && x.buyIns > 1) || s.mode === 'cash') {
      html += `<h3 style="margin:18px 0 6px;font-size:15px">Who's up, who's down</h3>`;
      html += S.table.seats.filter(Boolean).map((x) => {
        const net = x.stack - x.buyIns * s.startStack;
        return `<div class="list-item"><span>${esc(x.name)} <span class="small muted">${x.buyIns > 1 ? `${x.buyIns} buy-ins` : ''}</span></span><b style="color:${net >= 0 ? 'var(--accent-2)' : 'var(--danger)'}">${net >= 0 ? '+' : ''}${fmt(net)}</b></div>`;
      }).join('');
    }
    if (host) {
      html += `<h3 style="margin:18px 0 8px;font-size:15px">Host controls</h3><div class="row wrap">`;
      if (S.table.status === 'running') html += `<button class="btn" data-h="pause">${icon('pause')} Pause after this hand</button>`;
      if (S.table.status === 'paused') html += `<button class="btn primary" data-h="start">${icon('play')} Resume</button>`;
      if (s.mode === 'cash') html += `<button class="btn" data-h="blinds">Change blinds</button>`;
      if (S.proofs.sealed) html += `<button class="btn" data-h="reveal">${icon('lock')} Open proofs now</button>`;
      if (!S.tourney?.mtt && S.table.seats.some((x) => !x) && (s.mode === 'cash' || S.table.status === 'waiting')) html += `<button class="btn" data-h="addbot">${icon('bot')} Add a bot</button>`;
      html += `<button class="btn" data-h="reset">${icon('refresh')} ${s.mode === 'tourney' ? 'New tournament' : 'Reset everyone\'s chips'}</button>`;
      html += '</div>';
      const others = S.table.seats.map((x, i) => [x, i]).filter(([x]) => x && !x.host);
      if (others.length) html += `<div class="small muted" style="margin:14px 0 4px">Remove a player (they are folded if in a hand)</div>` + others.map(([x, i]) => `<div class="list-item"><span>${esc(x.name)}</span><button class="btn small" data-kick="${i}">Remove</button></div>`).join('');
    }
    sheet(s.name, html, (el) => {
      el.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => closeSheet()));
      this.wireView(el);
      el.querySelector('#share').onclick = () => (mtt ? go(`/m/${mtt}`) : shareLink(S.table.id, s.name));
      el.querySelector('#places')?.addEventListener('click', () => this.standings());
      const ms = el.querySelector('#msit'); if (ms) ms.onclick = () => { closeSheet(); this.toggleSitOut(); };
      el.querySelector('#four').onchange = (e) => { store.set('four', e.target.checked); document.body.classList.toggle('four', e.target.checked); };
      el.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => {
        const a = b.dataset.h;
        if (a === 'blinds') {
          const v = prompt('New big blind (small blind is half)', String(s.bb));
          if (v) this.send({ t: 'blinds', bb: Number(v) });
        } else if (a === 'reveal') {
          if (confirm('Open every sealed proof now? Anyone can then see the folded cards of those hands.')) this.send({ t: 'reveal' });
        } else if (a === 'reset') {
          if (confirm(s.mode === 'tourney' ? 'Start a new tournament with the same players?' : 'Give everyone a fresh starting stack and clear the buy-ins?')) this.send({ t: 'reset' });
        } else this.send({ t: a });
        closeSheet();
      }));
      el.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => { this.send({ t: 'kick', seat: Number(b.dataset.kick) }); closeSheet(); }));
    });
  },

  standings() {
    const S = this.S;
    if (!S.tourney) return;
    if (S.tourney.mtt) return go(`/m/${S.tourney.mtt}`);
    const places = S.tourney.places;
    const alive = S.table.seats.filter((x) => x && x.stack > 0 && !x.place).sort((a, b) => b.stack - a.stack);
    let html = '<div class="standings">';
    html += alive.map((x) => `<div class="list-item"><span><b>·</b>${esc(x.name)}</span><span class="muted">${fmt(x.stack)} chips</span></div>`).join('');
    html += places.map((p) => `<div class="list-item"><span><b>${ordinal(p.place)}</b>${esc(p.name)}</span>${p.place === 1 ? `<span class="pill amber">${icon('trophy')} Winner</span>` : ''}</div>`).join('');
    html += '</div>';
    sheet(S.table.status === 'finished' ? 'Final places' : 'Places so far', html);
  },

  fairSheet() {
    const S = this.S;
    const h = S.hand;
    const checks = [...FAIR.checks.entries()].sort((a, b) => b[0] - a[0]);
    let html = '';
    if (h && h.street !== 'done') {
      html += `<div class="check"><span class="ok">✓</span><span>The deck was locked in before the deal. Its fingerprint:<br><span class="mono">${h.commit}</span></span></div>`;
      html += `<div class="check"><span class="${h.drandOk ? 'ok' : 'no'}">${h.drandOk ? '✓' : '!'}</span><span>${h.drandOk ? `Mixed with public random number <b>drand round ${h.drandRound}</b>, published after the lock.` : 'drand could not be reached for this hand, so its number was not mixed in.'}</span></div>`;
      if (S.me.seat >= 0 && h.players[S.me.seat]) html += `<div class="check"><span class="${h.mySeedIn ? 'ok' : 'no'}">${h.mySeedIn ? '✓' : '·'}</span><span>${h.mySeedIn ? 'Your phone\'s own random number was mixed into this shuffle.' : 'Your phone\'s number arrived too late for this hand.'}</span></div>`;
    } else if (S.pending) {
      html += `<div class="check"><span class="ok">✓</span><span>Next hand's deck is locked. Fingerprint:<br><span class="mono">${S.pending.commit}</span><br>It waits for drand round ${S.pending.drandRound}, which nobody can know yet.</span></div>`;
    }
    html += `<p class="small muted" style="margin:14px 0 8px">${st().proofs === 'hand' ? 'Proofs open after every hand.' : `Proofs open when the game ends (or after 30 quiet minutes) so folded cards stay private.${S.proofs.sealed ? ` <b>${S.proofs.sealed}</b> hand${S.proofs.sealed === 1 ? '' : 's'} sealed right now.` : ''}`} Your device checks each one by itself as it opens.</p>`;
    if (checks.length) {
      html += checks.slice(0, 30).map(([no, c]) => `<a class="list-item" href="/verify?t=${S.table.id}&h=${no}" target="_blank" rel="noopener"><span>Hand ${no}${c.seed === false ? ' <span class="pill amber">your number missing</span>' : ''}</span><span class="pill ${c.ok ? 'green' : 'red'}">${c.ok ? '✓ fair' : '✗ failed'}</span></a>`).join('');
    } else html += '<div class="empty">No opened hands to check yet.</div>';
    html += `<div class="row wrap" style="margin-top:14px"><a class="btn" href="/verify?t=${S.table.id}" target="_blank" rel="noopener">${icon('list')} Every hand</a><a class="btn ghost" href="/fair" target="_blank" rel="noopener">How it works</a></div>`;
    sheet('Is this deal fair?', html);
  },

  // Check every newly opened proof right here on this device.
  async checkProofs() {
    const S = this.S;
    if (FAIR.busy || !S || S.proofs.revealedUpTo <= FAIR.checkedUpTo) return;
    FAIR.busy = true;
    try {
      const { hands } = await api(`/api/t/${S.table.id}/hands`);
      const todo = hands.filter((x) => x.revealed && !FAIR.checks.has(x.no) && x.no > FAIR.checkedUpTo).slice(0, 30);
      const seeds = store.get('seeds', {});
      for (const x of todo) {
        const rec = await api(`/api/t/${S.table.id}/hands/${x.no}`);
        const v = await verifyHand(rec);
        const mine = seeds[`${S.table.id}:${x.no}`];
        const seed = mine ? rec.clientSeeds[ME.pid] === mine : null;
        FAIR.checks.set(x.no, { ok: v.ok, seed });
      }
      FAIR.checkedUpTo = Math.max(FAIR.checkedUpTo, S.proofs.revealedUpTo);
      this.renderFairChip();
    } catch { /* try again on the next update */ } finally { FAIR.busy = false; }
  },
};

// ======================================================================
// BIG TOURNAMENT (many tables): sign up, standings, the clock, your table
// ======================================================================
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const profName = () => { const p = member()?.profile; return p ? `${p.first} ${p.last}` : ''; };
const profAddress = () => { const p = member()?.profile; return p ? [p.street, p.street2, `${p.city}, ${p.state === 'XX' ? '' : p.state + ' '}${p.zip}`, p.state === 'XX' ? p.country : ''].filter(Boolean).join('\n') : ''; };

const TOURNEY = {
  code: null, ws: null, S: null, offset: 0, backoff: 500, timer: null, ping: null, closing: false,

  async open(code) {
    this.code = code;
    this.S = null;
    this.closing = false;
    app.innerHTML = `<div class="home"><div class="card-panel">Loading…</div></div>`;
    let info;
    try { info = await api(`/api/m/${code}/info`); } catch {
      forget(code);
      app.innerHTML = `<div class="home"><div class="card-panel"><h2>No tournament with the code ${esc(code)}</h2><p class="muted">Check the code with whoever made it.</p><button class="btn" id="h">Back home</button></div></div>`;
      app.querySelector('#h').onclick = () => go('/play');
      return;
    }
    if (this.code !== code) return;
    remember(code, info.name, 'm');
    this.connect();
    this.timer = setInterval(() => this.tick(), 1000);
    this.ping = setInterval(() => { if (this.ws && this.ws.readyState === 1 && !document.hidden) this.ws.send('ping'); }, 25000);
  },

  leave() {
    this.code = null;
    this.closing = true;
    clearInterval(this.timer); clearInterval(this.ping);
    try { this.ws.close(); } catch {}
    this.ws = null;
    document.querySelector('.conn')?.remove();
  },

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/m/${this.code}/ws?pid=${ME.pid}&token=${ME.token}`);
    this.ws = ws;
    ws.onopen = () => { this.backoff = 500; ws.send(JSON.stringify({ t: 'hello' })); document.querySelector('.conn')?.remove(); };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'state') this.onState(m);
      else if (m.t === 'closed') { this.closing = true; forget(this.code); toast(m.text); go('/play'); }
      else if (m.t === 'error') { toast(m.text); if (/^Sign in to/.test(m.text)) refreshMember().then((x) => { if (!x) route(); }); }
    };
    ws.onclose = () => {
      if (this.closing || this.ws !== ws) return;
      if (!document.querySelector('.conn')) { const c = document.createElement('div'); c.className = 'conn'; c.textContent = 'Reconnecting…'; document.body.appendChild(c); }
      setTimeout(() => { if (!this.closing && this.ws === ws) this.connect(); }, this.backoff);
      this.backoff = Math.min(this.backoff * 2, 8000);
    };
  },

  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); else toast('Not connected yet'); },

  reconnect() { // after signing in: the tournament learns who I am when I connect
    const old = this.ws; this.ws = null;
    try { old && old.close(); } catch {}
    this.connect();
  },

  onState(S) {
    const prev = this.S;
    this.S = S;
    this.offset = S.now - Date.now();
    // The host just started: take each player straight to their table.
    if (prev && prev.tourney.status === 'waiting' && S.tourney.status !== 'waiting' && S.me.table && !S.me.place) {
      navigator.vibrate?.(150);
      return go(`/t/${S.me.table}`);
    }
    this.render();
  },

  clockHTML() {
    const T = this.S.tourney;
    const L = T.level;
    if (!L) return '';
    let next = '';
    if (L.next && L.levelEndsIn != null) {
      const left = Math.max(0, L.levelEndsIn - (L.running ? Date.now() + this.offset - this.S.now : 0));
      next = `<div class="small muted">Next ${L.next[0]}/${L.next[1]} in <b>${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}</b></div>`;
    }
    return `<div class="tstat"><span>Level ${L.level}</span><b>${fmt(L.sb)}/${fmt(L.bb)}</b>${T.status === 'paused' ? '<div class="small"><b>Paused</b></div>' : next}</div>`;
  },

  tick() {
    const el = app.querySelector('#tclock');
    if (el && this.S) el.innerHTML = this.clockHTML();
  },

  render() {
    const S = this.S;
    const T = S.tourney;
    const set = T.settings;
    const me = S.me;
    document.title = `${set.name} · Abe’s Den`;
    const total = T.players.length;
    const sp = set.sponsor;
    let main = '';
    if (T.status === 'waiting' && sp) {
      main = `<h2>Free to enter</h2><p class="muted" style="margin-top:0"><b>${total}</b> signed up${set.maxPlayers < 90 ? ` of ${set.maxPlayers}` : ''}.${sp.startAt ? ` Starts <b>${whenText(sp.startAt)}</b>.` : ''} Open to US residents 18 and older${sp.excluded.length ? ` (not ${sp.excluded.join(', ')})` : ''}${sp.domain ? ` with an <b>@${esc(sp.domain)}</b> email` : ''}. One entry per person.${sp.private ? ' Invite only: share the link with your group.' : ''}</p>`;
      if (me.registered) main += `<div class="row wrap"><span class="pill green">✓ You're in as ${esc(me.name)}</span><button class="btn ghost small" data-do="unregister">Leave the list</button></div><p class="small muted">Be here at the start time: the tournament deals you in automatically, and your chips are blinded away if you're not.</p>`;
      else if (!me.member) main += `<button class="btn primary" id="spsign" style="width:100%">${icon('user')} Sign in or join to enter (free)</button><p class="small muted">Prizes need a real person to send them to, so entries need a free member account.</p>`;
      else main += `<form id="spform">
          <label class="field"><span>Name at the table</span><input class="input" id="rname" maxlength="20" required value="${esc(getName())}" autocomplete="nickname"></label>
          <p class="small muted" style="margin:0 0 6px">Entering as <b>${esc(member()?.profile?.first || '')} ${esc(member()?.profile?.last || '')}</b>, ${esc(member()?.profile?.city || '')}, ${esc(member()?.profile?.state === 'XX' ? member()?.profile?.country : member()?.profile?.state || '')}. <a href="#" id="editprof">Not right?</a></p>
          ${member()?.profile?.state === 'XX' || sp.excluded.includes(member()?.profile?.state) ? `<div class="claimdone" style="background:#fdecea">Sorry, this tournament isn't open to residents of ${esc(member()?.profile?.state === 'XX' ? 'your country' : member()?.profile?.state)}. You can still watch.</div>` : ''}
          <label class="check"><input type="checkbox" id="rrules" required> I agree to the <a href="/rules?m=${T.id}" target="_blank">official rules</a></label>
          ${sp.optIn ? `<label class="check"><input type="checkbox" id="roptin"> Send me offers from ${esc(sp.name)} (optional)</label>` : ''}
          <button class="btn primary" style="width:100%;margin-top:10px">Enter the tournament</button></form>`;
      if (me.host && sp.test) main += `<div class="row wrap" style="margin-top:12px"><button class="btn small" data-bots="5">${icon('bot')} Add 5 bots</button><button class="btn small" data-bots="20">Add 20 bots</button></div>`;
      if (me.host) main += `<button class="btn" data-do="start" style="width:100%;margin-top:14px" ${total < 2 ? 'disabled' : ''}>${icon('play')} Start now${sp.startAt ? ' (early)' : ''}</button>`;
    } else if (T.status === 'waiting') {
      main = `<h2>Sign-ups are open</h2><p class="muted" style="margin-top:0"><b>${total}</b> signed up${set.maxPlayers < 90 ? ` of ${set.maxPlayers}` : ''}.${set.startWhen >= 2 ? ` It starts by itself when <b>${set.startWhen}</b> have signed up.` : ''} When it starts, everyone is seated at random over ${Math.max(1, Math.ceil(total / set.tableSize))} table${Math.ceil(total / set.tableSize) > 1 ? 's' : ''} of up to ${set.tableSize}.</p>`;
      if (me.registered) main += `<div class="row wrap"><span class="pill green">✓ You're in as ${esc(me.name)}</span><button class="btn ghost small" data-do="unregister">Leave the list</button></div>`;
      else main += `<form class="row" id="regform"><input class="input" id="rname" maxlength="20" placeholder="Your name" value="${esc(getName())}" autocomplete="nickname" style="flex:1"><button class="btn primary">Sign me up</button></form>`;
      if (me.host && !sp) main += `<div class="row wrap" style="margin-top:12px"><button class="btn small" data-bots="1">${icon('bot')} Add a bot</button><button class="btn small" data-bots="5">Add 5 bots</button></div>`;
      if (me.host) main += `<button class="btn primary" data-do="start" style="width:100%;margin-top:14px" ${total < 2 ? 'disabled' : ''}>${icon('play')} Start the tournament</button><div class="small muted" style="margin-top:6px">Nobody can sign up once it starts.</div>`;
    } else if (T.status === 'finished') {
      const w = T.places.find((p) => p.place === 1);
      main = `<h2 class="row">${icon('trophy')} ${esc(w ? w.name : '')} wins!</h2><p class="muted" style="margin-top:0">${total} players. ${me.place ? `You finished <b>${ordinal(me.place)}</b>.` : ''}</p>`;
      if (me.claim && sp.voucher) main += me.voucher
        ? `<a class="vprize" href="/v/${T.id}/${me.voucher}"><span class="vp-ic">${icon('gift')}</span><span><small>Your prize</small><b>${esc(sp.prizes[me.place - 1])}</b><em>Show this voucher at ${esc(sp.redeemAt || sp.name)}. We emailed you the link too.</em></span><span class="vp-go">Show my voucher</span></a>`
        : `<div class="vprize"><span class="vp-ic">${icon('gift')}</span><span><small>You won</small><b>${esc(sp.prizes[me.place - 1])}</b><em>A voucher to use at ${esc(sp.redeemAt || sp.name)}, good for ${sp.voucherDays} days.</em></span><button class="btn primary" data-do="claim">Get my voucher</button></div>`;
      else if (me.claim === 'sent') main += `<div class="claimdone">${icon('gift')} <span>${sp.cash ? `Claimed! ${esc(sp.name)} will send your prize within 14 days. We emailed you a copy.` : `We have your prize details and emailed you a copy. We'll be in touch to arrange it.`}</span></div>`;
      else if (me.claim === 'open') main += `<form id="claimform" class="claim"><h3>${icon('gift')} Claim your prize: ${esc(sp.prizes[me.place - 1])}</h3>
          ${sp.charity ? `<label class="field"><span>Charity to receive it (a US registered charity)</span><input class="input" id="cch" maxlength="120" required placeholder="e.g. your local animal shelter"></label>` : ''}
          ${sp.cash ? `<label class="field"><span>How should ${esc(sp.name)} pay you?</span><input class="input" id="cpay" maxlength="120" required placeholder="Venmo @you, PayPal, Zelle, or check" value="${esc(lsGet('ad-payto'))}"></label>` : ''}
          ${profName().trim() && profAddress().trim() ? `<div class="claimto"><span><small>${sp.charity ? 'Your details (for our records)' : 'Sending to'}</small><b>${esc(profName())}</b><span style="white-space:pre-line">${esc(profAddress())}</span><span class="muted">${esc(member()?.email || '')}</span></span><button type="button" class="btn small" id="cedit">Change</button></div>` : ''}
          <div id="cfields" ${profName().trim() && profAddress().trim() ? 'hidden' : ''}>
          <label class="field"><span>Your legal name</span><input class="input" id="cname" maxlength="80" required autocomplete="name" value="${esc(profName())}"></label>
          <label class="field"><span>${sp.charity ? 'Your mailing address (for our records)' : 'Mailing address'}</span><textarea class="input" id="caddr" maxlength="300" rows="3" required autocomplete="street-address">${esc(profAddress())}</textarea></label>
          <label class="field"><span>Phone (optional)</span><input class="input" id="cphone" maxlength="30" autocomplete="tel" inputmode="tel" value="${esc(member()?.profile?.phone || '')}"></label>
          </div>
          <button class="btn primary" style="width:100%">Claim my prize</button>
          <p class="small muted">Claim within 7 days, as the <a href="/rules?m=${T.id}" target="_blank">official rules</a> say. Prizes worth $600 or more need a tax form first; we'll email you.</p></form>`;
    } else {
      main = `<div class="tstats"><div id="tclock">${this.clockHTML()}</div>
        <div class="tstat"><span>Players left</span><b>${T.left}</b><div class="small muted">of ${total}</div></div>
        <div class="tstat"><span>Average stack</span><b>${fmt(T.average)}</b><div class="small muted">${T.tables.length} table${T.tables.length === 1 ? '' : 's'}</div></div></div>`;
      if (me.table && !me.place) main += `<a class="btn primary" href="/t/${me.table}" data-link style="width:100%;margin-top:14px">Go to your table · Table ${T.tables.find((t) => t.code === me.table)?.no || ''}</a>`;
      else if (me.place) main += `<p style="margin:14px 0 0">You finished <b>${ordinal(me.place)}</b> of ${total}. You can watch any table below.</p>`;
      if (me.host) main += `<div class="row wrap" style="margin-top:12px">${T.status === 'running' ? `<button class="btn" data-do="pause">${icon('pause')} Pause all tables</button>` : `<button class="btn primary" data-do="start">${icon('play')} Resume</button>`}</div>`;
    }
    if (T.notice && T.status !== 'finished') main += `<div class="small muted" style="margin-top:10px">${esc(T.notice)}</div>`;
    if (sp && sp.offer && me.registered && (me.place || T.status === 'finished')) main += `<div class="offer">${sp.hasLogo ? `<img src="/api/m/${T.id}/logo" alt="">` : ''}<div><div class="small muted">Thanks for playing, ${esc(me.name)}! A thank-you from ${esc(sp.name)}:</div><b>${esc(sp.offer)}</b>${sp.url ? `<div><a href="${esc(sp.url)}" target="_blank" rel="noopener">${esc(sp.url.replace(/^https:\/\//, ''))}</a></div>` : ''}</div></div>`;

    const tables = T.status === 'running' || T.status === 'paused' ? `<div class="card-panel"><h2>${T.tables.length === 1 ? 'Final table' : 'Tables'}</h2>${T.tables.map((t) => `
      <a class="list-item" href="/t/${t.code}" data-link><span><b>Table ${t.no}</b> <span class="small muted">${t.code}</span></span><span class="row">${t.code === me.table ? '<span class="pill green">You</span>' : ''}<span class="pill">${icon('users')} ${t.count}</span></span></a>`).join('')}</div>` : '';

    const rows = T.players.map((p, i) => {
      const left = T.status === 'waiting' ? `<span class="small muted">${i + 1}.</span> ` : p.place ? `<b>${ordinal(p.place)}</b> ` : '';
      const right = T.status === 'waiting'
        ? (me.host && !p.me ? `<button class="btn small ghost" data-remove="${esc(p.name)}">Remove</button>` : '')
        : p.place === 1 ? `<span class="pill amber">${icon('trophy')} Winner</span>`
        : p.place ? '' : `<span class="muted">${fmt(p.stack)}${p.table ? ` · T${p.table}` : ''}</span>`;
      return `<div class="list-item ${p.me ? 'mine' : ''}"><span>${left}${esc(p.name)}${p.bot ? ' <span class="bottag">bot</span>' : ''}${p.me ? ' <span class="small muted">(you)</span>' : ''}</span>${right}</div>`;
    }).join('') || '<div class="empty">Nobody yet. Share the code so friends can sign up.</div>';

    const info = [
      ['Starting chips', fmt(set.startStack)],
      ['Blinds go up every', `${set.levelMinutes} min`],
      ['Players per table', set.tableSize],
      ['Time to act', `${set.turnSeconds} seconds`],
      ['Shuffle proofs open', set.proofs === 'hand' ? 'after every hand' : 'when the tournament ends'],
    ].map(([a, b]) => `<div class="list-item"><span class="muted">${a}</span><b>${esc(b)}</b></div>`).join('');
    const ladder = T.schedule.map(([sb, bb], i) => `<span class="pill ${T.level && T.level.level === i + 1 ? 'green' : ''}">${i + 1}: ${fmt(sb)}/${fmt(bb)}</span>`).join(' ');

    app.innerHTML = `<div class="home tourney">
      <div class="row thead"><button class="iconbtn" id="home" aria-label="Home">${icon('back')}</button>
        <div style="flex:1;min-width:0"><div class="brand" style="margin:0">${icon('trophy')}${esc(set.name)}</div><div class="small muted">Code <b>${T.id}</b> · ${T.status === 'waiting' ? 'signing up' : T.status === 'finished' ? 'finished' : T.status === 'paused' ? 'paused' : 'playing'}</div></div>
        <a class="iconbtn" href="/tv/${T.id}" target="_blank" aria-label="TV screen" title="Open the TV screen">${icon('tv')}</a>
        <button class="iconbtn" id="share" aria-label="Invite">${icon('share')}</button></div>
      ${sp && sp.test ? '<div class="testbar">TEST RUN: bots allowed, hidden from the public list, prize claims are marked TEST.</div>' : ''}
      ${sp ? `<div class="card-panel sponsorcard">
        <div class="row" style="gap:14px">${sp.hasLogo ? `<img class="splogo-md" src="/api/m/${T.id}/logo" alt="${esc(sp.name)}">` : ''}<div style="min-width:0"><div class="small muted">Sponsored by</div><div class="spname">${sp.url ? `<a href="${esc(sp.url)}" target="_blank" rel="noopener">${esc(sp.name)}</a>` : esc(sp.name)}</div>${sp.about ? `<div class="small muted">${esc(sp.about)}</div>` : ''}</div></div>
        <div class="prizes">${sp.prizes.map((p, i) => `<div class="prize"><span>${ordinal(i + 1)}</span><b>${esc(p)}</b></div>`).join('')}</div>
        ${sp.charity ? '<p class="small" style="margin:8px 0 0">For charity: each prize goes to a charity the winner picks.</p>' : ''}
        <p class="small muted" style="margin:8px 0 0">Free to enter, no purchase necessary. Play chips have no value. <a href="/rules?m=${T.id}" target="_blank">Official rules</a></p></div>` : ''}
      <div class="card-panel">${main}</div>
      ${tables}
      <div class="card-panel"><h2>${T.status === 'waiting' ? 'Signed up' : T.status === 'finished' ? 'Final places' : 'Standings'}</h2><div class="standings">${rows}</div></div>
      <div class="card-panel"><h2>How it runs</h2>${info}<div class="small muted" style="margin:12px 0 6px">Blind levels</div><div class="ladder">${ladder}</div>
        <p class="small muted" style="margin-bottom:0">As players go out, people are moved between hands so tables stay even, and a table closes once everyone fits at fewer. Every table uses the same <a href="/fair">checkable shuffle</a>.</p></div>
    </div>`;
    app.querySelector('#home').onclick = () => go('/play');
    app.querySelector('#share').onclick = () => shareLink(T.id, set.name, 'm');
    app.querySelectorAll('[data-link]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.getAttribute('href')); }));
    app.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => {
      const d = b.dataset.do;
      if (d === 'start' && T.status === 'waiting' && !confirm(`Start with ${total} players? Nobody can sign up after this.`)) return;
      if (d === 'pause' && !confirm('Pause every table after its current hand? The blind clock stops too.')) return;
      this.send({ t: d });
    }));
    app.querySelectorAll('[data-bots]').forEach((b) => (b.onclick = () => this.send({ t: 'addbot', count: Number(b.dataset.bots) })));
    app.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = () => { if (confirm(`Take ${b.dataset.remove} off the list?`)) this.send({ t: 'remove', name: b.dataset.remove }); }));
    const sps = app.querySelector('#spsign');
    if (sps) sps.onclick = () => signInSheet(() => this.reconnect(), 'Sign in with your email to enter. It takes a minute and it is free.');
    const spf = app.querySelector('#spform');
    if (spf) spf.onsubmit = async (e) => {
      e.preventDefault();
      const n = app.querySelector('#rname').value.trim();
      const sr = await setName(n);
      if (sr.error) { toast(sr.error); if (sr.suggest) app.querySelector('#rname').value = sr.suggest; return; }
      this.send({ t: 'register', name: n, rules: app.querySelector('#rrules').checked, optIn: !!app.querySelector('#roptin')?.checked });
    };
    const ep = app.querySelector('#editprof');
    if (ep) ep.onclick = (e) => { e.preventDefault(); profileSheet(() => this.reconnect()); };
    const cf = app.querySelector('#claimform');
    if (cf) cf.onsubmit = (e) => {
      e.preventDefault();
      const payTo = app.querySelector('#cpay')?.value.trim() || '';
      if (payTo) lsSet('ad-payto', payTo);
      this.send({ t: 'claim', legalName: app.querySelector('#cname').value, address: app.querySelector('#caddr').value, phone: app.querySelector('#cphone').value, charity: app.querySelector('#cch')?.value || '', payTo });
    };
    const ce = app.querySelector('#cedit');
    if (ce) ce.onclick = () => { app.querySelector('#cfields').hidden = false; ce.closest('.claimto').remove(); };
    const f = app.querySelector('#regform');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const n = app.querySelector('#rname').value.trim();
      if (!n) return toast('Type your name first');
      const sr = await setName(n);
      if (sr.error) { toast(sr.error); if (sr.suggest) app.querySelector('#rname').value = sr.suggest; return; }
      this.send({ t: 'register', name: getName() || n });
    };
  },
};

const st = () => TABLE.S.table.settings;
function actionWords(l) {
  if (l.type === 'fold') return 'Folds';
  if (l.type === 'check') return 'Checks';
  if (l.type === 'call') return l.allIn ? `Calls ${fmt(l.amount)}, all in` : `Calls ${fmt(l.amount)}`;
  if (l.type === 'bet') return l.allIn ? `All in ${fmt(l.to)}` : `Bets ${fmt(l.to)}`;
  if (l.type === 'raise') return l.allIn ? `All in ${fmt(l.to)}` : `Raises to ${fmt(l.to)}`;
  return '';
}
const SEAT_COLORS = ['#1a8c5a', '#c97a00', '#2a6fdb', '#b5446e', '#7a5ad8', '#0f8b8d', '#d1495b', '#5c7a29', '#8d6e63'];
const seatColor = (i) => SEAT_COLORS[i % SEAT_COLORS.length];
const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const RANK_WORD = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
const RANK_WORDS = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
// What I'm holding, in words: "Pocket Kings", "Ace King suited", or the best hand with the board.
function myHandName(hole, board) {
  if (board.length >= 3) return best([...hole, ...board]).name;
  const [a, b] = hole.map((c) => c >> 2).sort((x, y) => y - x);
  if (a === b) return `Pocket ${RANK_WORDS[a]}`;
  return `${RANK_WORD[a]} ${RANK_WORD[b]}${(hole[0] & 3) === (hole[1] & 3) ? ' suited' : ''}`;
}
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (TABLE.S && app.querySelector('#stage')) { TABLE.renderStage(); CAMS.layout(); } }, 120); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && TABLE.code && TABLE.ws && TABLE.ws.readyState > 1 && !TABLE.closing) TABLE.connect();
  if (!document.hidden && TOURNEY.code && TOURNEY.ws && TOURNEY.ws.readyState > 1 && !TOURNEY.closing) TOURNEY.connect();
  if (!document.hidden && TABLE.S && TABLE.S.me.seat >= 0) TABLE.keepAwake();
});

// Hold T to talk on a computer (not while typing in a box).
document.addEventListener('keydown', (e) => { if (e.key === 't' && !e.repeat && !e.target.closest('input,textarea') && CAMS.camOn) CAMS.talk(true); });
document.addEventListener('keyup', (e) => { if (e.key === 't') CAMS.talk(false); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
route();
