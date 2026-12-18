// Sponsor a game, self-serve (12-10): a business fills in /sponsors/start/, pays by card (Stripe Checkout), and the
// game night(s) make themselves. Players never pay: the sponsor pays for the game night, the prize is a voucher used at
// the sponsor's own place. Pattern copied from Sign & Son: a pending order, Checkout, then the SAME idempotent finish
// from the return page (/api/sponsor/confirm) and from the signed webhook (/api/stripe/webhook).
// While the Stripe key is a TEST key every game it makes is a test run (hidden from the public list).
import { sendMail, mailReady } from './mail.js';
import { cleanVenue } from './tourney.js';

// Prices in cents. Change here; the page reads them from /api/sponsor/plans.
export const PLANS = {
  one: { nights: 1, cents: 4900, label: 'One game night' },
  four: { nights: 4, cents: 14900, label: 'Four game nights, one a week' },
};
const WEEK = 7 * 86400000;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const lobbyOf = (env) => env.LOBBY.get(env.LOBBY.idFromName('lobby'));
const lpost = async (env, path, body) => (await lobbyOf(env).fetch('https://lobby' + path, { method: 'POST', body: JSON.stringify(body) })).json();
// Test mode: a sk_test_ key, or STRIPE_MODE=test (older Stripe keys like sk_0G7a... don't say test in the name).
const isTestKey = (env) => env.STRIPE_MODE === 'test' || /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || '');

function cleanOrder(b) {
  const o = {
    business: txt(b.business, 60), email: txt(b.email, 120).toLowerCase(), url: txt(b.url, 200), phone: txt(b.phone, 30),
    plan: PLANS[b.plan] ? b.plan : '', game: txt(b.game, 60), startAt: Math.floor(Number(b.startAt) || 0),
    prizes: [b.p1, b.p2, b.p3].map((p) => txt(p, 120)).filter(Boolean), value: Math.max(0, Math.min(100000, Math.round(Number(b.value) || 0))),
    redeemAt: txt(b.redeemAt, 80), alone: b.alone === 'win' ? 'win' : 'cancel', offer: txt(b.offer, 240), adText: txt(b.adText, 140), venue: cleanVenue(b.venue || b.business),
    agree: !!b.agree,
  };
  if (!/^https:\/\/[^\s<>"]{3,200}$/.test(o.url)) o.url = '';
  const logo = typeof b.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]{20,200000}$/.test(b.logo) ? b.logo : null;
  let err = '';
  if (!o.business) err = 'Please enter your business name.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) err = 'Please enter a good email address.';
  else if (!o.plan) err = 'Please pick a package.';
  else if (!o.prizes.length) err = 'Please enter at least a 1st place prize.';
  else if (!o.redeemAt) err = 'Please say where winners use their voucher.';
  else if (!(o.startAt > Date.now() + 2 * 3600000 && o.startAt < Date.now() + 120 * 86400000)) err = 'Pick a start time at least 2 hours from now and within 4 months.';
  else if (!o.agree) err = 'Please tick the box to agree to the sponsor terms.';
  else if (!o.venue) err = 'Please enter a business name with a few letters in it.';
  return { o, logo, err };
}

// The one place a sponsored tournament is made (the admin form uses it too).
export async function makeSponsored(env, { newCode, pid, tokenHash, settings, sponsor, logo }) {
  for (let tries = 0; tries < 5; tries++) {
    const code = newCode();
    const t = await env.TABLE.get(env.TABLE.idFromName(code)).fetch('https://table/info');
    if (t.status !== 404) continue;
    const r = await env.TOURNEY.get(env.TOURNEY.idFromName(code)).fetch('https://tourney/init', {
      method: 'POST', body: JSON.stringify({ code, pid, tokenHash, settings: settings || {}, sponsor: sponsor || {}, logo: logo || null }),
    });
    if (r.status !== 200) continue;
    if (sponsor.venue) await lpost(env, '/venue-add', { slug: sponsor.venue, name: String(sponsor.name || '').slice(0, 60), code, startAt: Number(sponsor.startAt) || 0 });
    return code;
  }
  throw new Error('Could not make the tournament');
}

async function stripe(env, path, form) {
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? form.toString() : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || 'Could not reach the card processor.');
  return j;
}

