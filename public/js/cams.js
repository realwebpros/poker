// Table webcams: each seated player's phone sends one small video (and their mic) to Cloudflare's
// video relay; everyone at the table pulls the others. Nothing is recorded.
// Spotlight: by default a camera sends only while it is that player's turn, and the mic only while
// they hold Talk (which also shows their face). Nothing is sent otherwise, so nothing is paid for. The relay's secret stays on
// our server: the phone talks to it only through /api/rtc/<table>/...
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const VIDEO = { width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { max: 15 }, facingMode: 'user' };
const MAX_BITRATE = 160000;

export const CAMS = {
  code: null, ident: null, send: null,
  local: null, pushPc: null, pushSession: null, camOn: false, starting: false,
  // When my face is sent: 'turn' (only while I act), 'hand' (while I'm dealt in), 'always'. Talk always shows it.
  mode: localStorage.getItem('sd.camMode') || (localStorage.getItem('sd.camAlways') === '1' ? 'always' : 'turn'),
  openMic: false, talking: false, myTurn: false, inHand: false,
  vSender: null, aSender: null, vTrack: null, aTrack: null, sending: { v: null, a: null },
  soundOn: true, pullPc: null, pullSession: null, pulled: new Map(), midTo: new Map(), streams: new Map(),
  queue: Promise.resolve(), layer: null, error: null, onChange: () => {},

  attach(code, ident, send) {
    this.code = code; this.ident = ident; this.send = send;
    if (!this.layer) {
      this.layer = document.createElement('div');
      this.layer.className = 'camlayer';
      document.body.appendChild(this.layer);
    }
  },

  // Leaving the table: hang up everything.
  detach() {
    this.stopPush(true);
    this.resetPull();
    this.code = null;
    if (this.layer) this.layer.innerHTML = '';
  },

  async rtc(path, body) {
    const r = await fetch(`/api/rtc/${this.code}/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pid: this.ident.pid, token: this.ident.token, ...body }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.errorCode) throw new Error(j.error || j.errorDescription || 'Video relay error');
    return j;
  },

  // ---------- my camera ----------
  async start() {
    if (this.camOn || this.starting) return;
    this.starting = true;
    this.error = null;
    this.onChange();
    try {
      this.local = await navigator.mediaDevices.getUserMedia({ video: VIDEO, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
      this.pushPc = pc;
      const tx = this.local.getTracks().map((track) => pc.addTransceiver(track, { direction: 'sendonly' }));
      const vsender = tx.find((t) => t.sender.track.kind === 'video')?.sender;
      this.vSender = vsender || null;
      this.aSender = tx.find((t) => t.sender.track.kind === 'audio')?.sender || null;
      this.vTrack = this.local.getVideoTracks()[0] || null;
      this.aTrack = this.local.getAudioTracks()[0] || null;
      this.sending = { v: true, a: true };
      await pc.setLocalDescription(await pc.createOffer());
      const tracks = tx.map((t) => ({ location: 'local', mid: t.mid, trackName: t.sender.track.kind }));
      const r = await this.rtc('push', { sdp: pc.localDescription.sdp, tracks });
      await pc.setRemoteDescription(r.sessionDescription);
      this.pushSession = r.sessionId;
      if (vsender) {
        const p = vsender.getParameters();
        p.encodings = (p.encodings && p.encodings.length ? p.encodings : [{}]).map((e) => ({ ...e, maxBitrate: MAX_BITRATE }));
        vsender.setParameters(p).catch(() => {});
      }
      await waitConnected(pc);
      pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' && this.pushPc === pc) this.restart(); });
      this.camOn = true;
      this.apply();
      this.announce();
    } catch (e) {
      this.stopPush(true);
      this.error = e.name === 'NotAllowedError' ? 'Camera permission was turned down' : (e.message || 'Camera could not start');
    } finally {
      this.starting = false;
      this.onChange();
      this.layout();
    }
  },

  async restart() { this.stopPush(false); await this.start(); },

  announce() {
    if (this.send) this.send({ t: 'cam', on: this.camOn, session: this.pushSession, mode: this.mode, turnOnly: this.mode !== 'always', talk: this.talking, openMic: this.openMic });
  },

  get videoLive() { return this.camOn && (this.mode === 'always' || (this.mode === 'hand' && this.inHand) || this.myTurn || this.talking); },
  get audioLive() { return this.camOn && (this.openMic || this.talking); },

  // Send or stop sending each track without hanging up (no new connection needed).
  apply() {
    const v = this.videoLive, a = this.audioLive;
    if (this.vSender && this.sending.v !== v) { this.sending.v = v; this.vSender.replaceTrack(v ? this.vTrack : null).catch(() => {}); }
    // The mic stays connected but silent (almost no data), so others can pick it up the moment you talk.
    if (this.aTrack) this.aTrack.enabled = a;
    this.layout();
  },

  setTurn(on, inHand = on) { if (this.myTurn !== on || this.inHand !== inHand) { this.myTurn = on; this.inHand = inHand; this.apply(); } },

  talk(on) {
    if (!this.camOn || this.talking === on) return;
    this.talking = on;
    this.apply();
    this.announce();
    this.onChange();
  },

  setMode(m) {
    this.mode = m;
    localStorage.setItem('sd.camMode', m);
    this.apply();
    if (this.camOn) this.announce();
    this.onChange();
  },

  stopPush(tell = true) {
    const was = this.camOn;
    this.local?.getTracks().forEach((t) => t.stop());
    try { this.pushPc?.close(); } catch {}
    this.local = null; this.pushPc = null; this.pushSession = null; this.camOn = false; this.talking = false;
    this.vSender = this.aSender = this.vTrack = this.aTrack = null;
    if (tell && was && this.send) this.send({ t: 'cam', on: false });
    this.onChange();
    this.layout();
  },

  setOpenMic(on) {
    this.openMic = on;
    this.apply();
    if (this.camOn) this.announce();
    this.onChange();
  },

  setSound(on) {
    this.soundOn = on;
    this.layer?.querySelectorAll('audio').forEach((a) => { a.muted = !on; if (on) a.play().catch(() => {}); });
    this.onChange();
  },

  // ---------- everyone else's cameras ----------
  // Called with every table update: pull new cameras, drop ones that went away.
  sync(cams) {
    const want = new Map(cams.filter((c) => c.session && c.session !== this.pushSession).map((c) => [c.session, c]));
    this.wanted = want;
    this.queue = this.queue.then(() => this.syncNow()).catch(() => {});
    this.layout();
  },

  async syncNow() {
    const want = this.wanted || new Map();
    const gone = [...this.pulled.keys()].filter((k) => !want.has(k.split('|')[0]));
    if (gone.length) this.resetPull();
    // Each camera has two tracks; pull whichever we don't have yet.
    const missing = [];
    for (const [s] of want) for (const kind of ['video', 'audio']) if (!this.pulled.has(`${s}|${kind}`)) missing.push({ location: 'remote', sessionId: s, trackName: kind });
    if (!missing.length || !this.code) return;
    if (!this.pullPc) {
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
      this.pullPc = pc;
      pc.ontrack = (ev) => {
        const who = this.midTo.get(ev.transceiver.mid);
        if (!who) return;
        let ms = this.streams.get(who);
        if (!ms) { ms = new MediaStream(); this.streams.set(who, ms); }
        ms.addTrack(ev.track);
        if (ev.track.kind === 'audio') this.attachAudio(who, ev.track);
        this.layout();
      };
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed' && this.pullPc === pc) { this.resetPull(); this.sync([...(this.wanted || new Map()).values()]); }
      });
    }
    const tracks = missing;
    let r;
    try {
      r = await this.rtc('pull', { sessionId: this.pullSession, tracks });
    } catch {
      setTimeout(() => this.sync([...(this.wanted || new Map()).values()]), 3000); // the camera may still be connecting
      return;
    }
    this.pullSession = r.sessionId;
    let failed = 0;
    (r.tracks || []).forEach((t, i) => {
      if (t.errorCode || !t.mid) { failed++; return; }
      const who = t.sessionId || tracks[i].sessionId;
      this.midTo.set(t.mid, who);
      this.pulled.set(`${who}|${t.trackName || tracks[i].trackName}`, true);
    });
    // A track that has not started flowing yet cannot be pulled: try again shortly, a few times.
    if (failed) {
      this.retries = (this.retries || 0) + 1;
      if (this.retries <= 8) setTimeout(() => this.sync([...(this.wanted || new Map()).values()]), 1500);
    } else this.retries = 0;
    if (r.requiresImmediateRenegotiation && r.sessionDescription) {
      const pc = this.pullPc;
      await pc.setRemoteDescription(r.sessionDescription);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.rtc('renegotiate', { sessionId: this.pullSession, sdp: pc.localDescription.sdp });
    }
  },

  // Voices play from their own hidden element, so you hear someone even while their face is hidden.
  attachAudio(who, track) {
    let el = this.layer?.querySelector(`audio[data-who="${who}"]`);
    if (!el) { el = document.createElement('audio'); el.dataset.who = who; el.autoplay = true; this.layer?.appendChild(el); }
    el.srcObject = new MediaStream([track]);
    el.muted = !this.soundOn;
    el.play().catch(() => {});
  },

  resetPull() {
    this.layer?.querySelectorAll('audio').forEach((a) => a.remove());
    try { this.pullPc?.close(); } catch {}
    this.pullPc = null; this.pullSession = null;
    this.pulled.clear(); this.midTo.clear(); this.streams.clear();
    if (this.layer) this.layer.querySelectorAll('[data-remote-tile]').forEach((el) => el.remove());
  },

  // Where the big face goes: upright, in the open felt between the middle of the table and your cards;
  // sideways, the lower-left corner of the table area. Null = no room, so it grows beside its seat instead.
  spotSlot() {
    const stage = document.querySelector('#stage');
    if (!stage || stage.classList.contains('story')) return null;
    const sr = stage.getBoundingClientRect();
    if (innerWidth > innerHeight) {
      const size = Math.round(Math.min(160, sr.height * 0.5));
      return { size, left: Math.round(sr.left + Math.max(16, parseFloat(getComputedStyle(stage).paddingLeft) - 44)), top: Math.round(sr.bottom - size - 14) };
    }
    const mid = stage.querySelector('.center')?.getBoundingClientRect();
    const mine = stage.querySelector('.seat.me .cards .c, .seat.me .plate')?.getBoundingClientRect();
    const top0 = mid ? mid.bottom + 8 : sr.top + sr.height * 0.55;
    const bottom = mine ? mine.top - 8 : sr.bottom - 120;
    const size = Math.round(Math.min(160, innerWidth * 0.42, bottom - top0));
    if (size < 90) return null;
    return { size, left: Math.round(sr.left + sr.width / 2 - size / 2), top: Math.round(top0 + (bottom - top0 - size) / 2) };
  },

  // ---------- drawing: a round face next to each seat's name plate ----------
  // cams: [{ seat, session, me, show, spot, talk }]
  layout(cams) {
    if (cams) this.lastCams = cams;
    const list = this.lastCams || [];
    const layer = this.layer;
    if (!layer) return;
    const keep = new Set();
    // ONE player gets the big face: whoever is talking, else whoever's turn it is. Never you: you know your own face.
    const live = (c) => !c.me && c.show && this.streams.get(c.session);
    const star = list.find((c) => live(c) && c.talk) || list.find((c) => live(c) && c.spot);
    const spotSlot = star ? this.spotSlot() : null;
    for (const c of list) {
      const stream = c.me ? (this.camOn ? this.local : null) : (c.show ? this.streams.get(c.session) : null);
      const plate = document.querySelector(`#stage [data-seat="${c.seat}"] [data-anchor]`);
      const small = !!document.querySelector('#stage.story');
      if (!stream || !plate) continue;
      const key = c.me ? 'me' : c.session;
      keep.add(key);
      let tile = layer.querySelector(`[data-key="${key}"]`);
      if (!tile) {
        tile = document.createElement('div');
        tile.className = 'camtile' + (c.me ? ' me' : '');
        tile.dataset.key = key;
        if (!c.me) tile.dataset.remoteTile = '1';
        tile.innerHTML = '<video autoplay playsinline muted></video><b class="camname"></b>';
        layer.appendChild(tile);
      }
      const v = tile.querySelector('video');
      if (v.srcObject !== stream) { v.srcObject = stream; v.muted = true; v.play().catch(() => {}); }
      const talking = c.me ? this.talking : c.talk;
      tile.classList.toggle('talk', !!talking);
      tile.classList.toggle('hidden-from-others', !!c.me && !this.videoLive);
      tile.classList.toggle('spot', !!c.spot);
      const r = plate.getBoundingClientRect();
      const big = c === star;
      tile.classList.toggle('big', big);
      const nm = tile.querySelector('.camname');
      if (nm) nm.textContent = c.me ? 'You' : (c.name || '');
      // Whoever's turn it is, or whoever is talking, gets a BIG face (a third of a phone's width, or ~40% of a
      // sideways screen's height); everyone else a small one beside their name. Story view's map stays small.
      if (big && !small && spotSlot) {
        tile.style.cssText = `width:${spotSlot.size}px;height:${spotSlot.size}px;left:${spotSlot.left}px;top:${spotSlot.top}px`;
        continue;
      }
      const size = small ? (big ? 72 : 34) : Math.round(Math.max(48, Math.min(80, innerWidth / 8)));
      let left = small ? r.right - 6 : r.left - size + 12;
      if (left < 4) left = r.right - 12;
      if (left + size > innerWidth - 4) left = r.left - size + 6;
      left = Math.max(4, Math.min(innerWidth - size - 4, left));
      const top = Math.max(4, Math.min(innerHeight - size - 4, r.top + r.height / 2 - size / 2));
      tile.style.cssText = `width:${size}px;height:${size}px;left:${left}px;top:${top}px`;
    }
    layer.querySelectorAll('.camtile').forEach((t) => { if (!keep.has(t.dataset.key)) t.remove(); });
    // A player whose camera went away entirely: drop their voice too.
    const pulledNow = new Set(this.streams.keys());
    layer.querySelectorAll('audio').forEach((a) => { if (!pulledNow.has(a.dataset.who)) a.remove(); });
  },
};

function waitConnected(pc, ms = 8000) {
  return new Promise((resolve, reject) => {
    if (pc.connectionState === 'connected') return resolve();
    const t = setTimeout(() => reject(new Error('Could not reach the video relay')), ms);
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'connected') { clearTimeout(t); resolve(); }
      if (pc.connectionState === 'failed') { clearTimeout(t); reject(new Error('Could not reach the video relay')); }
    });
  });
}
