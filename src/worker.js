// Abe’s Den: routes requests to tables (Durable Objects), the public lobby, and the app files.
import { isListed } from './listed.js';
import { DurableObject } from 'cloudflare:workers';
import { Table } from './table.js';
import { Members, whois } from './members.js';
import { sendMail, mailReady } from './mail.js';
import { Tourney, cleanVenue } from './tourney.js';
import { sha256Hex } from '../public/js/shuffle.js';
import { googleEmail } from './google.js';
import { venueReport } from '../public/js/venuereport.js';
import { sponsorRoute, makeSponsored, checkOrder } from './sponsor.js';

export { Table, Tourney, Members };

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.hostname === 'www.abesden.com') return Response.redirect('https://abesden.com' + url.pathname + url.search, 301);
    // Admin: a signed-in member with the admin flag (the /admin page sends its x-pid/x-token), or the server key
    // in a header (scripts only; the key is never put in a link any more).
    let adminMemo;
    const isAdmin = async () => {
      if (adminMemo !== undefined) return adminMemo;
      const key = request.headers.get('x-admin-key') || '';
      if (env.ADMIN_KEY && key.length >= 20 && timingSafe(key, env.ADMIN_KEY)) return (adminMemo = true);
      const pid = request.headers.get('x-pid') || '', token = request.headers.get('x-token') || '';
      adminMemo = !!(pid && token.length >= 20 && (await whois(env, pid, token))?.admin);
      return adminMemo;
    };

    if (path === '/api/tables' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
      const pid = String(body.pid || '');
      const token = String(body.token || '');
      if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
      const who = await whois(env, pid, token);
      if (!env.DEV && !who) return json({ error: 'Sign in to make a table. It is free: just your email.' }, 403);
      // Only organizers (members the admin switched on) make tables (12-03). Anyone else gets a private
      // practice table against bots, nothing more.
      // 12-09: only admins start games for now (organizers too, later, once Scott decides how).
      if (!who?.admin && !(await isAdmin()) && !env.DEV) {
        if (!body.practice) return json({ error: 'Starting your own game is not open yet. Take a seat at a public tournament, or practice against bots.' }, 403);
        body.settings = { mode: 'cash', name: 'Practice', bb: 20, sb: 10, startStack: 2000, maxSeats: 6, turnSeconds: 60, proofs: 'hand', public: false };
      }
      // Table names are unique among open games (12-10): no two "Friday Game"s in the list.
      const tname = String(body.settings?.name || '').trim();
      if (tname && !body.practice && tname.toLowerCase() !== 'practice') {
        const open = (await (await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/list')).json()).tables || [];
        const k = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const taken = json({ error: `A game called ${tname} is open already. Pick another name.` }, 409);
        if (open.some((t) => t.status !== 'finished' && k(t.name) === k(tname))) return taken;
        // empty tables aren't on the public list: the Lobby remembers who has each name (tn:key) and we ask that table
        const held = await (await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/tname', { method: 'POST', body: JSON.stringify({ key: k(tname) }) })).json();
        if (held.code) {
          const r = await env.TABLE.get(env.TABLE.idFromName(held.code)).fetch('https://table/info');
          const info = r.ok ? await r.json().catch(() => null) : null;
          if (info && info.status !== 'finished') return taken;
        }
        body.tnameKey = k(tname);
      }
      const tokenHash = await sha256Hex(token);
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        const stub = env.TABLE.get(env.TABLE.idFromName(code));
        const r = await stub.fetch('https://table/init', {
          method: 'POST', body: JSON.stringify({ code, pid, tokenHash, settings: body.settings || {} }),
        });
        if (r.status === 200) {
          if (body.tnameKey) await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/tname', { method: 'POST', body: JSON.stringify({ key: body.tnameKey, code }) });
          return json({ code });
        }
      }
      return json({ error: 'Could not make a table, try again' }, 503);
    }

    // Sign in with Google (shown only when GOOGLE_CLIENT_ID is set): the browser sends Google's signed token.
    if (path === '/api/auth/config') return json({ google: url.hostname === 'abesden.com' && env.GOOGLE_CLIENT_ID || null });
    if (path === '/api/auth/google' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      let who = null;
      try { who = await googleEmail(b.credential, env.GOOGLE_CLIENT_ID); } catch (e) { console.log('google check', e.message); }
      if (!who) return json({ error: 'Google sign-in did not work. Try again, or use your email.' }, 401);
      return env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/google', {
        method: 'POST', body: JSON.stringify({ email: who.email, pid: b.pid, token: b.token, name: b.name || who.name }),
      });
    }

    // Members: sign up / sign in by a code sent to the email address.
    const au = path.match(/^\/api\/(auth\/start|auth\/verify|me|me\/name|me\/profile)$/);
    if (au && request.method === 'POST') {
      const op = { 'auth/start': '/start', 'auth/verify': '/verify', me: '/whois', 'me/name': '/name', 'me/profile': '/profile' }[au[1]];
      const body = await request.text();
      if (op === '/start') { // a little per-address limit on top of the per-email one
        const ip = request.headers.get('cf-connecting-ip') || '';
        if (env.LOBBY && !env.DEV) {
          const r = await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/rate', { method: 'POST', body: JSON.stringify({ key: 'ip:' + ip, max: 20 }) });
          if (r.status === 429) return json({ error: 'Too many tries from here. Try again later.' }, 429);
        }
      }
      try {
        return await env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members' + op, { method: 'POST', body });
      } catch (e) { console.log('members error', e.message); return json({ error: 'Could not send the email, try again' }, 503); }
    }

    if (path === '/api/tourneys' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
      const pid = String(body.pid || '');
      const token = String(body.token || '');
      if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
      const who = await whois(env, pid, token);
      if (!env.DEV && !who) return json({ error: 'Sign in to make a tournament. It is free: just your email.' }, 403);
      if (!who?.organizer && !who?.admin && !(await isAdmin()) && !env.DEV) return json({ error: 'Only the organizer can start tournaments right now.' }, 403);
      const tokenHash = await sha256Hex(token);
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        // One code space for tables and tournaments: skip a code a table already uses.
        const t = await env.TABLE.get(env.TABLE.idFromName(code)).fetch('https://table/info');
        if (t.status !== 404) continue;
        const r = await env.TOURNEY.get(env.TOURNEY.idFromName(code)).fetch('https://tourney/init', {
          method: 'POST', body: JSON.stringify({ code, pid, tokenHash, settings: body.settings || {} }),
        });
        if (r.status === 200) return json({ code });
      }
      return json({ error: 'Could not make the tournament, try again' }, 503);
    }

    const rtc = path.match(/^\/api\/rtc\/([A-Z0-9]{6})\/(push|pull|renegotiate|close)$/i);
    if (rtc && request.method === 'POST') return relay(env, rtc[1].toUpperCase(), rtc[2], request);

    const mm = path.match(/^\/api\/m\/([A-Z0-9]{6})(\/.*)?$/i);
    if (mm) {
      const sub = mm[2] || '/info';
      if (!/^\/(info|ws|logo|voucher\/[a-f0-9]{24}(\/use)?)$/.test(sub)) return json({ error: 'not found' }, 404);
      const inner = new URL(`https://tourney${sub}`);
      inner.search = url.search;
      const r = await env.TOURNEY.get(env.TOURNEY.idFromName(mm[1].toUpperCase())).fetch(new Request(inner, request));
      if (sub === '/ws' || sub === '/logo') return r;
      const res = new Response(r.body, r);
      res.headers.set('cache-control', 'no-store');
      return res;
    }

    const m = path.match(/^\/api\/t\/([A-Z0-9]{6})(\/.*)?$/i);
    if (m) {
      const code = m[1].toUpperCase();
      const sub = m[2] || '/info';
      if (!/^\/(info|ws|hands(\/\d+)?)$/.test(sub)) return json({ error: 'not found' }, 404);
      const stub = env.TABLE.get(env.TABLE.idFromName(code));
      const inner = new URL(`https://table${sub}`);
      inner.search = url.search;
      const r = await stub.fetch(new Request(inner, request));
      if (sub === '/ws') return r;
      const res = new Response(r.body, r);
      res.headers.set('cache-control', 'no-store');
      res.headers.set('access-control-allow-origin', '*'); // proofs are public: anyone may check them
      return res;
    }

    // The contact form (abesden.com/contact/): kept as a ticket in the Lobby, emailed to whoever /admin says, copy to the sender.
    if (path === '/api/contact' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      if (b.website) return json({ ok: true, no: 0 }); // the hidden field only robots fill in
      const t = cleanTicket(b);
      if (t.error) return json(t, 400);
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
      if (!env.DEV) {
        const ip = request.headers.get('cf-connecting-ip') || '';
        const r = await lobby.fetch('https://lobby/rate', { method: 'POST', body: JSON.stringify({ key: 'contact:' + ip, max: 5 }) });
        if (r.status === 429) return json({ error: 'That is a lot of messages from here. Try again in an hour.' }, 429);
      }
      const { no, to } = await (await lobby.fetch('https://lobby/ticket-add', { method: 'POST', body: JSON.stringify(t) })).json();
      const mailed = { team: false, copy: false };
      if (mailReady(env)) {
        const lines = [`Ticket #${no} · ${ABOUT[t.about]}`, '', `From: ${t.name} <${t.email}>`, t.business ? `Business: ${t.business}` : null, t.phone ? `Phone: ${t.phone}` : null, `Sent from: ${t.page || 'the contact page'}`, '', t.message, '', 'Reply to this email to answer them. Every ticket: https://abesden.com/admin'].filter((x) => x != null);
        try { await sendMail(env, { to: to || env.CLAIMS_TO, subject: `[Abe’s Den #${no}] ${ABOUT[t.about]}: ${t.name}`, text: lines.join('\n'), replyTo: t.email }); mailed.team = true; } catch {}
        try { await sendMail(env, { to: t.email, subject: `We got your message (Abe’s Den #${no})`, text: `Hi ${t.name},\n\nThanks for writing to Abe’s Den. A person will answer you by email, usually within a day. Your ticket number is #${no}.\n\nWhat you sent:\n\n${t.message}\n\nAbe’s Den · https://abesden.com` }); mailed.copy = true; } catch {}
        await lobby.fetch('https://lobby/ticket-set', { method: 'POST', body: JSON.stringify({ no, mailed }) });
      }
      return json({ ok: true, no });
    }

    if (path.startsWith('/api/admin/') && !(await isAdmin())) return json({ error: 'Not allowed' }, 403);
    if (path === '/api/admin/tickets') return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/tickets');
    if (path === '/api/admin/ticket' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const out = { no: Number(b.no) || 0 };
      if (['new', 'open', 'done'].includes(b.status)) out.status = b.status;
      if (typeof b.note === 'string' && b.note.trim()) out.note = b.note.trim().slice(0, 2000);
      return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/ticket-set', { method: 'POST', body: JSON.stringify(out) });
    }
    if (path === '/api/admin/contact-to' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const to = String(b.to || '').trim().toLowerCase();
      if (to && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(to)) return json({ error: 'That is not an email address' }, 400);
      return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/contact-to', { method: 'POST', body: JSON.stringify({ to }) });
    }

    if (path === '/api/admin/admin-flag' && request.method === 'POST') {
      return env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/admin-flag', { method: 'POST', body: await request.text() });
    }
    if (path === '/api/admin/organizer' && request.method === 'POST') {
      return env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/organizer', { method: 'POST', body: await request.text() });
    }

    if (path === '/api/admin/sponsored' && request.method === 'POST') {
      // A sponsored big tournament. The admin's own device is its host (can start it early or pause it).
      const b = await request.json().catch(() => ({}));
      const pid = String(b.pid || ''), token = String(b.token || '');
      if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
      const tokenHash = await sha256Hex(token);
      b.sponsor = b.sponsor || {};
      const venue = cleanVenue(b.sponsor.venue) || cleanVenue(b.sponsor.name);
      b.sponsor.venue = venue;
      try { return json({ code: await makeSponsored(env, { newCode, pid, tokenHash, settings: b.settings, sponsor: b.sponsor, logo: b.logo }), venue }); }
      catch { return json({ error: 'Could not make the tournament, try again' }, 503); }
    }
    const av = path.match(/^\/api\/admin\/tourney\/([A-Z0-9]{6})$/i);
    if (av) return env.TOURNEY.get(env.TOURNEY.idFromName(av[1].toUpperCase())).fetch('https://tourney/admin-view');
    if (path === '/api/admin/members') return env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/list');

    if (path === '/api/admin/start' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const id = String(b.id || '').toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(id)) return json({ error: 'bad id' }, 400);
      return env.TOURNEY.get(env.TOURNEY.idFromName(id)).fetch('https://tourney/admin-start', { method: 'POST' });
    }
    if (path === '/api/admin/close' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const id = String(b.id || '').toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(id)) return json({ error: 'bad id' }, 400);
      const ns = b.kind === 'tourney' ? env.TOURNEY : env.TABLE;
      const r = await ns.get(ns.idFromName(id)).fetch(`https://${b.kind === 'tourney' ? 'tourney' : 'table'}/admin-close`, { method: 'POST' });
      const out = await r.json().catch(() => ({}));
      await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/forget', { method: 'POST', body: JSON.stringify({ ids: [id, ...(out.tables || [])] }) });
      return json({ ok: true, found: r.ok });
    }

    if (path === '/api/admin/games') {
      return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/games');
    }

    // A venue's fixed TV address: which of its tournaments to show right now (the TV asks every 10 minutes).
    // A bar's night report: a private link per venue (/report/joes-pub#k=KEY) or an admin.
    const vr = path.match(/^\/api\/venue\/([a-z0-9-]{3,40})\/(report|sales)$/i);
    if (vr) {
      const slug = vr[1].toLowerCase();
      const lobby = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
      const key = request.headers.get('x-venue-key') || '';
      const ok = (await isAdmin()) || (key.length >= 20 && (await (await lobby.fetch('https://lobby/venue-check', { method: 'POST', body: JSON.stringify({ slug, key }) })).json()).ok);
      if (!ok) return json({ error: 'This report link is not valid. Ask us for a new one.' }, 403);
      if (vr[2] === 'sales') {
        if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
        return lobby.fetch('https://lobby/venue-sales', { method: 'POST', body: JSON.stringify({ ...(await request.json().catch(() => ({}))), slug }) });
      }
      const d = await (await lobby.fetch('https://lobby/venue-data?slug=' + slug)).json();
      if (d.error) return json(d, 404);
      const nights = await Promise.all(d.codes.map(async (code) => {
        if (d.cache[code]) return d.cache[code];
        const r = await env.TOURNEY.get(env.TOURNEY.idFromName(code)).fetch('https://tourney/night').catch(() => null);
        if (!r || !r.ok) return null;
        const n = await r.json().catch(() => null);
        // A finished night never changes: keep it, so the report outlives the tournament (deleted after 45 quiet days).
        if (n && n.status === 'finished' && (!n.settledAt || n.settledAt < Date.now())) await lobby.fetch('https://lobby/venue-cache', { method: 'POST', body: JSON.stringify({ code, night: n }) });
        return n;
      }));
      return json({ slug, name: d.name, ...venueReport(nights.filter(Boolean), d.sales, { test: url.searchParams.has('test') }) });
    }
    if (path === '/api/admin/venue-key' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const slug = cleanVenue(b.slug);
      if (!slug) return json({ error: 'bad venue' }, 400);
      return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/venue-key', { method: 'POST', body: JSON.stringify({ slug }) });
    }

    const vn = path.match(/^\/api\/venue\/([a-z0-9-]{3,40})$/i);
    if (vn) return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/venue?slug=' + vn[1].toLowerCase());

    if (path.startsWith('/api/sponsor/') || path === '/api/stripe/webhook') {
      const r = await sponsorRoute(request, env, url, { newCode });
      if (r) return r;
    }
    if (path === '/api/admin/sponsor-orders') return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/so-list');
    if (path === '/api/admin/sponsor-check' && request.method === 'POST') { // ask Stripe about one order; makes the games if it was paid
      const b = await request.json().catch(() => ({}));
      return json(await checkOrder(env, newCode, String(b.id || '')));
    }
    if (path === '/api/admin/sponsor-hide' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/so-hide', { method: 'POST', body: JSON.stringify({ id: String(b.id || ''), hidden: !!b.hidden }) });
    }
    if (path === '/api/rankings') {
      const period = url.searchParams.get('period') === 'all' ? 'all' : 'month';
      return env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/rankings', { method: 'POST', body: JSON.stringify({ period, pid: request.headers.get('x-pid') || '' }) });
    }
    if (path === '/api/lobby') {
      const stub = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
      return stub.fetch('https://lobby/list');
    }

    if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);
    // Any address that is not a file is the game (/t/CODE, /m/CODE, /tv/…, /report/…): serve its page.
    // The front page / is the marketing home (public/index.html, built by tools/site.mjs).
    return env.ASSETS.fetch(new Request(new URL('/play', url), request));
  },
};