// One night's settings from an order (first nights and free re-runs alike).
function night(o, startAt) {
  return {
    sponsor: { name: o.business, url: o.url, prizes: o.prizes, value: o.value, offer: o.offer, adText: o.adText, optIn: true,
      voucher: true, redeemAt: o.redeemAt, voucherDays: 30, alone: o.alone, venue: o.venue, startAt, test: !!o.test, selfServe: o.id },
    settings: { name: o.game || `${o.business} Poker Night`, maxPlayers: 90, levelMinutes: 8, tableSize: 9, bb: 20, sb: 10, startStack: 3000, turnSeconds: 30, proofs: 'end', public: true },
  };
}

// Paid: make the nights (once), a report key, mail the sponsor and the team. Safe to call any number of times.
async function finish(env, newCode, id) {
  const took = await lpost(env, '/so-take', { id });
  if (took.done) return took.done;
  if (!took.order) throw new Error(took.error || 'No such order');
  const o = took.order;
  try {
    const plan = PLANS[o.plan];
    const pid = 'sp' + hex(8);
    const tokenHash = hex(32); // nobody holds this host token: the game starts itself at startAt
    const codes = [];
    for (let i = 0; i < plan.nights; i++) {
      const startAt = o.startAt + i * WEEK;
      codes.push({ code: await makeSponsored(env, { newCode, pid, tokenHash, ...night(o, startAt), logo: took.logo }), startAt });
    }
    const { key } = await lpost(env, '/venue-key', { slug: o.venue });
    const done = { codes, venue: o.venue, key, test: !!o.test };
    await lpost(env, '/so-done', { id, done });
    await mailOut(env, o, done).catch((e) => console.log('sponsor mail failed', e.message));
    return done;
  } catch (e) {
    await lpost(env, '/so-undo', { id });
    throw e;
  }
}

// /admin "Check with Stripe": the payment state of one order, and the games made if it was paid but never finished.
export async function checkOrder(env, newCode, id) {
  if (!/^so[a-f0-9]{20}$/.test(id)) return { error: 'Bad order id' };
  const { order } = await (await lobbyOf(env).fetch('https://lobby/so-get?id=' + id)).json();
  if (!order) return { error: 'No such order' };
  if (order.status === 'done') return { status: 'done' };
  if (!order.sid) return { error: 'No Stripe checkout is saved for this order (orders from before 12-18 have none). Look it up in Stripe by their email.' };
  let s;
  try { s = await stripe(env, 'checkout/sessions/' + order.sid); } catch (e) { return { error: e.message + (order.test !== isTestKey(env) ? ' (this order was made in ' + (order.test ? 'test' : 'live') + ' mode)' : '') }; }
  if (s.payment_status !== 'paid') return { status: 'unpaid', stripe: s.status }; // open = still on the card page, expired = gave up
  try { await finish(env, newCode, id); return { status: 'done', made: true }; } catch (e) { return { error: 'Paid, but the games could not be made: ' + e.message }; }
}

