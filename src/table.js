// One poker table = one Durable Object. It holds the whole game, talks to every player over a
// WebSocket, deals each hand with the provably fair shuffle, and keeps every hand's proof.
import { DurableObject } from 'cloudflare:workers';
import { whois, seatName } from './members.js';
import { nextDeal, startHand, act, legal, timeoutAction, pot } from '../public/js/engine.js';
import { botMove, botStyle } from '../public/js/bot.js';
import { DRAND, roundAt, roundTime, randomHex, sha256Hex, hexToBytes, shuffleDeck } from '../public/js/shuffle.js';

const IDLE_REVEAL_MS = 30 * 60 * 1000; // sealed proofs open after 30 quiet minutes
const DELETE_AFTER_MS = 45 * 24 * 3600 * 1000; // an untouched table is removed after 45 days
const PAUSE_AFTER_FOLD = 2500;
const PAUSE_AFTER_SHOWDOWN = 6000;
const KEEP_HANDS = 1000;
const MAX_CHAT = 40;
export const BOT_NAMES = ['Ada', 'Bix', 'Cleo', 'Dash', 'Echo', 'Fitz', 'Gus', 'Hazel', 'Iggy', 'Juno', 'Kit', 'Lou', 'Moss', 'Nell', 'Otto', 'Pip'];
export const randomBotName = (taken) => {
  const free = BOT_NAMES.filter((n) => !taken.some((t) => t.toLowerCase() === n.toLowerCase()));
  return free.length ? free[crypto.getRandomValues(new Uint32Array(1))[0] % free.length] : 'Bot ' + (taken.length + 1);
};

export const BLIND_LADDER = [
  [5, 10], [10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600],
  [400, 800], [500, 1000], [700, 1400], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [5000, 10000],
  [7500, 15000], [10000, 20000], [15000, 30000], [25000, 50000],
];

export function cleanSettings(input = {}) {
  const num = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const mode = ['tourney', 'mtt'].includes(input.mode) ? input.mode : 'cash';
  const bb = num(input.bb, 2, 100000, 20);
  const s = {
    name: cleanText(input.name, 40) || (mode === 'tourney' ? 'Tournament' : 'Friday game'),
    mode,
    bb,
    sb: num(input.sb, 1, bb, Math.max(1, Math.floor(bb / 2))),
    startStack: num(input.startStack, bb * 10, bb * 10000, bb * 100),
    maxSeats: num(input.maxSeats, 2, 9, 9),
    turnSeconds: [15, 20, 30, 45, 60, 90].includes(Number(input.turnSeconds)) ? Number(input.turnSeconds) : 30,
    proofs: input.proofs === 'hand' ? 'hand' : 'end',
    public: !!input.public,
    levelMinutes: num(input.levelMinutes, 2, 60, 10),
    // Tournaments: start by themselves once this many players are in (0 = the host presses Start).
    startWhen: mode === 'cash' ? 0 : num(input.startWhen, 0, 90, 0),
  };
  if (s.startWhen === 1) s.startWhen = 2;
  if (mode !== 'cash') {
    // The ladder starts at the chosen big blind.
    const start = BLIND_LADDER.findIndex(([, b]) => b >= bb);
    s.schedule = BLIND_LADDER.slice(start < 0 ? 0 : start);
    [s.sb, s.bb] = s.schedule[0];
  }
  return s;
}

// Which blind level a tournament clock is at.
export function levelInfo(clock, settings, now = Date.now()) {
  const elapsed = clock.elapsedMs + (clock.runningSince ? now - clock.runningSince : 0);
  const lvlMs = settings.levelMinutes * 60000;
  const lvl = Math.min(Math.floor(elapsed / lvlMs), settings.schedule.length - 1);
  const next = settings.schedule[lvl + 1];
  return {
    lvl, level: lvl + 1, sb: settings.schedule[lvl][0], bb: settings.schedule[lvl][1], next: next || null,
    levelEndsIn: next ? lvlMs - (elapsed % lvlMs) : null, running: !!clock.runningSince,
  };
}

