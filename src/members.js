// Members: people who signed up with their email. One Durable Object holds them all.
// Signing in = proving the email with a 6-digit code (typed in, so it works inside an installed phone app too).
// A member's identity IS a device identity (pid + token): the first device's pair becomes the member's, and
// any other device that signs in adopts that same pair. Signing out makes the device a fresh guest again.
import { DurableObject } from 'cloudflare:workers';
import { sha256Hex } from '../public/js/shuffle.js';
import { sendMail, mailReady } from './mail.js';
import { cleanText } from './table.js';

export const nameKey = (n) => String(n || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const RESERVED = ['abe', 'abes', 'abesden', 'admin', 'house', 'dealer', 'webpros', 'support'];
// Tables and tournaments ask here before seating a member: their claimed name, or claim the one they typed.
export async function seatName(env, pid, typed) {
  const r = await env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/seat-name', { method: 'POST', body: JSON.stringify({ pid, name: typed }) });
  return r.json().catch(() => ({ name: null }));
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const CODE_MS = 15 * 60000;
export const cleanEmail = (v) => {
  const e = String(v || '').trim().toLowerCase();
  return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e) ? e : null;
};
const same = (a, b) => {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
};

// Who is this device? The member with a finished profile, or null. (DEV=1 servers let guests play, for the bot tests.)
export async function whois(env, pid, token) {
  if (!env.MEMBERS) return null;
  const r = await env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/whois', { method: 'POST', body: JSON.stringify({ pid, token }) });
  const m = (await r.json()).member;
  return m && m.complete ? m : null;
}

export const US_STATE_CODES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
export const ageOn = (birthday, now = new Date()) => {
  const [y, mo, d] = birthday.split('-').map(Number);
  let a = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < mo || (now.getUTCMonth() + 1 === mo && now.getUTCDate() < d)) a--;
  return a;
};
// The profile every member fills in once: who they are, so prizes can be sent and ages checked.
export function cleanProfile(p = {}) {
  const t = (v, n) => cleanText(v, n);
  const birthday = String(p.birthday || '');
  const out = {
    first: t(p.first, 40), last: t(p.last, 40), birthday,
    street: t(p.street, 120), street2: t(p.street2, 120), city: t(p.city, 60),
    state: String(p.state || '').toUpperCase(), zip: String(p.zip || '').trim(), country: t(p.country, 60) || 'US',
    phone: String(p.phone || '').replace(/[^\d+()\-. ]/g, '').slice(0, 25), news: !!p.news,
  };
  if (!out.first || !out.last) return { error: 'Please give your first and last name' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || isNaN(Date.parse(birthday)) || ageOn(birthday) > 120) return { error: 'Please give your birthday' };
  if (ageOn(birthday) < 18) return { error: 'Abe’s Den is for people 18 and older' };
  if (!out.street || !out.city) return { error: 'Please give your mailing address' };
  if (out.country === 'US') {
    if (!US_STATE_CODES.includes(out.state)) return { error: 'Please choose your state' };
    if (!/^\d{5}(-\d{4})?$/.test(out.zip)) return { error: 'Please give a 5-digit ZIP code' };
  } else { out.state = 'XX'; out.zip = out.zip.slice(0, 12); }
  return { profile: out };
}

