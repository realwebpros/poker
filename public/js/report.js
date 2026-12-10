// A bar's poker-night report: /report/joes-pub#k=KEY (the private link we send the bar) or an admin signed in.
// Who came, who came back, how long they stayed, and the bar's own sales against a typical night.
// No names or emails of players: only counts (the top three are shown, as on the TV that night).
let H;
const money = (v) => (v == null ? '' : '$' + Math.round(v).toLocaleString('en-US'));
const day = (t) => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const time = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export async function openReport(slug, helpers) {
  H = helpers;
  const app = document.getElementById('app');
  // The key arrives in the link's #k=…; keep it on this device so a bookmark without it still works.
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('k');
  if (fromHash) { localStorage.setItem('sd.vk.' + slug, fromHash); history.replaceState(null, '', location.pathname); }
  const key = fromHash || localStorage.getItem('sd.vk.' + slug) || '';
  const pid = JSON.parse(localStorage.getItem('sd.pid') || 'null'), token = JSON.parse(localStorage.getItem('sd.token') || 'null');
  const headers = { 'x-venue-key': key, ...(pid && token ? { 'x-pid': pid, 'x-token': token } : {}) };
  document.title = 'Poker night report · Abe’s Den';
  app.innerHTML = '<div class="rp"><p class="muted">Loading the report…</p></div>';

  // abesden.com/report/sample: the same page with made-up nights, to show a bar what it gets. Numbers typed here stay here.
  const sample = slug === 'sample';
  const S = sample ? sampleData() : null;
  async function load() {
    if (sample) {
      const { venueReport } = await import('./venuereport.js');
      return draw({ slug, name: 'The Copper Tap', sample: true, ...venueReport(S.nights, S.sales) });
    }
    const r = await fetch(`/api/venue/${slug}/report${location.search.includes('test') ? '?test=1' : ''}`, { headers });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { app.innerHTML = `<div class="rp"><h1>Poker night report</h1><p>${H.esc(d.error || 'Could not load the report.')}</p></div>`; return; }
    draw(d);
  }

  async function save(body) {
    if (sample) {
      const m = (v) => (v === '' || v == null ? null : Math.max(0, Math.round(Number(v) || 0)));
      if ('baseline' in body) S.sales.baseline = m(body.baseline);
      if (body.code) { const v = m(body.sales); if (v == null) delete S.sales.nights[body.code]; else S.sales.nights[body.code] = v; }
      return load();
    }
    const r = await fetch(`/api/venue/${slug}/sales`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { alert('Could not save that number.'); return; }
    load();
  }

  function draw(d) {
    const T = d.totals, last = d.nights[0];
    const esc = H.esc;
    if (!last) {
      app.innerHTML = `<div class="rp">${head(d)}<div class="rp-card"><h2>No poker nights yet</h2><p class="muted">After your first game, this page shows who came, who came back, how long they stayed, and how the night’s sales compared.</p></div></div>`;
      return;
    }
    const max = Math.max(...d.nights.map((n) => n.players), 1);
    const liftLine = (n) => (n.lift == null ? '' : `<span class="${n.lift >= 0 ? 'up' : 'down'}">${n.lift >= 0 ? '+' : '−'}${money(Math.abs(n.lift))}</span>`);
    app.innerHTML = `<div class="rp">
      ${head(d)}
      <div class="rp-card">
        <div class="rp-when">${last.status === 'finished' ? 'Last poker night' : 'Tonight, still playing'} · ${day(last.startedAt)}, ${time(last.startedAt)}${last.endedAt ? `–${time(last.endedAt)}` : ''}${last.test ? ' · <b>TEST RUN</b>' : ''}</div>
        <div class="rp-tiles">
          <div><b>${last.players}</b><span>players</span></div>
          <div><b>${last.newPlayers}</b><span>new faces</span></div>
          <div><b>${last.returning}</b><span>came back</span></div>
          <div><b>${last.avgMinutes}<small> min</small></b><span>stayed on average</span></div>
          ${last.sponsor ? `<div><b>${last.messageViews}</b><span>times ${esc(last.sponsor)} was seen on a phone</span></div>` : ''}
          ${last.vouchers?.issued ? `<div><b>${last.vouchers.used}<small> of ${last.vouchers.issued}</small></b><span>prize vouchers used here so far</span></div>` : ''}
        </div>
        ${last.top.length ? `<div class="rp-top">${last.top.map((p) => `<span>${['🥇', '🥈', '🥉'][p.place - 1] || ''} ${esc(p.name)}</span>`).join('')}</div>` : ''}
        <div class="rp-sales">
          <label>Your sales that night <span class="rp-money">$<input inputmode="numeric" id="s-last" value="${last.sales ?? ''}" placeholder="type it in"></span></label>
          <label>A typical ${new Date(last.startedAt).toLocaleDateString('en-US', { weekday: 'long' })} before poker <span class="rp-money">$<input inputmode="numeric" id="s-base" value="${d.baseline ?? ''}" placeholder="type it in"></span></label>
          <div class="rp-lift">${last.lift == null ? '<span class="muted">Type both numbers to see the difference. Only you and us see them.</span>' : `That night: ${liftLine(last)} against a typical night${d.baseline ? ` (${last.lift >= 0 ? '+' : '−'}${Math.round(Math.abs(last.lift) / d.baseline * 100)}%)` : ''}.`}</div>
        </div>
      </div>

      <div class="rp-card">
        <h2>Every poker night</h2>
        <div class="rp-legend"><span class="sw new"></span>New faces <span class="sw back"></span>Came back</div>
        <div class="rp-rows">${d.nights.map((n) => `<div class="rp-row">
          <div class="rp-d">${day(n.startedAt)}${n.test ? ' <small>test</small>' : ''}</div>
          <div class="rp-bar"><i class="back" style="width:${n.returning / max * 100}%"></i><i class="new" style="width:${n.newPlayers / max * 100}%"></i><em>${n.players}</em></div>
          <div class="rp-m">${n.avgMinutes} min</div>
          <div class="rp-s"><input inputmode="numeric" data-code="${n.code}" value="${n.sales ?? ''}" placeholder="sales $" aria-label="Sales that night">${liftLine(n)}</div>
        </div>`).join('')}</div>
      </div>

      <div class="rp-card rp-sum">
        <div><b>${T.nights}</b><span>poker nights</span></div>
        <div><b>${T.avgPlayers}</b><span>players a night</span></div>
        <div><b>${T.uniquePlayers}</b><span>different people</span></div>
        <div><b>${T.regulars}</b><span>regulars (3+ nights)</span></div>
        <div><b>${T.playerHours}</b><span>hours of play</span></div>
        ${T.vouchersIssued ? `<div><b>${T.vouchersUsed}<small> of ${T.vouchersIssued}</small></b><span>prize vouchers used (winners back in)</span></div>` : ''}
        <div><b>${T.avgLift == null ? '–' : (T.avgLift >= 0 ? '+' : '−') + money(Math.abs(T.avgLift))}</b><span>sales vs a typical night${T.salesNights ? `, average of ${T.salesNights}` : ''}</span></div>
      </div>
      <p class="rp-foot">Player counts leave out house bots and test runs. “Came back” means the same person (by their sign-in) played an earlier night here. <a href="#" id="print">Print or save as PDF</a></p>
    </div>`;
    const num = (el) => el.value.replace(/[^0-9.]/g, '');
    app.querySelector('#s-last').onchange = (e) => save({ code: last.code, sales: num(e.target) });
    app.querySelector('#s-base').onchange = (e) => save({ baseline: num(e.target) });
    app.querySelectorAll('[data-code]').forEach((i) => (i.onchange = () => save({ code: i.dataset.code, sales: num(i) })));
    app.querySelector('#print').onclick = (e) => { e.preventDefault(); print(); };
  }

  function head(d) {
    return `${d.sample ? `<div class="rp-sample"><b>Sample report</b> with made-up numbers for a made-up bar. Type in the sales boxes to see how it works. <a href="/bars/#pilot">Get this for your bar →</a></div>` : ''}<div class="rp-head"><img src="/logo.svg" alt=""><div><small>Poker night report</small><h1>${H.esc(d.name || slug)}</h1></div>
      ${d.sample ? '' : `<a class="btn small" href="/tv/${slug}" target="_blank">The TV page</a>`}</div>`;
  }
  load();
}

// Eight Tuesday nights at a made-up bar: it starts small, word gets around, regulars come back.
function sampleData() {
  const counts = [9, 12, 13, 16, 18, 17, 21, 24];
  const names = ['Dana', 'Marcus', 'Priya', 'Tom', 'Rosa', 'Jake', 'Lena', 'Sam', 'Ivy', 'Carlos', 'Beth', 'Owen'];
  const tue = new Date(); tue.setHours(19, 0, 0, 0);
  tue.setDate(tue.getDate() - ((tue.getDay() + 7 - 2) % 7 || 7)); // the last Tuesday before today
  const seen = []; let next = 0;
  const nights = [], sales = { baseline: 1400, nights: {} };
  counts.forEach((n, i) => {
    const back = Math.min(seen.length, Math.round(n * Math.min(0.7, 0.3 + 0.07 * i)));
    const keys = [...seen.slice(0, back)];
    while (keys.length < n) { const k = 's' + next++; keys.push(k); seen.push(k); }
    const start = new Date(tue); start.setDate(tue.getDate() - 7 * (counts.length - 1 - i));
    const code = 'SAMP0' + i;
    nights.push({ code, name: 'Tuesday Hold’em', status: 'finished', sponsor: 'Hometown Brewing', startedAt: +start, endedAt: +start + (110 + i * 4) * 60000,
      players: keys.map((k, j) => ({ k, minutes: 55 + ((j * 37 + i * 11) % 75) })), optIns: 2 + i, messageViews: n * 9 + i * 3, minutes: 0,
      vouchers: { issued: 3, used: i === counts.length - 1 ? 1 : i % 3 === 1 ? 2 : 3 },
      top: [1, 2, 3].map((place) => ({ place, name: names[(i * 5 + place * 3) % names.length] })) });
    sales.nights[code] = 1400 + n * 36 + ((i * 97) % 140) - 70;
  });
  return { nights, sales };
}

