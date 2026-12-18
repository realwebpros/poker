// One multi-table tournament = one Durable Object. It takes sign-ups, seats everyone across tables,
// runs the blind clock, gives out places, and moves players between tables as people go out.
// The tables themselves are ordinary Table objects (mode 'mtt') that report here after every hand.
import { DurableObject } from 'cloudflare:workers';
import { cleanSettings, cleanText, levelInfo, randomBotName } from './table.js';
import { sha256Hex, randomHex } from '../public/js/shuffle.js';
import { whois, seatName } from './members.js';

const DELETE_AFTER_MS = 45 * 24 * 3600 * 1000;
const GRACE_MS = 15 * 60 * 1000; // a sponsored game short of players at its start time waits this long
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const cleanId = (v) => (typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v) ? v : null);

export function cleanTourneySettings(input = {}) {
  const s = cleanSettings({ ...input, mode: 'mtt' });
  s.tableSize = [6, 9].includes(Number(input.tableSize)) ? Number(input.tableSize) : 9;
  s.maxPlayers = Math.min(90, Math.max(2, Math.floor(Number(input.maxPlayers)) || 90));
  s.name = cleanText(input.name, 40) || 'Big tournament';
  delete s.maxSeats;
  return s;
}

// Sponsored tournaments (made only from the admin page): free to enter, a business puts up the prize.
export const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
// A venue's TV address (/tv/joes-pub): lowercase letters, digits and dashes, 3-40 long.
export function cleanVenue(v) {
  const s = String(v || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return s.length >= 3 ? s : '';
}

export function cleanSponsor(x = {}) {
  const url = String(x.url || '').trim();
  return {
    name: cleanText(x.name, 60) || 'Our sponsor',
    url: /^https:\/\/[^\s<>"]{3,200}$/.test(url) ? url : '',
    about: cleanText(x.about, 300),
    prizes: (Array.isArray(x.prizes) ? x.prizes : []).slice(0, 3).map((p) => cleanText(p, 120)).filter(Boolean),
    value: Math.max(0, Math.min(1e6, Math.round(Number(x.value) || 0))),
    charity: !!x.charity,
    adText: cleanText(x.adText, 140), // shown on every table when the blinds go up
    offer: cleanText(x.offer, 240), // shown to every player when they go out or it ends
    optIn: !!x.optIn, // players may tick "send me offers from <sponsor>"
    test: !!x.test, // a test run: bots allowed, not listed publicly, claims marked TEST
    private: !!x.private, // invite only: not on the public list (a team night, a customer event)
    domain: /^[a-z0-9.-]+\.[a-z]{2,}$/.test(String(x.domain || '').trim().toLowerCase().replace(/^@/, '')) ? String(x.domain).trim().toLowerCase().replace(/^@/, '') : '', // only emails @this
    startAt: Number(x.startAt) > Date.now() ? Math.floor(Number(x.startAt)) : null,
    excluded: (Array.isArray(x.excluded) ? x.excluded : []).map((c) => String(c).toUpperCase()).filter((c) => US_STATES.includes(c)),
    venue: cleanVenue(x.venue),
    // Prizes are "show this screen" vouchers, used at the sponsor (12-10): no mailing address, the winner gets a link.
    voucher: !!x.voucher && !x.charity,
    // Cash prizes (12-15): the sponsor pays each winner by Venmo, PayPal, Zelle or check, as the winner picks.
    cash: !!x.cash && !x.charity && !x.voucher,
    voucherDays: Math.max(1, Math.min(365, Math.round(Number(x.voucherDays) || 30))),
    redeemAt: cleanText(x.redeemAt, 80),
    // Fewer than 2 players at the start time (12-18): wait 15 min, then 'cancel' the night or the lone player 'win's 1st.
    alone: x.alone === 'win' ? 'win' : 'cancel',
    selfServe: /^so[a-f0-9]{20}$/.test(String(x.selfServe || '')) ? String(x.selfServe) : '', // the paid order this night came from
    hasLogo: false,
  };
}

export class Tourney extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.M = null;
    ctx.blockConcurrencyWhile(async () => { this.M = (await ctx.storage.get('M')) || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/init' && request.method === 'POST') {
      if (this.M) return json({ error: 'taken' }, 409);
      const b = await request.json();
      this.M = {
        id: b.code, created: Date.now(), hostPid: b.pid, auth: { [b.pid]: b.tokenHash },
        settings: cleanTourneySettings(b.settings), status: 'waiting', players: {}, tables: {},
        clock: { elapsedMs: 0, runningSince: null }, places: [], outbox: [], lastActivity: Date.now(), notice: null,
      };
      if (b.sponsor) { // only the worker's admin route passes this
        const sp = cleanSponsor(b.sponsor);
        const logo = typeof b.logo === 'string' && b.logo.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]{20,300000})$/);
        if (logo) { await this.ctx.storage.put('logo', { type: logo[1], b64: logo[2] }); sp.hasLogo = true; }
        this.M.settings.sponsor = sp;
        this.M.settings.public = !sp.test && !sp.private;
        this.M.claims = {};
      }
      await this.save();
      await this.schedule();
      this.lobbyUpdate();
      this.registryUpdate();
      return json({ ok: true });
    }
    if (!this.M) return json({ error: 'No tournament with that code' }, 404);
    if (path === '/admin-close' && request.method === 'POST') {
      // Closed from the admin page: close every one of its tables, tell everyone, then forget it.
      const codes = Object.keys(this.M.tables);
      for (const code of codes) await this.env.TABLE.get(this.env.TABLE.idFromName(code)).fetch('https://table/admin-close', { method: 'POST' }).catch(() => {});
      for (const ws of this.ctx.getWebSockets()) {
        try { ws.send(JSON.stringify({ t: 'closed', text: 'This tournament was closed.' })); ws.close(4000, 'closed'); } catch {}
      }
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.M = null;
      return json({ ok: true, tables: codes });
    }
    if (path === '/admin-start' && request.method === 'POST') { // /admin "Start now": start before the set time (or resume a pause)
      const M = this.M;
      if (M.status === 'waiting') {
        const r = await this.start();
        if (r) return json({ error: r }, 409);
        M.notice = null;
      } else if (M.status === 'paused') {
        M.status = 'running'; M.clock.runningSince = Date.now(); M.notice = null;
        await this.pushAll({ status: 'running', clock: M.clock });
      } else return json({ error: M.status === 'running' ? 'It is already playing.' : 'It is already over.' }, 409);
      await this.settle();
      return json({ ok: true, status: M.status });
    }
    if (path === '/info') return json(this.publicInfo());
    if (path === '/logo') {
      const l = await this.ctx.storage.get('logo');
      if (!l) return new Response('no logo', { status: 404 });
      return new Response(Uint8Array.from(atob(l.b64), (c) => c.charCodeAt(0)), { headers: { 'content-type': l.type, 'cache-control': 'public, max-age=3600' } });
    }
    if (path === '/admin-view') { // the worker checks the admin key before it routes here
      const M = this.M;
      return json({
        id: M.id, name: M.settings.name, status: M.status, sponsor: M.settings.sponsor || null, claims: M.claims || {}, vouchers: M.vouchers || {},
        players: Object.values(M.players).map((p) => ({ name: p.name, email: p.email || null, state: p.state || null, place: p.place, bot: !!p.bot, optIn: !!p.optIn,
          minutes: M.startedAt ? Math.round(((p.outAt || Date.now()) - M.startedAt) / 60000) : 0 })),
        report: this.sponsorReport(),
      });
    }
    if (path === '/night') { // one night for a bar's report: counts only, players as one-way keys (no names, no emails)
      const M = this.M;
      const sp = M.settings.sponsor || {};
      const people = Object.entries(M.players).filter(([, p]) => !p.bot);
      const outs = Object.values(M.players).map((p) => p.outAt || 0);
      const endedAt = M.status === 'finished' ? Math.max(M.endedAt || 0, ...outs) || Date.now() : null;
      const mins = (p) => (M.startedAt ? Math.max(0, Math.round(((p.outAt || endedAt || Date.now()) - M.startedAt) / 60000)) : 0);
      const players = await Promise.all(people.map(async ([pid, p]) => ({
        k: (await sha256Hex('night|' + (p.email ? p.email.toLowerCase() : pid))).slice(0, 16), minutes: mins(p) })));
      const r = this.sponsorReport();
      return json({
        code: M.id, name: M.settings.name, status: M.status, sponsor: sp.name || null, test: !!sp.test,
        startAt: sp.startAt || null, startedAt: M.startedAt || null, endedAt, players,
        top: (M.places || []).filter((x) => x.place <= 3).sort((a, b) => a.place - b.place),
        optIns: r.optIns, messageViews: r.messageViews, minutes: r.minutes,
        vouchers: sp.voucher ? { issued: Object.keys(M.vouchers || {}).length, used: Object.values(M.vouchers || {}).filter((v) => v.usedAt).length } : null,
        // vouchers can still be claimed and used for a while after the night: until then the report must not freeze it
        settledAt: sp.voucher && endedAt ? endedAt + (sp.voucherDays + 7) * 86400000 : endedAt,
      });
    }
    const vm = path.match(/^\/voucher\/([a-f0-9]{24})(\/use)?$/);
    if (vm) {
      const v = this.M?.vouchers?.[vm[1]];
      if (!v) return json({ error: 'This voucher link is not valid.' }, 404);
      if (vm[2] && request.method === 'POST') {
        if (v.usedAt) return json({ error: 'Already used', voucher: this.voucherView(vm[1]) }, 409);
        if (Date.now() > v.expires) return json({ error: 'This voucher has expired', voucher: this.voucherView(vm[1]) }, 410);
        v.usedAt = Date.now();
        this.M.lastActivity = Date.now();
        await this.save();
      }
      return json(this.voucherView(vm[1]));
    }
    if (path === '/ws') return this.connect(request, url);
    if (path === '/report' && request.method === 'POST') return json(await this.report(await request.json()));
    return json({ error: 'not found' }, 404);
  }

  publicInfo() {
    const M = this.M;
    return {
      id: M.id, name: M.settings.name, mode: 'mtt', sb: M.settings.sb, bb: M.settings.bb, maxSeats: M.settings.maxPlayers,
      players: Object.keys(M.players).length, status: M.status, public: M.settings.public && M.status === 'waiting',
      sponsor: M.settings.sponsor || null, levelMinutes: M.settings.levelMinutes, startStack: M.settings.startStack,
    };
  }

  async connect(request, url) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const pid = cleanId(url.searchParams.get('pid'));
    const token = url.searchParams.get('token') || '';
    if (!pid || token.length < 20) return new Response('bad identity', { status: 400 });
    const hash = await sha256Hex(token);
    const known = this.M.auth[pid];
    if (known && known !== hash) return new Response('identity mismatch', { status: 403 });
    if (!known) this.M.auth[pid] = hash;
    const member = await whois(this.env, pid, token).catch(() => null);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [pid]);
    pair[1].serializeAttachment({ pid, email: member?.email || null, state: member?.profile?.state || null, age: member?.profile?.age ?? null });
    this.M.lastActivity = Date.now();
    await this.save();
    await this.schedule();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, raw) {
    const M = this.M;
    if (!M) return;
    const { pid, email, state: homeState, age } = ws.deserializeAttachment() || {};
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const sp = M.settings.sponsor;
    const err = (text) => ws.send(JSON.stringify({ t: 'error', text }));
    const isHost = pid === M.hostPid;
    M.lastActivity = Date.now();
    switch (msg.t) {
      case 'hello': break;
      case 'register': {
        if (M.status !== 'waiting') return err('This tournament has started.');
        let name = cleanText(msg.name, 20);
        if (!name) return err('Pick a name first');
        if (!email && !(this.env.DEV && !sp)) return err('Sign in to play. It is free: just your email.');
        if (email) { const sn = await seatName(this.env, pid, name); if (sn.error) return err(sn.error); if (sn.name) name = sn.name; } // one name, one player
        if (sp && !sp.test && !email) return err('Sign in to play. It is free: just your email.');
        let extra = {};
        if (sp) {
          if (!email) return err('Sign in with your email to enter this tournament');
          if (!(age >= 18)) return err('You must be 18 or older to enter');
          if (!msg.rules) return err('Please agree to the official rules');
          const state = String(homeState || '').toUpperCase(); // from the member's profile, not a box on this page
          if (!US_STATES.includes(state)) return err('This tournament is open to US residents only');
          if (sp.excluded.includes(state)) return err('Sorry, this tournament is not open to residents of your state');
          if (Object.entries(M.players).some(([p, x]) => p !== pid && x.email === email)) return err('That email is already signed up');
          if (sp.domain && !email.endsWith('@' + sp.domain)) return err(`This tournament is for people with an @${sp.domain} email. Sign in with that one.`);
          extra = { email, state, optIn: sp.optIn && !!msg.optIn };
        }
        if (!M.players[pid]) {
          if (Object.keys(M.players).length >= M.settings.maxPlayers) return err('The tournament is full');
          if (Object.values(M.players).some((p) => p.name.toLowerCase() === name.toLowerCase())) return err('Someone already has that name');
        }
        if (M.status !== 'waiting') return err('This tournament has started.'); // re-check: the name lookup awaited
        M.players[pid] = { name, stack: M.settings.startStack, table: null, place: null, at: M.players[pid]?.at || Date.now(), ...extra };
        // "Start when N sign up" (not for sponsored games: those start at their set time).
        const want = Math.min(M.settings.startWhen || 0, M.settings.maxPlayers);
        if (!sp && want >= 2 && Object.keys(M.players).length >= want) {
          const r = await this.start();
          if (r) return err(r);
        }
        if (sp && M.graceUntil && Object.keys(M.players).length >= 2) { // the second player arrived during the wait: go now
          const r = await this.start();
          if (r) return err(r);
          M.notice = null;
        }
        break;
      }
      case 'unregister': {
        if (M.status !== 'waiting') return err('The tournament has started');
        delete M.players[pid];
        break;
      }
      case 'addbot': {
        if (!isHost || M.status !== 'waiting') return;
        if (sp && !sp.test) return err('No bots in a sponsored tournament');
        if (Object.keys(M.players).length >= M.settings.maxPlayers) return err('The tournament is full');
        const n = Math.min(20, Math.max(1, Math.floor(Number(msg.count)) || 1));
        for (let k = 0; k < n && Object.keys(M.players).length < M.settings.maxPlayers; k++) {
          const name = randomBotName(Object.values(M.players).map((p) => p.name));
          M.players['bot' + randomHex(8)] = { name, stack: M.settings.startStack, table: null, place: null, at: Date.now(), bot: true };
        }
        break;
      }
      case 'remove': { // host takes someone off the list before the start
        if (!isHost || M.status !== 'waiting') return;
        const target = Object.entries(M.players).find(([, p]) => p.name === msg.name);
        if (target) delete M.players[target[0]];
        break;
      }
      case 'start': {
        if (!isHost) return;
        if (M.status === 'waiting') {
          const r = await this.start();
          if (r) return err(r);
        } else if (M.status === 'paused') {
          M.status = 'running';
          M.clock.runningSince = Date.now();
          M.notice = null;
          await this.pushAll({ status: 'running', clock: M.clock });
        }
        break;
      }
      case 'pause': {
        if (!isHost || M.status !== 'running') return;
        M.status = 'paused';
        M.clock.elapsedMs += Date.now() - M.clock.runningSince;
        M.clock.runningSince = null;
        M.notice = 'Paused by the host after the current hands';
        await this.pushAll({ status: 'paused', clock: M.clock, notice: 'The tournament is paused' });
        break;
      }
      case 'claim': { // a prize winner sends where the prize should go
        const me = M.players[pid];
        if (!sp || M.status !== 'finished' || !me || !me.place || !sp.prizes[me.place - 1]) return err('There is no prize to claim here');
        if (M.claims[pid]) return err('You already sent your details');
        if (sp.voucher) { // no form: the voucher is the prize, used in person at the sponsor
          const token = randomHex(12);
          const now = Date.now();
          M.vouchers = M.vouchers || {};
          M.vouchers[token] = { place: me.place, prize: sp.prizes[me.place - 1], pid, player: me.name, at: now, expires: now + sp.voucherDays * 86400000, usedAt: null };
          M.claims[pid] = { place: me.place, prize: sp.prizes[me.place - 1], player: me.name, email: me.email, state: me.state, at: now, voucher: token, legalName: '', address: '' };
          this.ctx.waitUntil(this.voucherMail(M.claims[pid]));
          break;
        }
        const c = {
          place: me.place, prize: sp.prizes[me.place - 1], player: me.name, email: me.email, state: me.state,
          legalName: cleanText(msg.legalName, 80), address: cleanText(msg.address, 300), phone: cleanText(msg.phone, 30),
          charity: sp.charity ? cleanText(msg.charity, 120) : '', payTo: sp.cash ? cleanText(msg.payTo, 120) : '', at: Date.now(),
        };
        if (!c.legalName || !c.address || (sp.charity && !c.charity) || (sp.cash && !c.payTo)) return err('Please fill in every box');
        M.claims[pid] = c;
        this.ctx.waitUntil(this.claimMail(c));
        break;
      }
      default: return;
    }
    await this.settle();
  }

  // What the sponsor got: people, time in front of the logo, messages shown, opt-ins.
  sponsorReport() {
    const M = this.M;
    const people = Object.values(M.players).filter((p) => !p.bot);
    const end = M.status === 'finished' ? Math.max(...Object.values(M.players).map((p) => p.outAt || 0)) : Date.now();
    const mins = (p) => (M.startedAt ? Math.max(0, ((p.outAt || end) - M.startedAt) / 60000) : 0);
    const levels = M.startedAt ? Math.floor(((end - M.startedAt) / 60000) / M.settings.levelMinutes) : 0;
    return {
      players: people.length, bots: Object.keys(M.players).length - people.length,
      startedAt: M.startedAt || null, minutes: M.startedAt ? Math.round((end - M.startedAt) / 60000) : 0,
      playerMinutes: Math.round(people.reduce((a, p) => a + mins(p), 0)),
      messageViews: people.reduce((a, p) => a + Math.floor(mins(p) / M.settings.levelMinutes) + 1, 0), levels,
      optIns: people.filter((p) => p.optIn).length, states: [...new Set(people.map((p) => p.state).filter(Boolean))].length,
    };
  }

  async voucherMail(c) {
    const { sendMail, mailReady } = await import('./mail.js');
    if (!mailReady(this.env)) return;
    const M = this.M, sp = M.settings.sponsor, v = M.vouchers[c.voucher];
    const link = `https://abesden.com/v/${M.id}/${c.voucher}`;
    const until = new Date(v.expires).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Denver' });
    try {
      await sendMail(this.env, { to: c.email, subject: `Your prize voucher: ${c.prize}`,
        text: `Congratulations on finishing ${c.place === 1 ? '1st' : c.place === 2 ? '2nd' : '3rd'} in ${M.settings.name}!\n\nYour prize: ${c.prize}\nWhere: ${sp.redeemAt || sp.name}\nGood until: ${until}\n\nOpen this link and show the screen to the staff. They mark it used on your phone:\n${link}\n\nKeep this email: the link is your voucher.\n\nAbe’s Den · https://abesden.com` });
      if (this.env.CLAIMS_TO) await sendMail(this.env, { to: this.env.CLAIMS_TO, subject: `${sp.test ? '[TEST] ' : ''}Voucher issued: ${M.settings.name} · place ${c.place}`,
        text: `Tournament: ${M.settings.name} (${M.id})\nSponsor: ${sp.name}\nPrize: ${c.prize}\nPlayer: ${c.player} <${c.email}>, ${c.state}\nGood until: ${until}\n${link}` });
    } catch (e) { console.log('voucher mail failed', e.message); }
  }

  // A voucher: what the staff see, and their "mark it used". The token in the link is the key (no sign-in).
  voucherView(token) {
    const M = this.M, v = M?.vouchers?.[token];
    if (!v) return null;
    const sp = M.settings.sponsor;
    return { code: M.id, name: M.settings.name, sponsor: sp.name, hasLogo: !!sp.hasLogo, redeemAt: sp.redeemAt || sp.name, test: !!sp.test,
      place: v.place, prize: v.prize, player: v.player, at: v.at, expires: v.expires, usedAt: v.usedAt, short: token.slice(0, 8).toUpperCase().replace(/(.{4})/, '$1-'), now: Date.now() };
  }

  async claimMail(c) {
    const { sendMail, mailReady } = await import('./mail.js');
    if (!mailReady(this.env)) return;
    const M = this.M;
    const sp = M.settings.sponsor;
    const lines = [`Tournament: ${M.settings.name} (${M.id})`, `Sponsor: ${sp.name}`, `Place: ${c.place}`, `Prize: ${c.prize}`, `Player name: ${c.player}`,
      `Email: ${c.email}`, `State: ${c.state}`, `Legal name: ${c.legalName}`, `Address: ${c.address}`, `Phone: ${c.phone || '-'}`, ...(sp.charity ? [`Charity: ${c.charity}`] : []), ...(sp.cash ? [`Pay to: ${c.payTo}`] : [])];
    try {
      if (this.env.CLAIMS_TO) await sendMail(this.env, { to: this.env.CLAIMS_TO, subject: `${sp.test ? '[TEST] ' : ''}Prize claim: ${M.settings.name} · ${c.place === 1 ? '1st' : c.place === 2 ? '2nd' : '3rd'} place`, text: lines.join('\n'), replyTo: c.email });
      await sendMail(this.env, { to: c.email, subject: `We have your prize details · ${M.settings.name}`,
        text: `Congratulations on finishing in place ${c.place} in ${M.settings.name}!\n\n${sp.charity ? `${sp.name} will give "${c.prize}" to ${c.charity} on your behalf.` : sp.cash ? `Prize: ${c.prize}, paid by ${sp.name} to ${c.payTo} within 14 days.` : `Prize: ${c.prize}`}\n\nWe will be in touch at this email to arrange it. If the prize is worth $600 or more, we will ask you for a tax form first.\n\nWhat you sent us:\n${lines.slice(4).join('\n')}\n\nAbe’s Den · https://abesden.com` });
    } catch (e) { console.log('claim mail failed', e.message); }
  }

  async webSocketClose(ws) { try { ws.close(); } catch {} }
  async webSocketError() {}

  // Seat everyone at random across as few tables as fit, as evenly as possible.
  async start() {
    const M = this.M;
    const pids = Object.keys(M.players);
    if (pids.length < 2) return 'Need at least two players';
    for (let i = pids.length - 1; i > 0; i--) { // Fisher-Yates with the platform's secure random
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [pids[i], pids[j]] = [pids[j], pids[i]];
    }
    const k = Math.ceil(pids.length / M.settings.tableSize);
    const groups = Array.from({ length: k }, () => []);
    pids.forEach((p, i) => groups[i % k].push(p));
    const now = Date.now();
    M.clock = { elapsedMs: 0, runningSince: now };
    M.startedAt = now;
    M.graceUntil = null;
    M.status = 'running';
    const made = [];
    for (let g = 0; g < k; g++) {
      let code = null;
      for (let tries = 0; tries < 6 && !code; tries++) {
        const c = newCode();
        const stub = this.env.TABLE.get(this.env.TABLE.idFromName(c));
        const r = await stub.fetch('https://table/mtt/init', {
          method: 'POST',
          body: JSON.stringify({
            code: c, tourney: M.id, no: g + 1, settings: M.settings, status: 'running', clock: M.clock,
            left: pids.length, tables: k, players: groups[g].map((pid) => this.seatInfo(pid)),
          }),
        });
        if (r.status === 200) code = c;
      }
      if (!code) { M.status = 'waiting'; return 'Could not set up the tables, try again'; }
      made.push(code);
      M.tables[code] = { no: g + 1, pids: groups[g], closed: false, stuck: false };
      for (const pid of groups[g]) M.players[pid].table = code;
    }
    M.notice = k === 1 ? 'Everyone fits at one table: this is the final table' : null;
    return null;
  }

  seatInfo(pid) {
    const p = this.M.players[pid];
    return { pid, name: p.name, stack: p.stack, tokenHash: this.M.auth[pid], bot: !!p.bot };
  }

  // A table finished a hand (or cannot deal). Give out places, balance the tables, answer with what to do.
  async report(b) {
    const M = this.M;
    const me = b.table;
    const tbl = M.tables[me];
    if (!tbl) return {};
    M.lastActivity = Date.now();
    for (const [pid, stack] of Object.entries(b.stacks || {})) if (M.players[pid] && M.players[pid].table === me) M.players[pid].stack = stack;
    if (M.status === 'finished') { // a hand that was still running when the game ended: places are already given, nothing moves
      const final = Object.fromEntries(Object.keys(b.stacks || {}).filter((pid) => M.players[pid]?.place).map((pid) => [pid, M.players[pid].place]));
      await this.save();
      return { status: 'finished', left: 1, tables: 1, final };
    }
    const res = { places: {}, moves: [], add: [] };

    // Places: everyone still in, plus the ones busting now, decides the numbers. Bigger stacks at the start place higher.
    const busted = (b.busted || []).filter((pid) => M.players[pid] && !M.players[pid].place);
    let alive = Object.values(M.players).filter((p) => !p.place).length;
    busted.forEach((pid, i) => {
      const place = alive - busted.length + 1 + i;
      M.players[pid].place = place;
      M.players[pid].stack = 0;
      M.players[pid].table = null;
      M.places.push({ place, name: M.players[pid].name });
      M.players[pid].outAt = Date.now();
      res.places[pid] = place;
      tbl.pids = tbl.pids.filter((p) => p !== pid);
    });
    alive -= busted.length;

    // A test game is over once the last real person is out: the bots left are placed by their chips.
    const people = Object.values(M.players).filter((p) => !p.bot);
    const onlyBots = !!M.settings.sponsor?.test && people.length > 0 && people.every((p) => p.place);
    if (alive > 1 && onlyBots && M.status !== 'finished') {
      const rest = Object.entries(M.players).filter(([, p]) => !p.place).sort((a, b) => b[1].stack - a[1].stack);
      const final = {};
      rest.forEach(([pid, p], i) => {
        p.place = final[pid] = i + 1;
        p.outAt = Date.now();
        M.places.push({ place: i + 1, name: p.name });
      });
      M.status = 'finished';
      if (M.clock.runningSince) { M.clock.elapsedMs += Date.now() - M.clock.runningSince; M.clock.runningSince = null; }
      M.notice = `Test game over: only bots were left. ${rest[0][1].name} had the most chips.`;
      const done = { status: 'finished', notice: M.notice, left: 1, tables: 1, final };
      Object.assign(res, done);
      await this.save();
      await this.pushAll(done, me, true);
      await this.settle();
      return res;
    }

    if (alive === 1 && M.status !== 'finished') {
      const [, w] = Object.entries(M.players).find(([, p]) => !p.place);
      w.place = 1;
      w.outAt = Date.now();
      M.places.push({ place: 1, name: w.name });
      M.status = 'finished';
      if (M.clock.runningSince) { M.clock.elapsedMs += Date.now() - M.clock.runningSince; M.clock.runningSince = null; }
      M.notice = `${w.name} wins the tournament!`;
      Object.assign(res, { status: 'finished', notice: M.notice, left: 1, tables: 1 });
      await this.save();
      await this.pushAll({ status: 'finished', notice: M.notice, left: 1 }, me, true);
      await this.settle();
      return res;
    }

    const order = (b.order || []).filter((p) => tbl.pids.includes(p));
    tbl.stuck = order.length < 2;
    const before = this.liveTables().length;
    const moves = this.rebalance(me, order);
    const after = this.liveTables().length;

    // Send each move where it needs to go: the reporting table hears it in this answer, others by a call.
    const bySource = {}, byDest = {};
    for (const m of moves) {
      (bySource[m.from] ||= []).push({ pid: m.pid, to: m.to });
      (byDest[m.to] ||= []).push(m.pid);
    }
    res.moves = bySource[me] || [];
    if (byDest[me]) { res.add = byDest[me].map((pid) => this.seatInfo(pid)); tbl.stuck = false; }
    const common = { left: alive, tables: after };
    Object.assign(res, common, { clock: M.clock, status: M.status });
    if (after !== before) res.notice = after === 1 ? 'Final table!' : null;
    await this.save();

    const calls = [];
    for (const [code, list] of Object.entries(bySource)) if (code !== me) calls.push(this.callTable(code, '/mtt/update', { moves: list, ...common }));
    for (const [code, list] of Object.entries(byDest)) {
      if (code === me) continue;
      const names = list.map((pid) => M.players[pid].name).join(', ');
      calls.push(this.callTable(code, '/mtt/add', { players: list.map((pid) => this.seatInfo(pid)), notice: after === 1 ? 'Final table!' : `${names} joined from another table` }));
    }
    await Promise.all(calls);
    if (after !== before) await this.pushAll({ ...common, notice: after === 1 ? 'Final table!' : `Down to ${after} tables` }, me);
    await this.settle();
    return res;
  }

  liveTables() { return Object.entries(this.M.tables).filter(([, t]) => !t.closed && t.pids.length); }

  // Real tournament rules, kept simple: break a table as soon as everyone fits at one fewer,
  // otherwise keep tables within one player of each other. Moves happen only between hands.
  rebalance(me, order) {
    const M = this.M;
    const size = M.settings.tableSize;
    const moves = [];
    const move = (pid, from, to) => {
      M.tables[from].pids = M.tables[from].pids.filter((p) => p !== pid);
      M.tables[to].pids.push(pid);
      M.tables[to].stuck = false;
      M.players[pid].table = to;
      moves.push({ pid, from, to });
    };
    const live = this.liveTables();
    if (live.length < 2) return moves;
    const total = live.reduce((a, [, t]) => a + t.pids.length, 0);
    if (total <= size * (live.length - 1)) {
      const [bcode, bt] = live.slice().sort((x, y) => x[1].pids.length - y[1].pids.length || y[1].no - x[1].no)[0];
      // Only a table between hands can be broken: the one reporting now, or one stuck waiting for players.
      if (bcode !== me && !bt.stuck) return moves;
      const list = bcode === me ? order.slice() : [];
      for (const p of bt.pids) if (!list.includes(p)) list.push(p);
      for (const pid of list) {
        const dest = live.filter(([c, t]) => c !== bcode && t.pids.length < size).sort((x, y) => x[1].pids.length - y[1].pids.length || x[1].no - y[1].no)[0];
        if (!dest) break;
        move(pid, bcode, dest[0]);
      }
      if (!bt.pids.length) bt.closed = true;
      return moves;
    }
    const mine = M.tables[me];
    if (!mine || mine.closed) return moves;
    for (const pid of order) {
      const [dc, dt] = live.filter(([c]) => c !== me).sort((x, y) => x[1].pids.length - y[1].pids.length || x[1].no - y[1].no)[0];
      if (mine.pids.length - dt.pids.length <= 1) break;
      move(pid, me, dc);
    }
    return moves;
  }

  async callTable(code, path, body) {
    try {
      const r = await this.env.TABLE.get(this.env.TABLE.idFromName(code)).fetch(`https://table${path}`, { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      this.M.outbox.push({ code, path, body, at: Date.now() }); // tried again by the alarm
    }
  }

  // Tell every table (still playing, or all of them at the end so their proofs open).
  async pushAll(body, except = null, all = false) {
    const codes = Object.entries(this.M.tables).filter(([c, t]) => c !== except && (all || (!t.closed && t.pids.length))).map(([c]) => c);
    await Promise.all(codes.map((c) => this.callTable(c, '/mtt/update', body)));
  }

  async settle() {
    await this.save();
    await this.schedule();
    this.broadcast();
  }

  async alarm() {
    const M = this.M;
    if (!M) return;
    if (Date.now() - M.lastActivity > DELETE_AFTER_MS) { await this.ctx.storage.deleteAll(); this.M = null; return; }
    const box = M.outbox;
    M.outbox = [];
    for (const x of box) if (Date.now() - x.at < 3600000) await this.callTable(x.code, x.path, x.body);
    const at = M.settings.sponsor?.startAt;
    if (M.status === 'waiting' && at && Date.now() >= at - 500) {
      if (Object.keys(M.players).length >= 2) {
        const r = await this.start();
        if (r) { M.notice = `Could not start on time: ${r}`; M.settings.sponsor.startAt = null; }
      } else if (!M.graceUntil) { // short of players: keep sign-ups open a little longer
        M.graceUntil = at + (this.env.DEV && M.settings.sponsor.test ? 4000 : GRACE_MS); // local tests wait 4 s
        M.notice = 'Starts as soon as one more player joins (sign-ups stay open 15 more minutes).';
      } else if (Date.now() >= M.graceUntil - 500) await this.shortNight();
    }
    await this.settle();
  }

  // Still fewer than 2 players 15 minutes after the start time: the lone player wins (if the game says so) or the night is cancelled.
  async shortNight() {
    const M = this.M, sp = M.settings.sponsor;
    const people = Object.entries(M.players);
    const now = Date.now();
    M.graceUntil = null;
    M.status = 'finished';
    M.endedAt = now;
    if (people.length === 1 && sp.alone === 'win') {
      const [, w] = people[0];
      w.place = 1; w.outAt = now;
      M.startedAt = M.startedAt || now;
      M.places.push({ place: 1, name: w.name });
      M.notice = `${w.name} wins: nobody else signed up.`;
    } else {
      M.cancelled = true;
      M.notice = people.length ? 'Cancelled: not enough players signed up.' : 'Cancelled: nobody signed up.';
      if (sp.selfServe) { // a paid night: the sponsor gets a free re-run on a date they pick
        const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
        const r = await (await lobby.fetch('https://lobby/so-rr-credit', { method: 'POST', body: JSON.stringify({ id: sp.selfServe, code: M.id }) })).json().catch((e) => { console.log('rerun credit failed', e.message); return {}; });
        if (r.key) M.rerunLink = `https://abesden.com/sponsors/rerun/?o=${sp.selfServe}&k=${r.key}`;
      }
    }
    this.ctx.waitUntil(this.shortMail(people.length).catch((e) => console.log('short-night mail failed', e.message)));
    await this.pushAll({ status: 'finished', notice: M.notice, left: M.cancelled ? 0 : 1 });
  }

  async shortMail(n) {
    const { sendMail, mailReady } = await import('./mail.js');
    if (!mailReady(this.env)) return;
    const M = this.M, sp = M.settings.sponsor;
    const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
    const team = (await (await lobby.fetch('https://lobby/contact-to-get')).json()).to || this.env.CLAIMS_TO;
    let sponsorEmail = null;
    if (sp.selfServe) sponsorEmail = (await (await lobby.fetch('https://lobby/so-get?id=' + sp.selfServe)).json()).order?.email || null;
    const what = M.cancelled ? `was cancelled: ${n === 1 ? 'only one person' : 'nobody'} signed up.` : `ended early: only ${M.places[0].name} signed up, so they win 1st prize (${sp.prizes[0] || 'the prize'}).`;
    const text = `${M.settings.name} (${M.id}) ${what}\n\nWe waited 15 minutes past the start time for more players.\n\nGame page: https://abesden.com/m/${M.id}`;
    const tag = sp.test ? '[TEST] ' : '';
    if (team) await sendMail(this.env, { to: team, subject: `${tag}${M.cancelled ? 'Cancelled' : 'One player'}: ${M.settings.name}`, text: text + `\nSponsor: ${sp.name}${sponsorEmail ? ` <${sponsorEmail}>` : ''}${M.rerunLink ? `\nThey got a free re-run link: ${M.rerunLink}` : '\nPress Start now or set up a new night from /admin if needed.'}` });
    if (sponsorEmail) await sendMail(this.env, { to: sponsorEmail, replyTo: 'hello@webpros.net', subject: `${tag}About tonight's Abe’s Den game`,
      text: `Hi ${sp.name},\n\n${text}\n\n${M.cancelled ? (M.rerunLink ? `Your next night is on us. Pick a new date and time here and it is set up at once:\n${M.rerunLink}` : 'Reply to this email and we will set up another night with you.') : 'Your voucher goes to the winner as usual.'}\n\nAbe’s Den · https://abesden.com` });
  }

  async schedule() {
    const M = this.M;
    let t = M.outbox.length ? Date.now() + 5000 : M.lastActivity + DELETE_AFTER_MS + 1000;
    const at = M.graceUntil || M.settings.sponsor?.startAt;
    if (M.status === 'waiting' && at) t = Math.min(t, at);
    await this.ctx.storage.setAlarm(t);
  }

  async save() { if (this.M) await this.ctx.storage.put('M', this.M); }

  view(pid, email = null) {
    const M = this.M;
    const started = M.status !== 'waiting';
    const L = started ? levelInfo(M.clock, M.settings) : null;
    const list = Object.entries(M.players).map(([p, x]) => ({
      name: x.name, stack: x.stack, place: x.place, table: x.table ? M.tables[x.table].no : null, me: p === pid, at: x.at, bot: !!x.bot,
    }));
    if (started) list.sort((a, b) => (a.place || 0) - (b.place || 0) || b.stack - a.stack);
    else list.sort((a, b) => a.at - b.at);
    const mine = M.players[pid];
    const alive = Object.values(M.players).filter((x) => !x.place);
    return {
      t: 'state', now: Date.now(),
      me: { pid, member: !!email, host: pid === M.hostPid, registered: !!mine, name: mine?.name || null, table: mine?.table || null, place: mine?.place || null,
        claim: M.settings.sponsor && mine?.place && M.settings.sponsor.prizes[mine.place - 1] ? (M.claims[pid] ? 'sent' : 'open') : null,
        voucher: M.claims?.[pid]?.voucher || null },
      tourney: {
        id: M.id, status: M.status, notice: M.notice, cancelled: !!M.cancelled, graceUntil: M.graceUntil || null,
        settings: { ...M.settings, schedule: undefined },
        schedule: M.settings.schedule.slice(0, 12),
        players: list.map(({ at, ...x }) => x),
        left: alive.length, average: alive.length ? Math.round(alive.reduce((a, x) => a + x.stack, 0) / alive.length) : 0,
        tables: this.liveTables().map(([code, t]) => ({ code, no: t.no, count: t.pids.length })).sort((a, b) => a.no - b.no),
        history: Object.keys(M.tables), // every table of this tournament, for the hand history
        level: L, places: M.places.slice().sort((a, b) => a.place - b.place),
      },
    };
  }

  broadcast() {
    if (!this.M) return;
    for (const ws of this.ctx.getWebSockets()) {
      const { pid, email } = ws.deserializeAttachment() || {};
      try { ws.send(JSON.stringify(this.view(pid, email))); } catch {}
    }
    this.lobbyUpdate();
    this.registryUpdate();
  }

  registryUpdate() {
    const M = this.M;
    if (!this.env.LOBBY) return;
    const players = Object.values(M.players);
    const info = {
      id: M.id, kind: 'tourney', name: M.settings.name, mode: 'mtt', status: M.status,
      humans: players.filter((p) => !p.bot).length, bots: players.filter((p) => p.bot).length,
      left: players.filter((p) => !p.place).length, tables: this.liveTables().length, created: M.created,
      winner: M.places.find((p) => p.place === 1)?.name || null, cancelled: !!M.cancelled,
      sponsor: M.settings.sponsor ? M.settings.sponsor.name : null, venue: M.settings.sponsor?.venue || null, claims: M.claims ? Object.keys(M.claims).length : 0,
    };
    const key = JSON.stringify(info);
    if (key === this.lastReg && Date.now() - (this.lastRegAt || 0) < 60000) return;
    this.lastReg = key;
    this.lastRegAt = Date.now();
    this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby')).fetch('https://lobby/seen', { method: 'POST', body: JSON.stringify({ ...info, last: Date.now() }) }).catch(() => {});
  }

  lobbyUpdate() {
    if (!this.env.LOBBY || (!this.M.settings.public && !this.wasListed)) return;
    const key = JSON.stringify(this.publicInfo());
    if (key === this.lastLobby) return;
    this.lastLobby = key;
    this.wasListed = true;
    const stub = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
    stub.fetch('https://lobby/update', { method: 'POST', body: key }).catch(() => {});
  }
}