export class Members extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.env = env; }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    const b = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const S = this.ctx.storage;

    if (path === '/start') {
      const email = cleanEmail(b.email);
      if (!email) return json({ error: 'That email does not look right' }, 400);
      const now = Date.now();
      const old = await S.get('c:' + email);
      const sends = (old && now - old.first < 3600000 ? old.sends : 0) + 1;
      if (sends > 5) return json({ error: 'Too many codes for that email. Try again in an hour.' }, 429);
      const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
      await S.put('c:' + email, { hash: await sha256Hex(email + '|' + code), exp: now + CODE_MS, tries: 0, sends, first: sends === 1 ? now : old.first });
      const member = await S.get('e:' + email);
      if (!mailReady(this.env)) {
        if (this.env.DEV) return json({ ok: true, dev: code }); // local test server only
        return json({ error: 'Sign-up email is not switched on yet' }, 503);
      }
      await sendMail(this.env, {
        to: email,
        subject: `${code} is your Abe’s Den code`,
        text: `Your Abe’s Den ${member ? 'sign-in' : 'sign-up'} code is ${code}\n\nType it into the box in the app. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email.\n\nAbe’s Den · play chips only · https://abesden.com`,
        html: `<div style="font-family:Inter,Arial,sans-serif;max-width:440px;margin:auto;padding:24px;color:#15181d"><div style="font-weight:800;font-size:18px">♠ Abe’s Den</div><p>Your ${member ? 'sign-in' : 'sign-up'} code is</p><div style="font-size:34px;font-weight:800;letter-spacing:.12em;background:#f2f3f5;border-radius:12px;padding:14px;text-align:center">${code}</div><p style="color:#555">Type it into the box in the app. It works for 15 minutes. If you did not ask for this, ignore this email.</p></div>`,
      });
      return json({ ok: true, existing: !!member });
    }

    if (path === '/verify') {
      const email = cleanEmail(b.email);
      const c = email && await S.get('c:' + email);
      if (!c || Date.now() > c.exp) return json({ error: 'That code has run out. Ask for a new one.' }, 400);
      if (c.tries >= 5) return json({ error: 'Too many tries. Ask for a new code.' }, 429);
      if (!same(c.hash, await sha256Hex(email + '|' + String(b.code || '').replace(/\D/g, '')))) {
        c.tries++; await S.put('c:' + email, c);
        return json({ error: 'That code is not right' }, 400);
      }
      await S.delete('c:' + email);
      return this.signIn(email, b);
    }

    if (path === '/google') { // the worker calls this only after checking Google's signed token for this email
      const email = cleanEmail(b.email);
      if (!email) return json({ error: 'bad email' }, 400);
      return this.signIn(email, b);
    }
    return this.more(path, b);
  }

  // One email proven (by a typed code or by Google): sign this device in, making the member on first use.
  async signIn(email, b) {
    const S = this.ctx.storage;
    {
      let m = await S.get('e:' + email);
      if (!m) {
        const pid = String(b.pid || ''), token = String(b.token || '');
        if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
        if (await S.get('p:' + pid)) return json({ error: 'This device is signed in to another account. Sign out first.' }, 409);
        m = { email, pid, token, name: '', created: Date.now() };
        if (cleanText(b.name, 20)) await this.claimName(m, b.name); // taken: they pick another later
        await S.put('p:' + pid, email);
      }
      m.last = Date.now();
      await S.put('e:' + email, m);
      return json({ ok: true, email, pid: m.pid, token: m.token, name: m.name, created: m.created });
    }
  }

  // ----- unique player names (12-10): nm:<key> -> owner email. "Scott", "scott" and "S c o t t" are one name. -----
  async ensureNames() { // once: existing members keep their names, oldest account first
    const S = this.ctx.storage;
    if (await S.get('nmdone')) return;
    const all = [...(await S.list({ prefix: 'e:' })).values()].sort((a, b) => (a.created || 0) - (b.created || 0));
    for (const m of all) {
      const k = nameKey(m.name);
      if (k && !(await S.get('nm:' + k))) await S.put('nm:' + k, m.email);
    }
    await S.put('nmdone', Date.now());
  }
  async claimName(m, raw) { // -> { name } or { error, suggest }
    const S = this.ctx.storage;
    await this.ensureNames();
    const name = cleanText(raw, 20);
    const k = nameKey(name);
    if (!k) return { error: 'Pick a name with some letters or numbers in it.' };
    if (RESERVED.includes(k)) return { error: 'That name is kept for the house. Pick another.' };
    const owner = await S.get('nm:' + k);
    if (owner && owner !== m.email) {
      let suggest = '';
      for (let i = 2; i < 200 && !suggest; i++) { const t = (name.slice(0, 20 - String(i).length) + i); if (!(await S.get('nm:' + nameKey(t)))) suggest = t; }
      return { error: `${name} is taken. Try another name${suggest ? `, like ${suggest}` : ''}.`, suggest };
    }
    const oldK = nameKey(m.name);
    if (oldK && oldK !== k && (await S.get('nm:' + oldK)) === m.email) await S.delete('nm:' + oldK);
    await S.put('nm:' + k, m.email);
    m.name = name;
    return { name };
  }

  async more(path, b) {
    const S = this.ctx.storage;

    if (path === '/seat-name') { // a table or tournament seats a member under their own name: { pid, name } -> { name }
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m) return json({ name: null }); // not a member (local test guests)
      await this.ensureNames();
      if (m.name && (await S.get('nm:' + nameKey(m.name))) === email) return json({ name: m.name });
      const r = await this.claimName(m, b.name || m.name);
      if (r.error) return json(r, 409);
      await S.put('e:' + email, m);
      return json({ name: m.name });
    }

    if (path === '/whois') { // { pid, token } -> the member, if this pair belongs to one
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m || !same(m.token, String(b.token || ''))) return json({ member: null });
      const p = m.profile;
      return json({ member: { email: m.email, name: m.name, created: m.created, complete: !!p, organizer: !!m.organizer, admin: !!m.admin,
        profile: p ? { ...p, age: ageOn(p.birthday) } : null } });
    }

    if (path === '/profile') {
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m || !same(m.token, String(b.token || ''))) return json({ error: 'Not signed in' }, 403);
      const r = cleanProfile(b.profile);
      if (r.error) return json({ error: r.error }, 400);
      m.profile = { ...r.profile, at: Date.now() };
      if (cleanText(b.name, 20) && nameKey(b.name) !== nameKey(m.name)) { // a taken name doesn't block the profile
        const r = await this.claimName(m, b.name);
        if (r.error) { await S.put('e:' + email, m); return json({ ok: true, nameError: r.error, name: m.name }); }
      }
      await S.put('e:' + email, m);
      return json({ ok: true, name: m.name });
    }

    if (path === '/name') {
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m || !same(m.token, String(b.token || ''))) return json({ error: 'Not signed in' }, 403);
      const r = await this.claimName(m, b.name);
      if (r.error) return json(r, 409);
      await S.put('e:' + email, m);
      return json({ ok: true, name: m.name });
    }

    if (path === '/organizer') { // admin: { email, on } lets this member start tables and tournaments
      const m = await S.get('e:' + String(b.email || '').toLowerCase());
      if (!m) return json({ error: 'No member with that email' }, 404);
      m.organizer = !!b.on; await S.put('e:' + m.email, m);
      return json({ ok: true, organizer: m.organizer });
    }

    if (path === '/admin-flag') { // admin: { email, on } makes this member an admin (the /admin page by their own sign-in)
      const m = await S.get('e:' + String(b.email || '').toLowerCase());
      if (!m) return json({ error: 'No member with that email' }, 404);
      m.admin = !!b.on; await S.put('e:' + m.email, m);
      return json({ ok: true, admin: m.admin });
    }

    // ----- rankings: points from the always-open public tournaments -----
    // One point for every player you outlast (a win at a full table of 9 = 8 points, heads-up = 1). Kept all-time and
    // per month (UTC). Only members count; players show by their table name, never email.
    if (path === '/results') {
      if (await S.get('rr:' + b.code)) return json({ ok: true, dup: true });
      await S.put('rr:' + b.code, Date.now());
      const field = Number(b.field) || 0;
      if (field < 2) return json({ ok: true, skipped: 'fewer than 2 players' });
      const month = new Date().toISOString().slice(0, 7);
      for (const p of b.places || []) {
        const email = await S.get('p:' + String(p.pid || ''));
        if (!email) continue;
        const r = (await S.get('rk:' + email)) || { all: {}, m: {} };
        r.name = String(p.name || r.name || 'Player').slice(0, 20);
        const add = (x) => { x.pts = (x.pts || 0) + Math.max(0, field - p.place); x.played = (x.played || 0) + 1;
          if (p.place === 1) x.wins = (x.wins || 0) + 1; if (p.place <= 3 && field >= 4) x.podium = (x.podium || 0) + 1; };
        add(r.all); r.m[month] = r.m[month] || {}; add(r.m[month]);
        r.last = Date.now();
        await S.put('rk:' + email, r);
      }
      return json({ ok: true });
    }
    if (path === '/rankings') { // { pid?, period: 'month'|'all' } -> the top 25 and where this member stands
      const month = new Date().toISOString().slice(0, 7);
      const rows = [...(await S.list({ prefix: 'rk:' })).entries()].map(([k, r]) => ({ email: k.slice(3), name: r.name, ...(b.period === 'all' ? r.all : r.m[month] || {}) }))
        .filter((r) => r.played).sort((a, b2) => (b2.pts || 0) - (a.pts || 0) || (b2.wins || 0) - (a.wins || 0) || (a.played || 0) - (b2.played || 0));
      const mine = b.pid ? await S.get('p:' + String(b.pid)) : null;
      const clean = (r, i) => ({ rank: i + 1, name: r.name, pts: r.pts || 0, wins: r.wins || 0, podium: r.podium || 0, played: r.played || 0, me: !!mine && r.email === mine });
      const all = rows.map(clean);
      return json({ period: b.period === 'all' ? 'all' : 'month', month, top: all.slice(0, 25), me: all.find((r) => r.me) || null, players: all.length });
    }

    if (path === '/list') { // admin
      const rows = [...(await S.list({ prefix: 'e:' })).values()].map(({ token, pid, profile: p, ...m }) => ({ ...m,
        profile: p ? { name: `${p.first} ${p.last}`, state: p.state, city: p.city, age: ageOn(p.birthday), news: p.news, phone: p.phone } : null }))
        .sort((a, b) => b.created - a.created);
      return json({ members: rows });
    }
    return json({ error: 'not found' }, 404);
  }
}
