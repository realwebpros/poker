// The TV screen for a bar or a party: /tv/CODE. No sign-in (it's a display); it watches like any watcher, so it
// never sees anyone's hidden cards. Tournament: sign-up screen with a QR code before the start, then a featured
// table beside the sponsor, the blind clock and the chip leaders, and the winner at the end. Plain table code:
// that table, with a QR code to join it. Both use WebSockets (no polling: see the request budget note).
import qrcode from './vendor/qrcode.js';
import { calm, chipFlow, chipStack, inMiddle, middleOf, tossChips } from './chips.js';
const FLOW = chipFlow();

let H; // helpers from app.js: esc, fmt, cardHTML, icon, ordinal
const app = () => document.getElementById('app');
const MARK = '<span class="tvmark"><img src="/logo.svg" alt="">Abe’s Den</span>'; // the logo + name, on every TV screen
const tvId = (() => {
  let v = null;
  try { v = JSON.parse(localStorage.getItem('sd.tvid') || 'null'); } catch {}
  if (!v) {
    const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
    v = { pid: hex(10), token: hex(24) };
    localStorage.setItem('sd.tvid', JSON.stringify(v));
  }
  return v;
})();

const TV = {
  code: null, kind: null, M: null, T: null, mws: null, tws: null, table: null, rotateAt: 0, offset: 0, timer: null, wake: null,

  async open(code, helpers, venue = null) {
    H = helpers;
    this.close();
    this.code = code;
    this.venue = venue; this.venueAt = Date.now() + VENUE_EVERY;
    document.body.classList.add('tvmode');
    app().innerHTML = '<div class="tv"><div class="tvload">Loading…</div></div>';
    const has = async (p) => (await fetch(p).catch(() => null))?.ok;
    if (await has(`/api/m/${code}/info`)) { this.kind = 'm'; this.connectM(); }
    else if (await has(`/api/t/${code}/info`)) { this.kind = 't'; this.watch(code); }
    else { app().innerHTML = `<div class="tv"><div class="tvload">No game with the code ${H.esc(code)}</div></div>`; return false; }
    this.timer = setInterval(() => this.tick(), 1000);
    this.ping = setInterval(() => { for (const w of [this.mws, this.tws]) if (w && w.readyState === 1) w.send('ping'); }, 25000);
    this.keepAwake();
    document.addEventListener('visibilitychange', this.onVis = () => { if (!document.hidden) this.keepAwake(); });
    app().onclick = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };
  },

  close() {
    clearInterval(this.timer); clearInterval(this.ping); clearTimeout(this.venueWait);
    this.venue = null;
    for (const w of [this.mws, this.tws]) if (w) { w.onclose = null; try { w.close(); } catch {} }
    this.mws = this.tws = null; this.M = this.T = null; this.table = null; this.code = null;
    document.body.classList.remove('tvmode');
    if (this.onVis) document.removeEventListener('visibilitychange', this.onVis);
    if (this.wake) { this.wake.release().catch(() => {}); this.wake = null; }
    if (app()) app().onclick = null;
  },

  async keepAwake() { try { this.wake = await navigator.wakeLock?.request('screen'); } catch {} },

  socket(path, onState) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}${path}?pid=${tvId.pid}&token=${tvId.token}`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello' }));
    ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'state') onState(m); };
    ws.onclose = () => setTimeout(() => { if (this.code && (this.mws === ws || this.tws === ws)) { if (this.mws === ws) this.connectM(); else this.watch(this.table); } }, 3000);
    return ws;
  },

  connectM() { this.mws = this.socket(`/api/m/${this.code}/ws`, (m) => { this.M = m; this.offset = m.now - Date.now(); this.pickTable(); this.render(); }); },

  watch(code) {
    if (this.tws && this.table === code) return;
    if (this.tws) { this.tws.onclose = null; try { this.tws.close(); } catch {} }
    this.table = code; this.T = null; FLOW.reset();
    this.tws = this.socket(`/api/t/${code}/ws`, (s) => { if (this.table !== code) return; this.T = s; if (!this.M) this.offset = s.now - Date.now(); this.render(); });
  },

  // Which table to show: the final table, else take turns every 40 seconds.
  pickTable() {
    const t = this.M.tourney;
    if (t.status === 'waiting' || !t.tables.length) return;
    const codes = t.tables.map((x) => x.code);
    if (!codes.includes(this.table) || (codes.length > 1 && Date.now() > this.rotateAt)) {
      const i = (codes.indexOf(this.table) + 1) % codes.length;
      this.rotateAt = Date.now() + 40000;
      this.watch(codes[i]);
    }
  },

  tick() {
    // A venue's TV asks every 10 minutes which game to show, so the next tournament takes over by itself.
    if (this.venue && Date.now() > this.venueAt) { this.venueAt = Date.now() + VENUE_EVERY; openVenue(this.venue, H, this.code); }
    if (this.kind === 'm' && this.M) { this.pickTable(); const c = document.querySelector('.tvclock'); if (c) c.innerHTML = this.clockHTML(); const s = document.querySelector('.tvstarts'); if (s) s.innerHTML = this.startsHTML(); }
  },

  qr(url, px) {
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
    return `<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  },

  clockHTML() {
    const L = (this.T && this.T.tourney) || this.M?.tourney?.level;
    const lv = this.M?.tourney?.level || L;
    if (!lv) return '';
    const T = this.M.tourney;
    let left = lv.levelEndsIn != null ? lv.levelEndsIn - (lv.running ? Date.now() + this.offset - this.M.now : 0) : null;
    if (left != null) left = Math.max(0, left);
    return `<div class="tvlab">Level ${lv.level}</div><div class="tvbig">${H.fmt(lv.sb)}/${H.fmt(lv.bb)}</div>
      ${T.status === 'paused' ? '<div class="tvsub">Paused</div>' : left != null ? `<div class="tvsub">Next ${H.fmt(lv.next[0])}/${H.fmt(lv.next[1])} in <b>${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}</b></div>` : '<div class="tvsub">Top level</div>'}`;
  },

  startsHTML() {
    if (this.M?.tourney?.graceUntil) return 'Starts when <b>one more player</b> joins';
    const at = this.M?.tourney?.settings?.sponsor?.startAt;
    if (!at) return 'Starting soon';
    const left = at - (Date.now() + this.offset);
    if (left <= 0) return 'Starting now';
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
    return `Starts in <b>${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}</b>`;
  },

  sponsorHTML(sp, big = false) {
    if (!sp) return `<div class="tvbrand">${MARK}</div>`;
    return `<div class="tvsp ${big ? 'big' : ''}">${sp.hasLogo ? `<img src="/api/m/${this.code}/logo" alt="">` : ''}<div><div class="tvlab">Brought to you by</div><div class="tvspn">${H.esc(sp.name)}</div>${sp.adText ? `<div class="tvad">${H.esc(sp.adText)}</div>` : ''}</div></div>`;
  },

  render() {
    if (!app()) return;
    if (this.kind === 't') return this.renderCash();
    const S = this.M;
    if (!S) return;
    const T = S.tourney, set = T.settings, sp = set.sponsor;
    const url = `${location.origin}/m/${this.code}`;
    if (T.status === 'waiting') {
      app().innerHTML = `<div class="tv tvwait">
        <div class="tvwl">${this.sponsorHTML(sp, true)}
          <h1>${H.esc(set.name)}</h1>
          ${sp ? `<div class="tvprizes">${sp.prizes.map((p, i) => `<div><span>${H.ordinal(i + 1)}</span>${H.esc(p)}</div>`).join('')}</div>` : ''}
          <div class="tvstarts">${this.startsHTML()}</div>
          <div class="tvsub">${T.players.length} signed up · free to play · play chips only</div>
          <div class="tvnames">${T.players.slice(-40).map((p) => `<span>${H.esc(p.name)}</span>`).join('')}</div></div>
        <div class="tvwr"><div class="tvon">Play on ${MARK}</div>${this.qr(url, 360)}<div class="tvscan">Scan to join</div><div class="tvurl">${H.esc(url.replace(/^https?:\/\//, ''))}</div></div></div>`;
      return;
    }
    if (T.status === 'finished' && T.cancelled) {
      app().innerHTML = `<div class="tv tvdone">${this.sponsorHTML(sp, true)}
        <div class="tvlab">${H.esc(set.name)}</div><h1 class="tvwinner">Not tonight</h1>
        <div class="tvsub">Not enough players signed up, so this game was cancelled.</div><div class="tvon done">${MARK} · ${H.esc(location.host)}</div></div>`;
      return;
    }
    if (T.status === 'finished') {
      const top = T.places.slice(0, 3);
      app().innerHTML = `<div class="tv tvdone">${this.sponsorHTML(sp, true)}
        <div class="tvlab">Winner</div><h1 class="tvwinner">${H.esc(top[0]?.name || '')}</h1>
        <div class="tvpod">${top.slice(1).map((p) => `<div><span>${H.ordinal(p.place)}</span>${H.esc(p.name)}</div>`).join('')}</div>
        ${sp?.offer ? `<div class="tvoffer">${H.esc(sp.offer)}</div>` : ''}<div class="tvsub">Thanks for playing · ${T.players.length} players</div><div class="tvon done">Played on ${MARK} · ${H.esc(location.host)}</div></div>`;
      return;
    }
    const alive = T.players.filter((p) => !p.place).sort((a, b) => b.stack - a.stack);
    const out = T.players.filter((p) => p.place).sort((a, b) => a.place - b.place).slice(0, 3);
    const tno = T.tables.find((t) => t.code === this.table)?.no;
    app().innerHTML = `<div class="tv tvplay">
      <div class="tvmain"><div class="tvhead"><img class="tvlogo" src="/logo.svg" alt="Abe’s Den"><b>${H.esc(set.name)}</b><span>${T.tables.length === 1 ? 'Final table' : `Table ${tno || ''} of ${T.tables.length}`}</span></div>${this.tableHTML()}</div>
      <div class="tvside">
        ${this.sponsorHTML(sp)}
        <div class="tvbox tvclock">${this.clockHTML()}</div>
        <div class="tvbox tvrow"><div><div class="tvlab">Players left</div><div class="tvmid">${T.left}<small> of ${T.players.length}</small></div></div><div><div class="tvlab">Average</div><div class="tvmid">${H.fmt(T.average)}</div></div></div>
        <div class="tvbox"><div class="tvlab">Chip leaders</div>${alive.slice(0, 6).map((p, i) => `<div class="tvlead"><span>${i + 1}</span><b>${H.esc(p.name)}</b><em>${H.fmt(p.stack)}</em></div>`).join('')}
          ${out.length ? `<div class="tvlab" style="margin-top:.8vh">Just out</div>${out.map((p) => `<div class="tvlead out"><span>${H.ordinal(p.place)}</span><b>${H.esc(p.name)}</b></div>`).join('')}` : ''}</div>
        <div class="tvbox tvjoin">${this.qr(url, 120)}<div>${MARK}<div class="tvlab">Follow along</div><div class="tvurl">${H.esc(url.replace(/^https?:\/\//, ''))}</div></div></div>
      </div></div>`;
    this.flyChips();
  },

  renderCash() {
    const S = this.T;
    if (!S) return;
    const url = `${location.origin}/t/${this.code}`;
    const seated = S.table.seats.filter(Boolean).sort((a, b) => b.stack - a.stack);
    const set = S.table.settings;
    app().innerHTML = `<div class="tv tvplay">
      <div class="tvmain"><div class="tvhead"><img class="tvlogo" src="/logo.svg" alt="Abe’s Den"><b>${H.esc(set.name)}</b><span>Blinds ${H.fmt(set.sb)}/${H.fmt(set.bb)}</span></div>${this.tableHTML()}</div>
      <div class="tvside">${this.sponsorHTML(null)}
        <div class="tvbox"><div class="tvlab">Chips</div>${seated.map((p, i) => `<div class="tvlead"><span>${i + 1}</span><b>${H.esc(p.name)}</b><em>${H.fmt(p.stack)}</em></div>`).join('') || '<div class="tvsub">Nobody seated yet</div>'}</div>
        <div class="tvbox tvjoin">${this.qr(url, 150)}<div>${MARK}<div class="tvlab">Scan to join</div><div class="tvurl">${H.esc(url.replace(/^https?:\/\//, ''))}</div></div></div>
      </div></div>`;
    this.flyChips();
  },

  // Chips travel player -> bet -> pot -> winner, sized for the room. The layer lives outside the redrawn page.
  flyChips() {
    const S = this.T, plan = this.plan;
    this.plan = null;
    if (!S || !plan || calm()) return;
    let layer = document.querySelector('.fxlayer');
    if (!layer) { layer = document.createElement('div'); layer.className = 'fxlayer'; document.body.appendChild(layer); }
    const q = (x) => middleOf(document.querySelector(x)), size = Math.max(20, innerHeight * 0.036);
    const pot = q('.tvpot') || q('.tvres') || q('.tvfelt');
    const toss = (a, b, amount, at, kind) => a && b && tossChips(layer, a, b, amount, at, kind, size);
    for (const m of plan.moves) {
      const spot = q(`.tvfelt [data-spot="${m.seat}"]`);
      if (m.kind === 'bet') toss(q(`.tvseat[data-seat="${m.seat}"] .tvplate`), spot, m.amount, m.at, 'bet');
      else toss(spot, pot, m.amount, m.at, 'toPot');
    }
    if (plan.winAt) Object.entries(S.hand.result.won).forEach(([seat, amount], w) => toss(pot, q(`.tvseat[data-seat="${seat}"] .tvplate`), amount, Math.max(0, plan.winAt - Date.now()) + w * 250, 'win'));
  },

  // The featured table, drawn from straight above (big and simple, for across the room).
  tableHTML() {
    const S = this.T;
    if (!S) return '<div class="tvtable"><div class="tvfelt"><div class="tvcenter tvsub">Finding a table…</div></div></div>';
    const n = S.table.seats.length, h = S.hand;
    this.plan = FLOW.plan(S);
    const late = (ms) => (ms > 0 ? `animation-delay:${ms}ms` : '');
    const live = h && h.street !== 'done';
    const pos = (i, rx, ry) => { const a = Math.PI / 2 + i * (2 * Math.PI / n); return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a) }; };
    const winners = new Set(h && h.result ? Object.keys(h.result.won).map(Number) : []);
    let html = '<div class="tvtable"><div class="tvfelt">';
    if (S.table.settings.sponsor && this.kind === 'm') html += `<div class="tvwm">${S.table.settings.sponsor.hasLogo ? `<img src="/api/m/${this.code}/logo" alt="">` : ''}</div>`;
    html += '<div class="tvcenter">';
    if (h) {
      html += `<div class="tvboard">${[0, 1, 2, 3, 4].map((i) => (h.board[i] == null ? '<span class="c slot"></span>' : H.cardHTML(h.board[i], FLOW.cardWait(i) ? 'landing' : '').replace('<span class="c', `<span style="${late(FLOW.cardWait(i))}" class="c`))).join('')}</div>`;
      if (live) html += `<div class="tvpot">${chipStack(inMiddle(h), 6)}Pot ${H.fmt(h.pot)}</div><div class="tvturn">${H.esc(h.names[h.toAct]?.name || '')}'s turn</div>`;
      else if (h.result) html += `<div class="tvres">${Object.entries(h.result.won).map(([s, a]) => `${H.esc(h.names[s]?.name || '')} wins ${H.fmt(a)}${h.result.hands[s] && !h.result.byFold ? ` · ${H.esc(h.result.hands[s].name)}` : ''}`).join('<br>')}</div>`;
    } else html += '<div class="tvsub">Waiting for the next hand…</div>';
    html += '</div>';
    S.table.seats.forEach((s, i) => {
      if (!s) return;
      const p = pos(i, 47, 47);
      const hp = h && h.players[i];
      const cls = ['tvseat'];
      if (live && h.toAct === i) cls.push('turn');
      if (hp && hp.folded) cls.push('folded');
      if (!live && winners.has(i)) cls.push('winner');
      if (s.stack === 0 && !(hp && !hp.folded)) cls.push('off');
      let cards = '';
      if (hp && !hp.folded) cards = hp.hole ? hp.hole.map((c) => H.cardHTML(c)).join('') : H.cardHTML(null) + H.cardHTML(null);
      const last = live && h.last.slice().reverse().find((l) => l.seat === i && l.street === h.street);
      const tag = hp && hp.allIn && live ? 'All in' : last ? ({ check: 'Checked', call: `Called ${H.fmt(last.amount)}`, bet: `Bet ${H.fmt(last.to)}`, raise: `Raised to ${H.fmt(last.to)}`, fold: 'Folded' }[last.type] || '') : '';
      html += `<div class="${cls.join(' ')}" data-seat="${i}" style="left:${p.x}%;top:${p.y}%"><div class="tvcards">${cards}</div><div class="tvplate"><b>${H.esc(s.name)}</b><span>${H.fmt(s.stack)}</span>${tag ? `<i>${tag}</i>` : ''}${!live && h?.result?.won[i] ? `<em>+${H.fmt(h.result.won[i])}</em>` : ''}</div></div>`;
      const b = pos(i, 30, 28), wait = FLOW.betWait(i);
      html += `<i class="betspot" data-spot="${i}" style="left:${b.x}%;top:${b.y}%"></i>`;
      if (hp && live && hp.committed > 0) html += `<div class="tvbet ${wait ? 'landing' : ''}" style="left:${b.x}%;top:${b.y}%;${late(wait)}">${chipStack(hp.committed, 5)}${H.fmt(hp.committed)}</div>`;
    });
    if (h && h.button >= 0) { const d = pos(h.button, 36, 36); const a = Math.PI / 2 + h.button * (2 * Math.PI / n) + 0.3; html += `<div class="tvdealer" style="left:${50 + 36 * Math.cos(a)}%;top:${50 + 36 * Math.sin(a)}%">D</div>`; void d; }
    return html + '</div></div>';
  },
};