// The list of public tables. Tables report themselves here when something changes.
export class Lobby extends DurableObject {
  // Keep one of each HOUSE tournament signing up. A house table counts as used once it is not 'waiting' any more,
  // or when nothing has been heard from it for 30 days (a table deletes itself after 45 quiet days).
  ensureHouse() {
    this.housing = this.housing || this.makeHouse().finally(() => { this.housing = null; });
    return this.housing;
  }
  async makeHouse() {
    const house = (await this.ctx.storage.get('house')) || {};
    const tables = (await this.ctx.storage.get('tables')) || {};
    const now = Date.now();
    let changed = false;
    const added = {}, gone = [];
    for (const t of HOUSE) {
      const cur = house[t.key] && tables[house[t.key].code];
      const fresh = house[t.key] && now - house[t.key].made < 30 * 24 * 3600 * 1000;
      const justMade = house[t.key] && now - house[t.key].made < 120000;
      if (fresh && (cur ? cur.status === 'waiting' && isListed(cur, now) : justMade)) continue; // still signing up (or just made, no report yet)
      // gone from the list (closed in /admin, or lost) for over 2 minutes: make a new one
      const settings = { mode: 'tourney', name: t.name, maxSeats: t.maxSeats, startStack: t.startStack, bb: t.bb, levelMinutes: t.levelMinutes,
        startWhen: t.maxSeats, public: true, turnSeconds: 30, proofs: 'end' }; // 'end': nobody can look up folded cards mid-game
      const pid = randomHexLocal(10), tokenHash = await sha256Hex(randomHexLocal(24)); // nobody's: a house table has no host
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        const r = await this.env.TABLE.get(this.env.TABLE.idFromName(code)).fetch('https://table/init', { method: 'POST', body: JSON.stringify({ code, pid, tokenHash, settings, house: t.key }) });
        if (r.status !== 200) continue;
        const info = await (await this.env.TABLE.get(this.env.TABLE.idFromName(code)).fetch('https://table/info')).json();
        added[code] = { ...info, at: now };
        if (house[t.key]) gone.push(house[t.key].code); // the one it replaces leaves the list
        house[t.key] = { code, made: now };
        changed = true;
        break;
      }
    }
    if (changed) { // re-read: other reports may have come in while we were making tables
      const latest = (await this.ctx.storage.get('tables')) || {};
      for (const c of gone) if (latest[c]?.status === 'waiting') delete latest[c]; // one already playing stays listed
      await this.ctx.storage.put({ tables: { ...latest, ...added }, house });
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    // Admin registry: one storage row per table or tournament ("g:CODE"), kept 45 days after last use.
    if (url.pathname === '/seen') {
      const info = await request.json();
      const shut = await this.ctx.storage.get('x:' + info.id); // closed by the admin: ignore late pings
      if (shut && info.last - shut < 3600000) return json({ ok: true, closed: true });
      const old = await this.ctx.storage.get('g:' + info.id);
      await this.ctx.storage.put('g:' + info.id, { ...old, ...info, first: old?.first || info.last });
      return json({ ok: true });
    }
    if (url.pathname === '/rate') { // { key, max } per hour
      const { key, max } = await request.json();
      const now = Date.now();
      const r = (await this.ctx.storage.get('r:' + key)) || { n: 0, since: now };
      if (now - r.since > 3600000) { r.n = 0; r.since = now; }
      r.n++;
      await this.ctx.storage.put('r:' + key, r);
      return json({ ok: r.n <= max }, r.n <= max ? 200 : 429);
    }
    if (url.pathname === '/forget') {
      const { ids } = await request.json();
      await this.ctx.storage.delete(ids.map((id) => 'g:' + id));
      const at = Date.now();
      await this.ctx.storage.put(Object.fromEntries(ids.map((id) => ['x:' + id, at])));
      const tables = (await this.ctx.storage.get('tables')) || {};
      for (const id of ids) delete tables[id];
      await this.ctx.storage.put('tables', tables);
      const house = (await this.ctx.storage.get('house')) || {}; // an open tournament closed by mistake: open a new one now
      let hit = false;
      for (const k of Object.keys(house)) if (ids.includes(house[k].code)) { delete house[k]; hit = true; }
      if (hit) { await this.ctx.storage.put('house', house); await this.ensureHouse(); }
      return json({ ok: true });
    }
    if (url.pathname === '/venue-add') {
      const { slug, name, code, startAt } = await request.json();
      const v = (await this.ctx.storage.get('v:' + slug)) || { slug, games: [] };
      v.name = name || v.name;
      v.games = [{ code, startAt, made: Date.now() }, ...v.games.filter((g) => g.code !== code)].slice(0, 20);
      v.all = [code, ...(v.all || v.games.map((g) => g.code)).filter((c) => c !== code)].slice(0, 200); // every night, for the report
      await this.ctx.storage.put('v:' + slug, v);
      return json({ ok: true });
    }
    // ----- self-serve sponsor orders (src/sponsor.js): so:ID, logo in sol:ID -----
    if (url.pathname === '/venue-free') { // a TV address nobody has yet: joes-pub, joes-pub-2, ...
      const { slug } = await request.json();
      for (let i = 1; i < 50; i++) {
        const s = i === 1 ? slug : `${slug.slice(0, 36)}-${i}`;
        if (!(await this.ctx.storage.get('v:' + s)) && !(await this.ctx.storage.get('vr:' + s))) { await this.ctx.storage.put('vr:' + s, Date.now()); return json({ slug: s }); }
      }
      return json({ slug: `${slug.slice(0, 30)}-${randomHexLocal(4)}` });
    }
    if (url.pathname === '/so-put') {
      const { order, logo } = await request.json();
      await this.ctx.storage.put({ ['so:' + order.id]: { ...order, status: 'pending', at: Date.now() }, ...(logo ? { ['sol:' + order.id]: logo } : {}) });
      return json({ ok: true });
    }
    if (url.pathname === '/so-take') { // one finisher at a time: pending -> making
      const { id } = await request.json();
      const o = await this.ctx.storage.get('so:' + id);
      if (!o) return json({ error: 'No such order' });
      if (o.status === 'done') return json({ done: o.done });
      if (o.status === 'making' && Date.now() - o.taking < 60000) return json({ error: 'Already being set up, try again in a moment' });
      o.status = 'making'; o.taking = Date.now();
      await this.ctx.storage.put('so:' + id, o);
      return json({ order: o, logo: (await this.ctx.storage.get('sol:' + id)) || null });
    }
    if (url.pathname === '/so-done' || url.pathname === '/so-undo') {
      const { id, done } = await request.json();
      const o = await this.ctx.storage.get('so:' + id);
      if (o) await this.ctx.storage.put('so:' + id, url.pathname === '/so-done' ? { ...o, status: 'done', done, paidAt: Date.now() } : { ...o, status: 'pending' });
      return json({ ok: true });
    }
    if (url.pathname === '/so-sid' || url.pathname === '/so-hide') { // remember the Stripe session; hide an unpaid order from /admin
      const { id, sid, hidden } = await request.json();
      const o = await this.ctx.storage.get('so:' + id);
      if (!o) return json({ error: 'No such order' }, 404);
      if (url.pathname === '/so-sid') o.sid = sid; else o.hidden = !!hidden;
      await this.ctx.storage.put('so:' + id, o);
      return json({ ok: true });
    }
    if (url.pathname.startsWith('/so-rr-')) { // free re-runs: a paid night cancelled for want of players earns one
      const b = await request.json();
      const o = await this.ctx.storage.get('so:' + b.id);
      if (!o) return json({ error: 'No such order' });
      o.credits ||= []; o.reruns ||= [];
      const op = url.pathname.slice(7);
      if (op === 'credit') { // from the Tourney when it cancels a night; once per cancelled game
        if (!o.credits.includes(b.code)) o.credits.push(b.code);
        o.rerunKey ||= randomHexLocal(8); // 16 hex characters
        await this.ctx.storage.put('so:' + b.id, o);
        return json({ key: o.rerunKey, email: o.email });
      }
      if (!o.rerunKey || b.key !== o.rerunKey) return json({ error: 'This link is not right. Please use the one in your email.' });
      const left = o.credits.length - o.reruns.length;
      if (op === 'info') return json({ business: o.business, left, venue: o.venue, reruns: o.reruns, test: !!o.test });
      if (op === 'take') {
        if (left < 1) return json({ error: 'Your free re-run is already booked.', reruns: o.reruns });
        if (o.rrLock && Date.now() - o.rrLock < 60000) return json({ error: 'Already being set up, try again in a moment' });
        o.rrLock = Date.now(); await this.ctx.storage.put('so:' + b.id, o);
        return json({ order: o, logo: (await this.ctx.storage.get('sol:' + b.id)) || null });
      }
      if (op === 'done') o.reruns.push(b.night);
      o.rrLock = null; // done or undo
      await this.ctx.storage.put('so:' + b.id, o);
      return json({ ok: true });
    }
    if (url.pathname === '/so-get') return json({ order: (await this.ctx.storage.get('so:' + url.searchParams.get('id'))) || null });
    if (url.pathname === '/so-list') {
      const rows = [...(await this.ctx.storage.list({ prefix: 'so:' })).values()].sort((a, b) => b.at - a.at).slice(0, 100);
      return json({ orders: rows.map(({ tz, ...o }) => o) });
    }
    if (url.pathname === '/tname') { // { key } -> { code } holding that table name; { key, code } sets it
      const { key, code } = await request.json();
      if (code) { await this.ctx.storage.put('tn:' + key, code); return json({ ok: true }); }
      return json({ code: (await this.ctx.storage.get('tn:' + key)) || null });
    }
    if (url.pathname === '/contact-to-get') return json({ to: (await this.ctx.storage.get('contactTo')) || null });
    // ----- contact tickets -----
    if (url.pathname === '/ticket-add') {
      const t = await request.json();
      const no = ((await this.ctx.storage.get('tseq')) || 100) + 1;
      await this.ctx.storage.put({ tseq: no, ['tk:' + String(no).padStart(7, '0')]: { ...t, no, at: Date.now(), status: 'new', notes: [] } });
      return json({ no, to: (await this.ctx.storage.get('contactTo')) || null });
    }
    if (url.pathname === '/ticket-set') {
      const b = await request.json();
      const key = 'tk:' + String(b.no).padStart(7, '0');
      const t = await this.ctx.storage.get(key);
      if (!t) return json({ error: 'No such ticket' }, 404);
      if (b.status) t.status = b.status;
      if (b.note) t.notes = [...(t.notes || []), { at: Date.now(), text: b.note }].slice(-50);
      if (b.mailed) t.mailed = b.mailed;
      t.updated = Date.now();
      await this.ctx.storage.put(key, t);
      return json({ ok: true, ticket: t });
    }
    if (url.pathname === '/tickets') {
      const list = [...(await this.ctx.storage.list({ prefix: 'tk:', reverse: true, limit: 300 })).values()];
      return json({ tickets: list, contactTo: (await this.ctx.storage.get('contactTo')) || null });
    }
    if (url.pathname === '/contact-to') {
      const { to } = await request.json();
      if (to) await this.ctx.storage.put('contactTo', to); else await this.ctx.storage.delete('contactTo');
      return json({ ok: true, contactTo: to || null });
    }
    // ----- a bar's night report -----
    if (url.pathname === '/venue-key') { // a new private link; the old one stops working
      const { slug } = await request.json();
      if (!(await this.ctx.storage.get('v:' + slug))) return json({ error: 'No venue with that address yet' }, 404);
      const key = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
      await this.ctx.storage.put('vk:' + slug, await sha256Hex(key));
      return json({ key });
    }
    if (url.pathname === '/venue-check') {
      const { slug, key } = await request.json();
      const want = await this.ctx.storage.get('vk:' + slug);
      return json({ ok: !!want && want === (await sha256Hex(String(key))) });
    }
    if (url.pathname === '/venue-data') {
      const slug = url.searchParams.get('slug');
      const v = await this.ctx.storage.get('v:' + slug);
      if (!v) return json({ error: 'No venue with that address' }, 404);
      const codes = v.all || v.games.map((g) => g.code);
      const cache = Object.fromEntries([...(await this.ctx.storage.get(codes.map((c) => 'vn:' + c))).entries()].map(([k, n]) => [k.slice(3), n]));
      return json({ name: v.name, codes, cache, sales: (await this.ctx.storage.get('vs:' + slug)) || { nights: {} } });
    }
    if (url.pathname === '/venue-cache') {
      const { code, night } = await request.json();
      await this.ctx.storage.put('vn:' + code, night);
      return json({ ok: true });
    }
    if (url.pathname === '/venue-sales') { // the bar's own numbers: a typical night before poker, and each poker night
      const b = await request.json();
      const s = (await this.ctx.storage.get('vs:' + b.slug)) || { nights: {} };
      const money = (v) => (v === '' || v == null ? null : Math.max(0, Math.min(10000000, Math.round(Number(v) || 0))));
      if ('baseline' in b) s.baseline = money(b.baseline);
      if (b.code && /^[A-Z0-9]{6}$/.test(b.code)) { const m = money(b.sales); if (m == null) delete s.nights[b.code]; else s.nights[b.code] = m; }
      await this.ctx.storage.put('vs:' + b.slug, s);
      return json({ ok: true, sales: s });
    }
    if (url.pathname === '/venue') {
      const v = await this.ctx.storage.get('v:' + url.searchParams.get('slug'));
      if (!v) return json({ error: 'No venue with that address' }, 404);
      return json({ slug: v.slug, name: v.name, ...pickVenueGame(v.games, await this.ctx.storage.get(v.games.flatMap((g) => ['g:' + g.code, 'x:' + g.code])), Date.now()) });
    }
    if (url.pathname === '/games') {
      const rows = [...(await this.ctx.storage.list({ prefix: 'g:' })).values()];
      const cutoff = Date.now() - 45 * 24 * 3600 * 1000;
      const stale = rows.filter((r) => r.last < cutoff).map((r) => 'g:' + r.id);
      if (stale.length) await this.ctx.storage.delete(stale.slice(0, 128));
      return json({ now: Date.now(), games: rows.filter((r) => r.last >= cutoff).sort((a, b) => b.last - a.last) });
    }
    const tables = (await this.ctx.storage.get('tables')) || {};
    const now = Date.now();
    if (url.pathname === '/update') {
      const info = await request.json();
      const shut = await this.ctx.storage.get('x:' + info.id);
      if (shut && now - shut < 3600000) return json({ ok: true, closed: true });
      if (info.public && (info.players > 0 || info.mode === 'mtt' || (info.house && info.status === 'waiting'))) tables[info.id] = { ...info, at: now };
      else delete tables[info.id];
      for (const [k, v] of Object.entries(tables)) if (!isListed(v, now)) delete tables[k];
      await this.ctx.storage.put('tables', tables);
      if (info.house && info.status !== 'waiting') await this.ensureHouse(); // it filled and started: open the next one now
      return json({ ok: true });
    }
    if (url.pathname === '/list') await this.ensureHouse();
    const fresh = (await this.ctx.storage.get('tables')) || {};
    const list = Object.values(fresh).filter((t) => isListed(t, now))
      .sort((a, b) => b.players - a.players || b.at - a.at).slice(0, 100);
    return json({ tables: list });
  }
}