export function cleanText(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export class Table extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.T = null;
    this.dealing = false;
    ctx.blockConcurrencyWhile(async () => { this.T = (await ctx.storage.get('T')) || null; });
    // Phones send "ping" every 25 s to keep the connection open; answered without waking the table up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ---------- HTTP (from the Worker) ----------
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/init' && request.method === 'POST') {
      if (this.T) return json({ error: 'taken' }, 409);
      const body = await request.json();
      const settings = cleanSettings(body.settings);
      this.T = {
        id: body.code, created: Date.now(), hostPid: body.pid, auth: { [body.pid]: body.tokenHash },
        house: body.house ? String(body.house).slice(0, 20) : null, // an always-open public tournament the Lobby keeps (ranked)
        settings, seats: new Array(settings.maxSeats).fill(null), button: -1, handNo: 0, hand: null,
        status: settings.mode === 'tourney' ? 'waiting' : 'running',
        pending: null, nextAt: null, deadline: null, lastActivity: Date.now(),
        tourney: settings.mode === 'tourney' ? { elapsedMs: 0, runningSince: null, places: [] } : null,
        chat: [], history: [], sealed: [], notice: null,
      };
      await this.save();
      return json({ ok: true });
    }
    if (path === '/mtt/init' && request.method === 'POST') {
      // A table of a multi-table tournament: players and chips come from the tournament.
      if (this.T) return json({ error: 'taken' }, 409);
      const b = await request.json();
      const settings = { ...b.settings, maxSeats: b.settings.tableSize, public: false };
      const seats = new Array(settings.maxSeats).fill(null);
      this.T = {
        id: b.code, created: Date.now(), hostPid: null, auth: {}, settings, seats, button: -1, handNo: 0, hand: null,
        status: b.status, pending: null, nextAt: null, deadline: null, lastActivity: Date.now(),
        tourney: { ...b.clock, places: [] }, chat: [], history: [], sealed: [], notice: null,
        mtt: { code: b.tourney, no: b.no, left: b.left, tables: b.tables, moved: {}, out: {}, reportDue: false, stuckSent: false, retryAt: null },
      };
      this.addPlayers(b.players);
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + 4000); // start by itself: a table of only bots has no phone to wake it
      return json({ ok: true });
    }
    if (!this.T) return json({ error: 'No table with that code' }, 404);
    if (path === '/admin-close' && request.method === 'POST') {
      // Closed from the admin page: tell everyone, then forget the table completely.
      for (const ws of this.ctx.getWebSockets()) {
        try { ws.send(JSON.stringify({ t: 'closed', text: 'This table was closed.' })); ws.close(4000, 'closed'); } catch {}
      }
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.T = null;
      return json({ ok: true });
    }
    if (path.startsWith('/mtt/') && this.T.mtt) return this.mttMessage(path, await request.json());
    if (path === '/info') return json(this.publicInfo());
    if (path === '/rtc-check' && request.method === 'POST') {
      // The video relay may be used only by someone known to this table; sending video needs a seat.
      const b = await request.json();
      const known = this.T.auth[b.pid];
      if (!known || known !== await sha256Hex(String(b.token || ''))) return json({ ok: false }, 403);
      return json({ ok: true, seated: this.T.seats.some((x) => x && x.pid === b.pid) });
    }
    if (path === '/ws') return this.connect(request, url);
    if (path === '/hands') return json({ table: this.T.id, settings: this.T.settings, hands: this.T.history.slice().reverse() });
    const m = path.match(/^\/hands\/(\d+)$/);
    if (m) {
      const rec = await this.ctx.storage.get(handKey(Number(m[1])));
      if (!rec) return json({ error: 'No such hand' }, 404);
      if (rec.revealed) return json(rec);
      // Sealed: what the whole table saw, plus your own two cards if you prove it is you.
      const view = sealedView(rec), pid = request.headers.get('x-pid'), token = request.headers.get('x-token');
      const seat = pid && token && this.T.auth[pid] === (await sha256Hex(token)) ? rec.dealOrder.find((s) => rec.names[s].pid === pid) : null;
      if (seat != null) view.holes = { ...view.holes, [seat]: rec.holes[seat] };
      return json(view);
    }
    return json({ error: 'not found' }, 404);
  }

  publicInfo() {
    const T = this.T;
    return {
      id: T.id, name: T.settings.name, mode: T.settings.mode, sb: T.settings.sb, bb: T.settings.bb,
      maxSeats: T.settings.maxSeats, players: T.seats.filter(Boolean).length, status: T.status, public: T.settings.public,
      ...(T.house ? { house: T.house, startStack: T.settings.startStack, levelMinutes: T.settings.levelMinutes } : {}),
    };
  }

  async connect(request, url) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const pid = cleanId(url.searchParams.get('pid'));
    const token = url.searchParams.get('token') || '';
    if (!pid || token.length < 20) return new Response('bad identity', { status: 400 });
    const hash = await sha256Hex(token);
    const known = this.T.auth[pid];
    if (known && known !== hash) return new Response('identity mismatch', { status: 403 });
    if (!known) { this.T.auth[pid] = hash; }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [pid]);
    const member = await whois(this.env, pid, token).catch(() => null);
    pair[1].serializeAttachment({ pid, member: !!member || !!this.env.DEV });
    this.touch();
    await this.save();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // ---------- WebSocket messages ----------
  async webSocketMessage(ws, raw) {
    if (!this.T) return;
    const { pid, member } = ws.deserializeAttachment() || {};
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const err = (text) => ws.send(JSON.stringify({ t: 'error', text }));
    const T = this.T;
    const seatIdx = T.seats.findIndex((s) => s && s.pid === pid);
    const seat = seatIdx >= 0 ? T.seats[seatIdx] : null;
    const isHost = pid === T.hostPid;
    const inLiveHand = T.hand && T.hand.street !== 'done' && seatIdx >= 0 && T.hand.players[seatIdx] && !T.hand.players[seatIdx].folded;
    this.touch();

    switch (msg.t) {
      case 'ping': ws.send(JSON.stringify({ t: 'pong', now: Date.now() })); return;
      case 'hello': break;

      case 'seed': {
        if (!T.pending || msg.hand !== T.pending.no || !seat) return;
        if (typeof msg.seed !== 'string' || !/^[0-9a-f]{32,64}$/.test(msg.seed)) return;
        if (!T.pending.clientSeeds[pid]) T.pending.clientSeeds[pid] = msg.seed;
        await this.save();
        return;
      }

      case 'sit': {
        if (!member) return err('Sign in to play. It is free: just your email.');
        let name = cleanText(msg.name, 20);
        if (!name) return err('Pick a name first');
        if (!pid.startsWith('bot')) { const sn = await seatName(this.env, pid, name); if (sn.error) return err(sn.error); if (sn.name) name = sn.name; } // one name, one player
        if (seat || T.seats.some((x) => x && x.pid === pid)) return err('You already have a seat'); // re-check: the name lookup awaited
        const i = Number(msg.seat);
        if (!(i >= 0 && i < T.seats.length) || T.seats[i]) return err('That seat is taken');
          if (T.mtt) return err('The tournament gives out the seats.');
        if (T.settings.mode === 'tourney' && T.status !== 'waiting') return err('This tournament has started. You can watch.');
        T.seats[i] = { pid, name, stack: T.settings.startStack, buyIns: 1, away: false, timeouts: 0, sitOut: false };
        // "Start when N sit down": the Nth player starts it, same as the host pressing Start.
        const want = Math.min(T.settings.startWhen || 0, T.seats.length);
        if (T.settings.mode === 'tourney' && T.status === 'waiting' && want >= 2 && T.seats.filter(Boolean).length >= want) {
          T.status = 'running';
          T.tourney.runningSince = Date.now();
          T.notice = 'Everyone is here. Shuffle up and deal!';
        }
        break;
      }

      case 'stand': {
        if (!seat) return;
        if (T.mtt || (T.settings.mode === 'tourney' && T.status !== 'waiting' && T.status !== 'finished')) {
          seat.away = true; // in a tournament you keep your chips and get folded automatically
        } else if (inLiveHand) {
          seat.leaving = true; // folded when it is their turn, removed when the hand ends
          this.afterAction();
        } else {
          T.seats[seatIdx] = null;
        }
        break;
      }

      case 'away': {
        if (!seat) return;
        seat.away = !!msg.on;
        seat.timeouts = 0;
        break;
      }

      case 'rebuy': {
        if (!seat || T.settings.mode !== 'cash') return;
        if (inLiveHand) return err('Wait for this hand to finish');
        if (seat.stack > 0) return err('You still have chips');
        seat.stack = T.settings.startStack;
        seat.buyIns += 1;
        seat.away = false;
        break;
      }

      case 'act': {
        if (!T.hand || T.hand.toAct !== seatIdx || seatIdx < 0) return err('Not your turn');
        const r = act(T, seatIdx, { type: msg.type, to: msg.to });
        if (!r.ok) return err(r.error);
        seat.timeouts = 0;
        if (seat.away) seat.away = false;
        this.afterAction();
        break;
      }

      case 'cam': {
        if (!seat) return;
        const session = typeof msg.session === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(msg.session) ? msg.session : null;
        const mode = ['turn', 'hand', 'always'].includes(msg.mode) ? msg.mode : (msg.turnOnly === false ? 'always' : 'turn');
        seat.cam = msg.on && session ? { session, mode, turnOnly: mode !== 'always', talk: !!msg.talk, openMic: !!msg.openMic } : null;
        break;
      }

      case 'chat': {
        const text = cleanText(msg.text, 200);
        const name = seat ? seat.name : cleanText(msg.name, 20) || 'Watcher';
        const last = T.chat[T.chat.length - 1];
        if (!text || (last && last.pid === pid && Date.now() - last.at < 700)) return;
        T.chat.push({ pid, name, text, at: Date.now() });
        if (T.chat.length > MAX_CHAT) T.chat.shift();
        break;
      }

      // ----- host -----
      case 'start': {
        if (!isHost) return;
        if (T.status === 'waiting' && T.settings.mode === 'tourney') {
          if (T.seats.filter(Boolean).length < 2) return err('Need at least two players');
          T.status = 'running';
          T.tourney.runningSince = Date.now();
        } else if (T.status === 'paused') {
          T.status = 'running';
          if (T.tourney) T.tourney.runningSince = Date.now();
        }
        break;
      }
      case 'pause': {
        if (!isHost || T.status !== 'running') return;
        T.status = 'paused';
        if (T.tourney && T.tourney.runningSince) {
          T.tourney.elapsedMs += Date.now() - T.tourney.runningSince;
          T.tourney.runningSince = null;
        }
        if (T.pending && !this.dealing) { T.pending = null; T.nextAt = null; } // never dealt, so nothing to prove
        break;
      }
      case 'blinds': {
        if (!isHost || T.settings.mode !== 'cash') return;
        const bb = Math.floor(Number(msg.bb));
        if (!(bb >= 2 && bb <= 100000)) return err('Bad blinds');
        T.settings.bb = bb;
        T.settings.sb = Math.max(1, Math.floor(bb / 2));
        T.notice = `Blinds are now ${T.settings.sb}/${T.settings.bb} from the next hand`;
        break;
      }
      case 'addbot': {
        if (!isHost || T.mtt) return;
        if (T.settings.mode === 'tourney' && T.status !== 'waiting') return err('Add bots before the tournament starts');
        const free = T.seats.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
        if (!free.length) return err('No empty seats');
        const want = Number(msg.seat);
        const i = free.includes(want) ? want : free[0];
        const name = randomBotName(T.seats.filter(Boolean).map((x) => x.name));
        T.seats[i] = { pid: 'bot' + randomHex(8), name, stack: T.settings.startStack, buyIns: 1, away: false, timeouts: 0, sitOut: false, bot: true };
        break;
      }
      case 'kick': {
        if (!isHost) return;
        const i = Number(msg.seat);
        const s = T.seats[i];
        if (!s || s.pid === T.hostPid) return;
        if (T.hand && T.hand.street !== 'done' && T.hand.players[i] && !T.hand.players[i].folded) {
          s.leaving = true;
          this.afterAction();
        } else T.seats[i] = null;
        break;
      }
      case 'reveal': {
        if (!isHost) return;
        await this.revealAll();
        break;
      }
      case 'reset': { // play again with the same people (tournament) or fresh stacks (cash)
        if (!isHost || (T.hand && T.hand.street !== 'done')) return err('Finish the hand first');
        await this.revealAll();
        for (const s of T.seats) if (s) { s.stack = T.settings.startStack; s.buyIns = 1; s.place = null; s.away = false; }
        T.hand = null;
        T.button = -1;
        if (T.settings.mode === 'tourney') {
          [T.settings.sb, T.settings.bb] = T.settings.schedule[0];
          T.tourney = { elapsedMs: 0, runningSince: null, places: [] };
          T.status = 'waiting';
        }
        break;
      }
      default: return;
    }
    await this.settle();
  }

  // Every change ends here: reveal if due, line up the next hand, save, set the alarm, tell everyone.
  async settle() {
    const M = this.T.mtt;
    if (M && M.reportDue) await this.report();
    await this.maybePrepare();
    if (M && M.reportDue && !M.retryAt) { await this.report(); await this.maybePrepare(); } // a stuck table asks right away
    if (this.needReveal) { this.needReveal = false; await this.revealAll(); }
    await this.save();
    await this.schedule();
    this.broadcast();
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    this.broadcast();
  }
  async webSocketError() { this.broadcast(); }

  // ---------- the game clock ----------
  async alarm() {
    if (!this.T) return;
    const T = this.T;
    const now = Date.now();
    if (T.pending && T.nextAt && now >= T.nextAt - 50) await this.deal();
    if (T.hand && T.hand.street !== 'done' && T.deadline && now >= T.deadline - 50) {
      const seatIdx = T.hand.toAct;
      const s = T.seats[seatIdx];
      if (s && s.bot) {
        this.botAct(seatIdx);
      } else {
        timeoutAction(T, seatIdx);
        if (s) { s.timeouts = (s.timeouts || 0) + 1; if (s.timeouts >= 2) s.away = true; }
      }
      this.afterAction();
    }
    if (now - T.lastActivity > IDLE_REVEAL_MS && T.sealed.length) await this.revealAll();
    if (now - T.lastActivity > DELETE_AFTER_MS) {
      await this.ctx.storage.deleteAll();
      this.T = null;
      return;
    }
    await this.settle();
  }

  async schedule() {
    const T = this.T;
    const times = [];
    if (T.pending && T.nextAt) times.push(T.nextAt);
    if (T.hand && T.hand.street !== 'done' && T.deadline) times.push(T.deadline);
    if (T.mtt && T.mtt.reportDue) times.push(T.mtt.retryAt || Date.now() + 3000);
    if (T.sealed.length) times.push(T.lastActivity + IDLE_REVEAL_MS + 1000);
    times.push(T.lastActivity + DELETE_AFTER_MS + 1000);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 10, Math.min(...times)));
  }

  // Step 1 of a hand: lock in the server's secret and pick a future drand round, before anything is known.
  async maybePrepare() {
    const T = this.T;
    if (!T || T.status !== 'running' || T.pending || this.dealing) return;
    if (T.hand && T.hand.street !== 'done') return;
    if (T.mtt && T.mtt.reportDue) return;
    this.applyAway();
    if (!this.humanPlaying()) return; // bots never play on by themselves
    if (!nextDeal(T)) {
      // A tournament table that cannot deal (one player left here) asks the tournament for company.
      if (T.mtt && !T.mtt.stuckSent && T.seats.some(Boolean)) { T.mtt.stuckSent = true; T.mtt.reportDue = true; }
      return;
    }
    const serverSeed = randomHex(32);
    const now = Date.now();
    let pause = 0;
    if (T.hand && T.hand.street === 'done') {
      pause = (T.hand.result && !T.hand.result.byFold ? PAUSE_AFTER_SHOWDOWN : PAUSE_AFTER_FOLD) - (now - (T.hand.endedAt || now));
    }
    const committedRound = roundAt(now);
    const dealAfter = now + Math.max(pause, 1500);
    let drandRound = committedRound + 1;
    while (roundTime(drandRound) < dealAfter) drandRound++;
    const commit = await sha256Hex(hexToBytes(serverSeed));
    T.pending = { no: T.handNo + 1, serverSeed, commit, committedRound, drandRound, clientSeeds: {} };
    T.nextAt = roundTime(drandRound) + 400;
  }

  // A cash table deals only while at least one person (not a bot) is sitting in. Tournaments play out.
  humanPlaying() {
    const T = this.T;
    if (T.settings.mode !== 'cash') return true;
    return T.seats.some((s) => s && !s.bot && !s.sitOut && s.stack > 0);
  }

  // In a cash game, players marked away sit out (not dealt). In a tournament they are dealt and auto-folded.
  applyAway() {
    const T = this.T;
    for (const s of T.seats) if (s) s.sitOut = T.settings.mode === 'cash' ? !!s.away : false;
    return true;
  }

  // Step 2: the drand round is out. Mix everything, shuffle, deal.
  async deal() {
    const T = this.T;
    if (this.dealing || !T.pending) return;
    this.dealing = true;
    try {
      const p = T.pending;
      if (T.settings.mode !== 'cash') this.updateLevel();
      this.applyAway();
      const plan = this.humanPlaying() ? nextDeal(T) : null;
      if (!plan || T.status !== 'running') { T.pending = null; T.nextAt = null; return; }
      const drand = await fetchDrand(p.drandRound);
      const clientSeeds = { ...p.clientSeeds };
      const deck = await shuffleDeck({
        serverSeed: p.serverSeed, tableId: T.id, handNo: p.no, drandRound: p.drandRound,
        drandRandomness: drand ? drand.randomness : null, clientSeeds,
      });
      const startStacks = {};
      for (const s of plan.dealOrder) startStacks[s] = T.seats[s].stack;
      T.handNo = p.no;
      startHand(T, { deck, handNo: p.no, plan });
      const h = T.hand;
      h.startStacks = startStacks;
      h.blinds = { sb: T.settings.sb, bb: T.settings.bb };
      h.startedAt = Date.now();
      h.proof = { commit: p.commit, committedRound: p.committedRound, serverSeed: p.serverSeed, drand, clientSeeds, drandRound: p.drandRound };
      h.names = Object.fromEntries(plan.dealOrder.map((s) => [s, { pid: T.seats[s].pid, name: T.seats[s].name }]));
      T.pending = null;
      T.nextAt = null;
      T.notice = null;
      this.afterAction();
    } finally {
      this.dealing = false;
    }
  }

  updateLevel() {
    const T = this.T;
    const t = T.tourney;
    const { lvl } = levelInfo(t, T.settings);
    if (lvl !== t.level) {
      if (t.level != null) T.notice = `Blinds up: ${T.settings.schedule[lvl][0]}/${T.settings.schedule[lvl][1]}`;
      t.level = lvl;
    }
    [T.settings.sb, T.settings.bb] = T.settings.schedule[lvl];
  }

  // After any action: auto-act for away players, set the clock, or wrap up a finished hand.
  afterAction() {
    const T = this.T;
    const h = T.hand;
    let guard = 0;
    while (h && h.street !== 'done' && guard++ < 50) {
      const s = T.seats[h.toAct];
      if (s && s.leaving) act(T, h.toAct, { type: 'fold' });
      else if (s && s.away) timeoutAction(T, h.toAct);
      else break;
    }
    if (h && h.street !== 'done') {
      const s = T.seats[h.toAct];
      // A bot "thinks" for a second or two, then the alarm makes its move.
      T.deadline = Date.now() + (s && s.bot ? 900 + Math.floor(Math.random() * 1400) : T.settings.turnSeconds * 1000);
    } else {
      T.deadline = null;
      if (h && !h.endedAt) this.endHand();
    }
  }

  botAct(seat) {
    const T = this.T;
    const h = T.hand;
    const L = legal(T, seat);
    if (!L) return;
    // Only its own cards and what is on the table: the same view a person in that seat has.
    const move = botMove({ hole: h.players[seat].hole, board: h.board, legal: L, stack: T.seats[seat].stack, bb: T.settings.bb,
      players: h.dealOrder.length, style: botStyle(T.seats[seat].name) });
    const r = act(T, seat, move);
    if (!r.ok) timeoutAction(T, seat);
  }

  endHand() {
    const T = this.T;
    const h = T.hand;
    h.endedAt = Date.now();
    if (T.settings.mode === 'cash') for (const s of T.seats) if (s && s.bot && s.stack === 0) { s.stack = T.settings.startStack; s.buyIns += 1; }
    const rec = {
      v: 1, table: T.id, hand: h.no, mode: T.settings.mode, blinds: h.blinds,
      commit: h.proof.commit, committedRound: h.proof.committedRound, serverSeed: h.proof.serverSeed,
      drand: h.proof.drand, clientSeeds: h.proof.clientSeeds,
      button: h.button, dealOrder: h.dealOrder, names: h.names,
      holes: Object.fromEntries(h.dealOrder.map((s) => [s, h.players[s].hole])),
      board: h.board, deck: h.deck, log: h.log, result: h.result,
      startedAt: h.startedAt, endedAt: h.endedAt, revealed: T.settings.proofs === 'hand',
    };
    this.ctx.storage.put(handKey(h.no), rec);
    if (!rec.revealed) T.sealed.push(h.no);
    const winners = Object.entries(h.result.won).map(([s, n]) => `${h.names[s].name} +${n}`).join(', ');
    T.history.push({ no: h.no, at: h.endedAt, winners, revealed: rec.revealed, board: h.board,
      net: Object.fromEntries(h.dealOrder.map((s) => [h.names[s].pid.slice(0, 8), (h.result.won[s] || 0) - h.players[s].total])) }); // what the hand cost or made each person
    if (T.history.length > 300) T.history.shift();
    if (h.no > KEEP_HANDS) this.ctx.storage.delete(handKey(h.no - KEEP_HANDS));

    // Multi-table: the tournament gives out places and moves players, so report and wait for its answer.
    if (T.mtt) {
      T.mtt.busted = h.dealOrder.filter((s) => T.seats[s] && T.seats[s].stack === 0)
        .sort((a, b) => h.startStacks[b] - h.startStacks[a]).map((s) => T.seats[s].pid);
      T.mtt.reportDue = true;
    }
    // Tournament: who busted, and in what place. A bigger stack at the start of the hand places higher.
    if (T.settings.mode === 'tourney') {
      const busted = h.dealOrder.filter((s) => T.seats[s] && T.seats[s].stack === 0 && !T.seats[s].place)
        .sort((a, b) => h.startStacks[b] - h.startStacks[a]);
      const alive = T.seats.filter((s) => s && s.stack > 0);
      busted.forEach((s, i) => {
        const place = alive.length + 1 + i;
        T.seats[s].place = place;
        T.tourney.places.push({ place, name: T.seats[s].name, pid: T.seats[s].pid });
      });
      if (alive.length === 1) {
        const w = alive[0];
        w.place = 1;
        T.tourney.places.push({ place: 1, name: w.name, pid: w.pid });
        T.status = 'finished';
        if (T.tourney.runningSince) { T.tourney.elapsedMs += Date.now() - T.tourney.runningSince; T.tourney.runningSince = null; }
        T.notice = `${w.name} wins the tournament!${T.house ? ' Points go to the rankings.' : ''}`;
        this.needReveal = true;
        if (T.house) this.rankResults();
      }
    }
    for (let i = 0; i < T.seats.length; i++) if (T.seats[i] && T.seats[i].leaving) T.seats[i] = null;
  }

  // An always-open public tournament counts toward the rankings: send the places to Members (once per table).
  rankResults() {
    const T = this.T;
    if (!this.env.MEMBERS || T.ranked) return;
    T.ranked = true;
    const humans = T.tourney.places.filter((p) => !T.seats.find((s) => s && s.pid === p.pid)?.bot);
    const body = JSON.stringify({ code: T.id, name: T.settings.name, field: humans.length, places: humans.map(({ pid, name, place }) => ({ pid, name, place })) });
    const p = this.env.MEMBERS.get(this.env.MEMBERS.idFromName('members')).fetch('https://members/results', { method: 'POST', body }).catch(() => {});
    this.ctx.waitUntil?.(p);
  }

  // ---------- multi-table tournament ----------
  tourneyStub() { return this.env.TOURNEY.get(this.env.TOURNEY.idFromName(this.T.mtt.code)); }

  addPlayers(players) {
    const T = this.T;
    for (const p of players || []) {
      if (T.seats.some((s) => s && s.pid === p.pid)) continue;
      const free = T.seats.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
      if (!free.length) break;
      const i = free[crypto.getRandomValues(new Uint32Array(1))[0] % free.length];
      T.seats[i] = { pid: p.pid, name: p.name, stack: p.stack, buyIns: 1, away: !!p.away, timeouts: 0, sitOut: false, bot: !!p.bot };
      if (p.tokenHash) T.auth[p.pid] = p.tokenHash;
      delete T.mtt.moved[p.pid];
    }
    T.mtt.stuckSent = false;
  }

  // Tell the tournament how this table stands after a hand, then do what it says (places, moves).
  async report() {
    const T = this.T;
    if (this.reporting) return;
    this.reporting = true;
    try {
      const busted = T.mtt.busted || [];
      // Who moves first if players must leave: the one due to post the big blind next, then onward.
      const plan = nextDeal(T);
      const order = plan ? [...plan.dealOrder.slice(1), plan.dealOrder[0]] : T.seats.map((s, i) => (s && s.stack > 0 ? i : -1)).filter((i) => i >= 0);
      const body = {
        table: T.id, handNo: T.handNo, busted,
        stacks: Object.fromEntries(T.seats.filter(Boolean).map((s) => [s.pid, s.stack])),
        order: order.map((i) => T.seats[i].pid),
      };
      let r;
      try {
        const res = await this.tourneyStub().fetch('https://tourney/report', { method: 'POST', body: JSON.stringify(body) });
        if (!res.ok) throw new Error('report ' + res.status);
        r = await res.json();
      } catch (e) {
        T.mtt.retryAt = Date.now() + 3000;
        return;
      }
      T.mtt.reportDue = false;
      T.mtt.retryAt = null;
      T.mtt.busted = [];
      for (const [pid, place] of Object.entries(r.places || {})) {
        T.mtt.out[pid] = place;
        const i = T.seats.findIndex((s) => s && s.pid === pid);
        if (i >= 0 && T.seats[i].stack === 0) T.seats[i] = null;
      }
      this.applyMtt(r);
    } finally {
      this.reporting = false;
    }
  }

  applyMtt(r) {
    const T = this.T;
    for (const m of r.moves || []) { // only ever sent between hands
      const i = T.seats.findIndex((s) => s && s.pid === m.pid);
      if (i >= 0) { T.seats[i] = null; T.mtt.moved[m.pid] = m.to; }
    }
    if (r.add && r.add.length) this.addPlayers(r.add);
    if (r.left != null) T.mtt.left = r.left;
    if (r.tables != null) T.mtt.tables = r.tables;
    if (r.notice) T.notice = r.notice;
    if (r.clock) { T.tourney.elapsedMs = r.clock.elapsedMs; T.tourney.runningSince = r.clock.runningSince; }
    if (r.status && T.status !== 'finished') {
      if (r.status === 'paused' && T.pending && !this.dealing) { T.pending = null; T.nextAt = null; }
      T.status = r.status;
    }
    if (r.status === 'finished') {
      if (r.final) { for (const s of T.seats) if (s && r.final[s.pid]) s.place = r.final[s.pid]; } // ended early: everyone left has a place
      else { const w = T.seats.find((s) => s && s.stack > 0); if (w) w.place = 1; }
      this.needReveal = true;
    }
  }

  async mttMessage(path, body) {
    const T = this.T;
    if (path === '/mtt/add') {
      this.addPlayers(body.players);
      if (body.notice) T.notice = body.notice;
    } else if (path === '/mtt/update') {
      this.applyMtt(body);
    } else return json({ error: 'not found' }, 404);
    await this.settle();
    return json({ ok: true });
  }

  async revealAll() {
    const T = this.T;
    for (const no of T.sealed) {
      const rec = await this.ctx.storage.get(handKey(no));
      if (rec) { rec.revealed = true; await this.ctx.storage.put(handKey(no), rec); }
      const hh = T.history.find((x) => x.no === no);
      if (hh) hh.revealed = true;
    }
    T.sealed = [];
    await this.save();
  }

  touch() { this.T.lastActivity = Date.now(); }

  async save() {
    if (this.T) await this.ctx.storage.put('T', this.T);
  }

  // ---------- what each person may see ----------
  view(pid, connected) {
    const T = this.T;
    const h = T.hand;
    const mySeat = T.seats.findIndex((s) => s && s.pid === pid);
    const seats = T.seats.map((s, i) => s && {
      name: s.name, stack: s.stack, away: !!s.away, buyIns: s.buyIns, place: s.place || null,
      connected: !!s.bot || connected.has(s.pid), host: s.pid === T.hostPid, me: i === mySeat, bot: !!s.bot, cam: s.cam && connected.has(s.pid) ? s.cam : null,
    });
    let hand = null;
    if (h) {
      const players = {};
      for (const s of h.dealOrder) {
        const p = h.players[s];
        const shown = h.result && h.result.shown[s];
        players[s] = {
          committed: h.street === 'done' ? 0 : p.committed, total: p.total, folded: p.folded, allIn: p.allIn,
          hole: s === mySeat || shown ? p.hole : null,
        };
      }
      hand = {
        no: h.no, button: h.button, sbSeat: h.sbSeat, bbSeat: h.bbSeat, street: h.street, board: h.board,
        pot: pot(h), currentBet: h.currentBet, toAct: h.toAct, deadline: T.deadline, players,
        result: h.result && { pots: h.result.pots, won: h.result.won, hands: h.result.hands, byFold: h.result.byFold },
        last: h.log.slice(-12), log: h.log.filter((l) => l.type !== 'result'), logLen: h.log.length, dealOrder: h.dealOrder, blinds: h.blinds, names: h.names,
        commit: h.proof.commit, drandRound: h.proof.drandRound, drandOk: !!h.proof.drand,
        mySeedIn: !!h.proof.clientSeeds[pid],
      };
    }
    const t = T.tourney;
    let tourney = null;
    if (t) {
      const L = levelInfo(t, T.settings);
      tourney = {
        level: L.level, sb: L.sb, bb: L.bb, next: L.next, levelEndsIn: L.levelEndsIn, running: L.running,
        places: t.places.slice().sort((a, b) => a.place - b.place), left: T.seats.filter((s) => s && s.stack > 0).length,
      };
      if (T.mtt) Object.assign(tourney, { mtt: T.mtt.code, tableNo: T.mtt.no, tables: T.mtt.tables, left: T.mtt.left });
    }
    return {
      t: 'state', now: Date.now(),
      me: {
        pid, seat: mySeat, host: pid === T.hostPid,
        movedTo: T.mtt ? T.mtt.moved[pid] || null : null, out: T.mtt ? T.mtt.out[pid] || null : null,
      },
      table: {
        id: T.id, settings: { ...T.settings, schedule: undefined }, status: T.status, seats, handNo: T.handNo,
        notice: T.notice, watchers: Math.max(0, connected.size - T.seats.filter((s) => s && connected.has(s.pid)).length),
      },
      hand,
      legal: h && mySeat >= 0 ? legal(T, mySeat) : null,
      pending: T.pending && T.pending.commit ? { no: T.pending.no, commit: T.pending.commit, drandRound: T.pending.drandRound, dealAt: T.nextAt } : null,
      tourney,
      chat: T.chat.slice(-25),
      proofs: { sealed: T.sealed.length, latest: T.history.length ? T.history[T.history.length - 1].no : 0, revealedUpTo: lastRevealed(T) },
    };
  }

  broadcast() {
    if (!this.T) return;
    const sockets = this.ctx.getWebSockets();
    const connected = new Set(sockets.map((ws) => (ws.deserializeAttachment() || {}).pid).filter(Boolean));
    for (const ws of sockets) {
      const { pid } = ws.deserializeAttachment() || {};
      try { ws.send(JSON.stringify(this.view(pid, connected))); } catch {}
    }
    this.lobbyUpdate();
    this.registryUpdate(connected);
  }

  // The admin list of every table. Sent when who is playing changes, or at most once a minute otherwise.
  registryUpdate(connected) {
    const T = this.T;
    if (!this.env.LOBBY) return;
    const seated = T.seats.filter(Boolean);
    const info = {
      id: T.id, kind: 'table', name: T.settings.name, mode: T.settings.mode, status: T.status,
      humans: seated.filter((x) => !x.bot).length, bots: seated.filter((x) => x.bot).length,
      online: seated.filter((x) => !x.bot && connected.has(x.pid)).length, watching: Math.max(0, connected.size - seated.filter((x) => connected.has(x.pid)).length),
      hands: T.handNo, created: T.created, blinds: `${T.settings.sb}/${T.settings.bb}`, tourney: T.mtt ? T.mtt.code : null,
    };
    const key = JSON.stringify({ ...info, hands: 0 });
    const now = Date.now();
    if (key === this.lastReg && now - (this.lastRegAt || 0) < 60000) return;
    this.lastReg = key;
    this.lastRegAt = now;
    const stub = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
    stub.fetch('https://lobby/seen', { method: 'POST', body: JSON.stringify({ ...info, last: now }) }).catch(() => {});
  }

  lobbyUpdate() {
    const T = this.T;
    if (!T.settings.public || !this.env.LOBBY) return;
    const info = this.publicInfo();
    const key = JSON.stringify(info);
    if (key === this.lastLobby) return;
    this.lastLobby = key;
    const stub = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
    stub.fetch('https://lobby/update', { method: 'POST', body: key }).catch(() => {});
  }
}