async function mailOut(env, o, d, rerun = false) {
  if (!mailReady(env)) return;
  const base = 'https://abesden.com';
  const when = (t) => new Date(t).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: o.tz || 'America/Denver', timeZoneName: 'short' });
  const lines = [
    ...d.codes.map((c, i) => `Night ${i + 1}: ${when(c.startAt)}\n  Players join here: ${base}/m/${c.code}\n  Official rules: ${base}/rules?m=${c.code}`),
    '', `Your TV address (put it on the bar TV, it always shows your current or next game): ${base}/tv/${d.venue}`,
    `Your private report link (players, time played, vouchers used): ${base}/report/${d.venue}#k=${d.key}`,
  ];
  await sendMail(env, { to: o.email, subject: `${d.test ? '[TEST] ' : ''}${rerun ? 'Your free re-run night is set up' : 'Your Abe’s Den game night is set up'}`,
    text: `Thanks for sponsoring a game on Abe’s Den!\n\n${lines.join('\n')}\n\nPrizes: ${o.prizes.map((p, i) => `${['1st', '2nd', '3rd'][i]}: ${p}`).join(', ')}\nWinners get a voucher to use at ${o.redeemAt}. They show it on their phone; your staff hold the button to mark it used.\n\nKeep this email: the report link is private to you. Questions? Just reply.\n\nAbe’s Den · ${base}`,
    replyTo: 'hello@webpros.net' });
  const team = (await (await lobbyOf(env).fetch('https://lobby/contact-to-get')).json()).to || env.CLAIMS_TO;
  if (team) await sendMail(env, { to: team, replyTo: o.email, subject: `${d.test ? '[TEST] ' : ''}${rerun ? 'Free re-run booked' : 'New sponsor'}: ${o.business} (${rerun ? 'one night, no charge' : PLANS[o.plan].label})`,
    text: `${o.business} <${o.email}> ${o.phone || ''}\n${rerun ? 'Free re-run of a cancelled night (no charge)' : `Paid: $${(PLANS[o.plan].cents / 100).toFixed(2)}${d.test ? ' (TEST card)' : ''}`}\nVouchers used at: ${o.redeemAt}\n\n${lines.join('\n')}\n\nClose a game from /admin if anything looks wrong.` });
}