// A contact-form message, cleaned. `about` picks the subject line.
export const ABOUT = { bar: 'A bar or venue', sponsor: 'Sponsoring a game', team: 'A team or company game', player: 'Help with playing', other: 'Something else' };
export function cleanTicket(b) {
  const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
  const t = { name: str(b.name, 80), email: str(b.email, 120).toLowerCase(), phone: str(b.phone, 30), business: str(b.business, 120),
    about: ABOUT[b.about] ? b.about : 'other', message: str(b.message, 5000), page: str(b.page, 200) };
  if (!t.name) return { error: 'Please add your name.' };
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t.email)) return { error: 'Please check your email address: we answer by email.' };
  if (t.message.length < 5) return { error: 'Please write a short message.' };
  return t;
}

// The always-open public tournaments (12-09): one of each is always signing up. Each starts by itself the moment
// its last seat fills (startWhen = seats), and the Lobby opens a fresh copy at once. Results count toward the rankings.
export const HOUSE = [
  { key: 'hu', name: 'Heads-up', maxSeats: 2, startStack: 1500, bb: 20, levelMinutes: 4 },
  { key: 'four', name: 'Quick Four', maxSeats: 4, startStack: 1500, bb: 20, levelMinutes: 5 },
  { key: 'six', name: 'Six-Max', maxSeats: 6, startStack: 2000, bb: 20, levelMinutes: 6 },
  { key: 'nine', name: 'Full Table', maxSeats: 9, startStack: 3000, bb: 20, levelMinutes: 8 },
];