export function openTV(code, helpers) { localStorage.setItem('sd.tvlast', code); return TV.open(code, helpers); }

const VENUE_EVERY = 10 * 60000;
// /tv/<x>: a 6-character game code first, else a venue's fixed address.
export async function openTVPath(x, helpers) {
  H = helpers;
  if (/^[A-Za-z0-9]{6}$/.test(x) && (await openTV(x.toUpperCase(), helpers)) !== false) return;
  return openVenue(x.toLowerCase(), helpers);
}

// A venue (/tv/joes-pub): show whichever of its tournaments is on now, else the winner of tonight's, else the next.
// `current` = the code on screen already: nothing changes when it is still the one.
async function openVenue(slug, helpers, current = null) {
  H = helpers;
  const r = await fetch('/api/venue/' + encodeURIComponent(slug)).catch(() => null);
  const v = r && r.ok ? await r.json().catch(() => null) : null;
  if (current && (!v || v.code === current)) return; // a failed check keeps showing what's up
  if (r && r.status === 404) { TV.close(); app().innerHTML = `<div class="tv"><div class="tvload">No game or venue called ${H.esc(slug)}</div></div>`; return; }
  localStorage.setItem('sd.tvlast', slug);
  if (v?.code && (await TV.open(v.code, helpers, slug)) !== false) return;
  // Nothing scheduled (or we could not ask): say so, and look again in 10 minutes.
  TV.close();
  document.body.classList.add('tvmode');
  app().innerHTML = `<div class="tv tvhome"><div class="tvbrand">${MARK}</div>
    <h1>${v?.name ? H.esc(v.name) : 'Poker night'}</h1><p class="tvsub">The next game shows here as soon as it's scheduled.</p></div>`;
  TV.venueWait = setTimeout(() => openVenue(slug, helpers), VENUE_EVERY);
}

