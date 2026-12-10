// A prize voucher: /v/CODE/TOKEN. The winner shows this screen at the sponsor; the staff hold the button to mark it
// used, on the winner's own phone. The ticking clock and moving shine show it is live, not a screenshot.
let H, timer = null;
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const ord = (n) => ['1st', '2nd', '3rd'][n - 1] || `${n}th`;

export async function openVoucher(code, token, helpers) {
  H = helpers;
  const app = document.getElementById('app');
  document.title = 'Prize voucher · Abe’s Den';
  app.innerHTML = '<div class="vch"><p class="muted">Loading your voucher…</p></div>';
  const url = `/api/m/${code}/voucher/${token}`;
  const r = await fetch(url);
  const v = await r.json().catch(() => ({}));
  if (!r.ok) { app.innerHTML = `<div class="vch"><div class="vcard bad"><h1>Voucher not found</h1><p>${H.esc(v.error || 'Check the link in your email.')}</p></div></div>`; return; }
  draw(v);

  function draw(v) {
    const expired = !v.usedAt && v.now > v.expires;
    const state = v.usedAt ? 'used' : expired ? 'expired' : 'live';
    app.innerHTML = `<div class="vch">
      <div class="vcard ${state}">
        <div class="vtop">${v.hasLogo ? `<img src="/api/m/${v.code}/logo" alt="">` : ''}<div><small>Prize voucher</small><b>${H.esc(v.sponsor)}</b></div></div>
        ${v.test ? '<div class="vtest">TEST RUN: not a real prize</div>' : ''}
        <div class="vprizeline">${H.esc(v.prize)}</div>
        <div class="vwho">for <b>${H.esc(v.player)}</b> · ${ord(v.place)} place in ${H.esc(v.name)}</div>
        <div class="vcode">${v.short}</div>
        ${state === 'live' ? `<div class="vclock" id="vclock"></div><div class="vshine"></div>` : ''}
        ${state === 'used' ? `<div class="vstamp">USED<small>${when(v.usedAt)}</small></div>` : ''}
        ${state === 'expired' ? `<div class="vstamp grey">EXPIRED<small>${day(v.expires)}</small></div>` : ''}
        <div class="vfine">Use at <b>${H.esc(v.redeemAt)}</b>${state === 'live' ? ` · good until ${day(v.expires)}` : ''}</div>
      </div>
      ${state === 'live' ? `<div class="vstaff"><p><b>Staff:</b> give the prize, then hold the button until it fills. It can only be used once.</p>
        <button class="vhold" id="vhold"><i></i><span>Hold to mark used</span></button></div>
        <p class="vnote">Winner: show this screen at ${H.esc(v.redeemAt)}. Don’t tap the button yourself.</p>` : ''}
      <p class="vfoot"><img src="/logo.svg" alt=""> Won playing on <a href="/">Abe’s Den</a> · free poker nights, play chips only</p>
    </div>`;
    clearInterval(timer);
    const clock = app.querySelector('#vclock');
    if (clock) { const tick = () => { clock.textContent = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }; tick(); timer = setInterval(tick, 1000); }
    const hold = app.querySelector('#vhold');
    if (hold) {
      let t0 = 0, raf = 0;
      const fill = hold.querySelector('i');
      const stop = () => { cancelAnimationFrame(raf); t0 = 0; fill.style.width = '0%'; };
      const step = async () => {
        const p = Math.min(1, (performance.now() - t0) / 1500);
        fill.style.width = p * 100 + '%';
        if (p < 1) { raf = requestAnimationFrame(step); return; }
        hold.disabled = true; hold.querySelector('span').textContent = 'Marking used…';
        const rr = await fetch(url + '/use', { method: 'POST' });
        const j = await rr.json().catch(() => ({}));
        if (navigator.vibrate) navigator.vibrate(80);
        draw(rr.ok ? j : (j.voucher || v));
      };
      const start = (e) => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(step); };
      hold.addEventListener('pointerdown', start);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => hold.addEventListener(ev, () => { if (!hold.disabled) stop(); }));
      hold.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
}