const randomHexLocal = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

// What a venue's TV shows: a game being played; else one that ended in the last 3 hours (the winner stays up);
// else the next one signing up (soonest start); else nothing. Games the admin closed are skipped.
export function pickVenueGame(games, rows, now) {
  const live = games.filter((g) => !rows.get('x:' + g.code)).map((g) => ({ ...g, row: rows.get('g:' + g.code) }))
    .filter((g) => g.row || now - g.made < 3600000); // no report yet = just made
  const status = (g) => g.row?.status || 'waiting';
  const pick = live.find((g) => status(g) === 'running' || status(g) === 'paused')
    || live.find((g) => status(g) === 'finished' && now - g.row.last < 3 * 3600000)
    || live.filter((g) => status(g) === 'waiting').sort((a, b) => (a.startAt || Infinity) - (b.startAt || Infinity))[0];
  return pick ? { code: pick.code, status: status(pick) } : { code: null };
}

// Webcams: the phone asks us, we ask Cloudflare's video relay (Realtime SFU) with the app secret.
async function relay(env, code, op, request) {
  if (!env.REALTIME_APP_ID || !env.REALTIME_APP_SECRET) return json({ error: 'Video is not switched on yet' }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
  const check = await env.TABLE.get(env.TABLE.idFromName(code)).fetch('https://table/rtc-check', {
    method: 'POST', body: JSON.stringify({ pid: String(b.pid || ''), token: String(b.token || '') }),
  });
  if (!check.ok) return json({ error: 'Not at this table' }, 403);
  const who = await check.json();
  const base = `https://rtc.live.cloudflare.com/v1/apps/${env.REALTIME_APP_ID}`;
  const call = async (method, p, body) => {
    const r = await fetch(base + p, {
      method, headers: { authorization: `Bearer ${env.REALTIME_APP_SECRET}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.errorDescription || `relay ${r.status}`), { status: r.status });
    return j;
  };
  const sid = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(v) ? v : null);
  try {
    if (op === 'push') {
      if (!who.seated) return json({ error: 'Take a seat to turn on your camera' }, 403);
      const tracks = (b.tracks || []).slice(0, 2).map((t) => ({ location: 'local', mid: String(t.mid), trackName: t.trackName === 'audio' ? 'audio' : 'video' }));
      const { sessionId } = await call('POST', '/sessions/new');
      const r = await call('POST', `/sessions/${sessionId}/tracks/new`, { sessionDescription: { type: 'offer', sdp: String(b.sdp || '') }, tracks });
      return json({ sessionId, ...r });
    }
    if (op === 'pull') {
      const sessionId = sid(b.sessionId) || (await call('POST', '/sessions/new')).sessionId;
      const tracks = (b.tracks || []).slice(0, 20).filter((t) => sid(t.sessionId)).map((t) => ({ location: 'remote', sessionId: t.sessionId, trackName: t.trackName === 'audio' ? 'audio' : 'video' }));
      const r = await call('POST', `/sessions/${sessionId}/tracks/new`, { tracks });
      return json({ sessionId, ...r });
    }
    const sessionId = sid(b.sessionId);
    if (!sessionId) return json({ error: 'bad session' }, 400);
    if (op === 'renegotiate') return json(await call('PUT', `/sessions/${sessionId}/renegotiate`, { sessionDescription: { type: 'answer', sdp: String(b.sdp || '') } }));
    return json(await call('PUT', `/sessions/${sessionId}/tracks/close`, { tracks: (b.mids || []).slice(0, 20).map((m) => ({ mid: String(m) })), force: true }));
  } catch (e) {
    return json({ error: e.message || 'Video relay error' }, 503);
  }
}

function timingSafe(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