function lastRevealed(T) {
  for (let i = T.history.length - 1; i >= 0; i--) if (T.history[i].revealed) return T.history[i].no;
  return 0;
}

const handKey = (n) => `hand:${String(n).padStart(7, '0')}`;
const cleanId = (v) => (typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v) ? v : null);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

// Before the secret is revealed: show only what everyone at the table already saw.
function sealedView(rec) {
  const shown = (rec.result && rec.result.shown) || {};
  return {
    v: rec.v, table: rec.table, hand: rec.hand, mode: rec.mode, blinds: rec.blinds, sealed: true,
    commit: rec.commit, committedRound: rec.committedRound, drand: rec.drand, clientSeeds: rec.clientSeeds,
    button: rec.button, dealOrder: rec.dealOrder, names: rec.names, holes: shown, board: rec.board,
    log: rec.log, result: rec.result, startedAt: rec.startedAt, endedAt: rec.endedAt,
  };
}

// Ask drand relays for a round. Checks the number really comes from its signature.
async function fetchDrand(round) {
  const deadline = Date.now() + 9000;
  while (Date.now() < deadline) {
    for (const relay of DRAND.relays) {
      try {
        const r = await fetch(`${relay}/${DRAND.chain}/public/${round}`, { signal: AbortSignal.timeout(2500) });
        if (!r.ok) continue;
        const j = await r.json();
        if (j.round !== round || !/^[0-9a-f]+$/.test(j.signature || '')) continue;
        if ((await sha256Hex(hexToBytes(j.signature))) !== j.randomness) continue;
        return { round: j.round, randomness: j.randomness, signature: j.signature };
      } catch {}
    }
    await new Promise((res) => setTimeout(res, 700));
  }
  return null;
}