export async function sponsorRoute(request, env, url, { newCode }) {
  const path = url.pathname;
  if (path === '/api/sponsor/plans') return json({ plans: PLANS, ready: !!env.STRIPE_SECRET_KEY, test: isTestKey(env) });

  if (path === '/api/sponsor/checkout' && request.method === 'POST') {
    if (!env.STRIPE_SECRET_KEY) return json({ error: 'Card payments are not set up yet. Please use the contact form.' }, 503);
    const b = await request.json().catch(() => ({}));
    if (b.website) return json({ error: 'Please try again.' }, 400); // the hidden box only robots fill in
    const { o, logo, err } = cleanOrder(b);
    if (err) return json({ error: err }, 400);
    o.tz = /^[A-Za-z_]+\/[A-Za-z_\/]+$/.test(String(b.tz || '')) ? String(b.tz).slice(0, 40) : 'America/Denver';
    o.test = isTestKey(env);
    o.id = 'so' + hex(10);
    o.venue = (await lpost(env, '/venue-free', { slug: o.venue })).slug; // never someone else's TV address
    const plan = PLANS[o.plan];
    await lpost(env, '/so-put', { order: o, logo });
    const origin = url.origin;
    const f = new URLSearchParams();
    f.set('mode', 'payment');
    f.set('success_url', `${origin}/sponsors/thanks/?o=${o.id}&s={CHECKOUT_SESSION_ID}`);
    f.set('cancel_url', `${origin}/sponsors/start/?back=1`);
    f.set('customer_email', o.email);
    f.set('client_reference_id', o.id);
    f.set('metadata[order]', o.id);
    f.set('line_items[0][quantity]', '1');
    f.set('line_items[0][price_data][currency]', 'usd');
    f.set('line_items[0][price_data][unit_amount]', String(plan.cents));
    f.set('line_items[0][price_data][product_data][name]', `Abe’s Den sponsored game: ${plan.label}`);
    f.set('line_items[0][price_data][product_data][description]', `${o.business}. Free for players; prizes are vouchers used at ${o.redeemAt}.`.slice(0, 300));
    f.set('payment_intent_data[statement_descriptor_suffix]', 'ABES DEN');
    f.set('payment_intent_data[metadata][order]', o.id);
    if (env.DEV && env.STRIPE_SECRET_KEY === 'sk_test_dev') return json({ url: null, dev: o.id, venue: o.venue }); // local tests only: no Stripe call
    try {
      const s = await stripe(env, 'checkout/sessions', f);
      await lpost(env, '/so-sid', { id: o.id, sid: s.id });
      return json({ url: s.url });
    } catch (e) { return json({ error: e.message }, 503); }
  }

  if (path === '/api/sponsor/confirm' && request.method === 'POST') { // the return page; the order id + session id must match
    const b = await request.json().catch(() => ({}));
    const id = String(b.o || ''), sid = String(b.s || '');
    if (!/^so[a-f0-9]{20}$/.test(id) || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sid)) return json({ error: 'This link is not complete.' }, 400);
    let s;
    try { s = await stripe(env, 'checkout/sessions/' + sid); } catch (e) { return json({ error: e.message }, 503); }
    if (s.metadata?.order !== id) return json({ error: 'This link is not complete.' }, 400);
    if (s.payment_status !== 'paid') return json({ waiting: true, error: 'The payment has not gone through yet.' }, 409);
    try {
      const d = await finish(env, newCode, id);
      return json({ ok: true, ...d });
    } catch (e) { console.log('sponsor finish failed', e.message); return json({ error: 'Paid, but the game could not be made just now. We have been told and will fix it.' }, 503); }
  }

  if (path === '/api/sponsor/rerun' && request.method === 'POST') { // a sponsor books the free night a cancelled one earned
    const b = await request.json().catch(() => ({}));
    const id = String(b.o || ''), key = String(b.k || '');
    if (!/^so[a-f0-9]{20}$/.test(id) || !/^[a-f0-9]{16}$/.test(key)) return json({ error: 'This link is not complete. Please use the one in your email.' }, 400);
    if (!b.startAt) return json(await lpost(env, '/so-rr-info', { id, key })); // just looking
    const startAt = Math.floor(Number(b.startAt) || 0);
    if (!(startAt > Date.now() + 2 * 3600000 && startAt < Date.now() + 120 * 86400000)) return json({ error: 'Pick a time at least 2 hours from now and within 4 months.' }, 400);
    const took = await lpost(env, '/so-rr-take', { id, key });
    if (!took.order) return json({ error: took.error || 'Could not book it' }, 409);
    const o = took.order;
    try {
      const code = await makeSponsored(env, { newCode, pid: 'sp' + hex(8), tokenHash: hex(32), ...night(o, startAt), logo: took.logo });
      await lpost(env, '/so-rr-done', { id, key, night: { code, startAt } });
      const d = { codes: [{ code, startAt }], venue: o.venue, key: o.done?.key, test: !!o.test };
      await mailOut(env, o, d, true).catch((e) => console.log('rerun mail failed', e.message));
      return json({ ok: true, ...d });
    } catch (e) {
      await lpost(env, '/so-rr-undo', { id, key });
      console.log('rerun failed', e.message);
      return json({ error: 'Could not set it up just now. Please try again.' }, 503);
    }
  }

  if (path === '/api/stripe/webhook' && request.method === 'POST') {
    if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: 'not set up' }, 503);
    const raw = await request.text();
    if (!(await verifySig(raw, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET).catch(() => false))) return json({ error: 'bad signature' }, 400);
    let ev;
    try { ev = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }
    if (ev.type === 'checkout.session.completed' && ev.data?.object?.payment_status === 'paid') {
      const id = ev.data.object.metadata?.order;
      if (id && /^so[a-f0-9]{20}$/.test(id)) {
        try { await finish(env, newCode, id); } catch (e) { console.log('webhook finish failed', e.message); return json({ error: 'handler error' }, 500); } // 500: Stripe retries
      }
    }
    return json({ received: true });
  }
  return null;
}

async function verifySig(raw, header, secret) {
  if (!header) return false;
  const kv = {};
  for (const part of header.split(',')) { const i = part.indexOf('='); if (i > 0) (kv[part.slice(0, i)] ||= []).push(part.slice(i + 1)); }
  const t = kv.t?.[0];
  if (!t || !kv.v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(t + '.' + raw)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return kv.v1.some((v) => v.length === mac.length && [...v].reduce((d, c, i) => d | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}