// /tv with no code: pick what this TV shows. One lobby fetch on open (no polling); if exactly one sponsored
// game is listed it opens by itself, so a bar can bookmark wpn.us/tv and never type a code.
export async function openTVHome(helpers) {
  H = helpers;
  TV.close();
  document.body.classList.add('tvmode');
  const last = localStorage.getItem('sd.tvlast');
  const all = ((await fetch('/api/lobby').then((r) => r.json()).catch(() => null))?.tables) || [];
  const sponsored = all.filter((t) => t.sponsor);
  if (sponsored.length === 1 && !new URLSearchParams(location.search).has('pick')) return H.go(`/tv/${sponsored[0].id}`, true);
  const item = (t) => `<a class="tvpick" href="/tv/${t.id}">${t.sponsor?.hasLogo ? `<img src="/api/m/${t.id}/logo" alt="">` : `<span class="tvpickic">${H.icon(t.sponsor ? 'trophy' : 'users')}</span>`}
    <span><b>${H.esc(t.name)}</b><small>${t.sponsor ? `Sponsored by ${H.esc(t.sponsor.name)} · ${t.players} signed up` : `${t.mode === 'cash' ? 'Cash game' : 'Tournament'} · ${t.players} playing`}</small></span></a>`;
  app().innerHTML = `<div class="tv tvhome">
    <div class="tvbrand">${MARK} on this TV</div>
    <h1>Pick a game to show</h1>
    ${all.length ? `<div class="tvpicks">${[...sponsored, ...all.filter((t) => !t.sponsor)].map(item).join('')}</div>`
      : '<p class="tvsub">No public games are on right now. A private game shows here by its code.</p>'}
    <form class="tvcode"><input name="c" maxlength="6" placeholder="Game code" autocomplete="off" autocapitalize="characters"><button>Show it</button></form>
    ${last ? `<p class="tvsub">Last shown here: <a href="/tv/${H.esc(last)}">${H.esc(last)}</a></p>` : ''}
    <p class="tvsub">Tip: on any game, the TV icon (or the table menu, "Show on a TV") opens it here.</p>
  </div>`;
  app().querySelectorAll('a[href^="/tv/"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); H.go(a.getAttribute('href')); }));
  app().querySelector('.tvcode').onsubmit = (e) => {
    e.preventDefault();
    const c = e.target.c.value.trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(c)) H.go(`/tv/${c}`);
  };
}
export function closeTV() { TV.close(); }
