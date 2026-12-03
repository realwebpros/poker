// Table webcams: each seated player's phone sends one small video (and their mic) to Cloudflare's
// video relay; everyone at the table pulls the others. Nothing is recorded. The relay's secret stays on
// our server: the phone talks to it only through /api/rtc/<table>/...
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const VIDEO = { width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { max: 15 }, facingMode: 'user' };
const MAX_BITRATE = 160000;

export const CAMS = {
  code: null, ident: null, send: null,
  local: null, pushPc: null, pushSession: null, camOn: false, micOn: true, starting: false,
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
      this.local.getAudioTracks().forEach((t) => (t.enabled = this.micOn));
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
      this.pushPc = pc;
      const tx = this.local.getTracks().map((track) => pc.addTransceiver(track, { direction: 'sendonly' }));
      const vsender = tx.find((t) => t.sender.track.kind === 'video')?.sender;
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
    if (this.send) this.send({ t: 'cam', on: this.camOn, session: this.pushSession, mic: this.micOn });
  },

  stopPush(tell = true) {
    const was = this.camOn;
    this.local?.getTracks().forEach((t) => t.stop());
    try { this.pushPc?.close(); } catch {}
    this.local = null; this.pushPc = null; this.pushSession = null; this.camOn = false;
    if (tell && was && this.send) this.send({ t: 'cam', on: false });
    this.onChange();
    this.layout();
  },

  setMic(on) {
    this.micOn = on;
    this.local?.getAudioTracks().forEach((t) => (t.enabled = on));
    if (this.camOn) this.announce();
    this.onChange();
  },

  setSound(on) {
    this.soundOn = on;
    this.layer?.querySelectorAll('video[data-remote]').forEach((v) => { v.muted = !on; if (on) v.play().catch(() => {}); });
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
    const gone = [...this.pulled.keys()].filter((s) => !want.has(s));
    if (gone.length) this.resetPull();
    const add = [...want.keys()].filter((s) => !this.pulled.has(s));
    if (!add.length || !this.code) return;
    if (!this.pullPc) {
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
      this.pullPc = pc;
      pc.ontrack = (ev) => {
        const who = this.midTo.get(ev.transceiver.mid);
        if (!who) return;
        let ms = this.streams.get(who);
        if (!ms) { ms = new MediaStream(); this.streams.set(who, ms); }
        ms.addTrack(ev.track);
        this.layout();
      };
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed' && this.pullPc === pc) { this.resetPull(); this.sync([...(this.wanted || new Map()).values()]); }
      });
    }
    const tracks = add.flatMap((s) => [{ location: 'remote', sessionId: s, trackName: 'video' }, { location: 'remote', sessionId: s, trackName: 'audio' }]);
    let r;
    try {
      r = await this.rtc('pull', { sessionId: this.pullSession, tracks });
    } catch {
      setTimeout(() => this.sync([...(this.wanted || new Map()).values()]), 3000); // the camera may still be connecting
      return;
    }
    this.pullSession = r.sessionId;
    (r.tracks || []).forEach((t, i) => {
      if (t.errorCode || !t.mid) return;
      const who = t.sessionId || tracks[i].sessionId;
      this.midTo.set(t.mid, who);
      this.pulled.set(who, true);
    });
    if (r.requiresImmediateRenegotiation && r.sessionDescription) {
      const pc = this.pullPc;
      await pc.setRemoteDescription(r.sessionDescription);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.rtc('renegotiate', { sessionId: this.pullSession, sdp: pc.localDescription.sdp });
    }
  },

  resetPull() {
    try { this.pullPc?.close(); } catch {}
    this.pullPc = null; this.pullSession = null;
    this.pulled.clear(); this.midTo.clear(); this.streams.clear();
    if (this.layer) this.layer.querySelectorAll('[data-remote-tile]').forEach((el) => el.remove());
  },

  // ---------- drawing: a round face next to each seat's name plate ----------
  // cams: [{ seat, session, mic, me }]
  layout(cams) {
    if (cams) this.lastCams = cams;
    const list = this.lastCams || [];
    const layer = this.layer;
    if (!layer) return;
    const keep = new Set();
    for (const c of list) {
      const stream = c.me ? (this.camOn ? this.local : null) : this.streams.get(c.session);
      const plate = document.querySelector(`#stage .seat[data-seat="${c.seat}"] .plate`);
      if (!stream || !plate) continue;
      const key = c.me ? 'me' : c.session;
      keep.add(key);
      let tile = layer.querySelector(`[data-key="${key}"]`);
      if (!tile) {
        tile = document.createElement('div');
        tile.className = 'camtile' + (c.me ? ' me' : '');
        tile.dataset.key = key;
        if (!c.me) tile.dataset.remoteTile = '1';
        tile.innerHTML = `<video autoplay playsinline ${c.me ? 'muted' : 'data-remote'}></video><span class="micoff" hidden></span>`;
        layer.appendChild(tile);
      }
      const v = tile.querySelector('video');
      if (v.srcObject !== stream) { v.srcObject = stream; if (!c.me) v.muted = !this.soundOn; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
      tile.querySelector('.micoff').hidden = c.mic !== false;
      const r = plate.getBoundingClientRect();
      const size = Math.round(Math.max(44, Math.min(72, innerWidth / 9)));
      let left = r.left - size + 12;
      if (left < 4) left = r.right - 12;
      tile.style.cssText = `width:${size}px;height:${size}px;left:${left}px;top:${r.top + r.height / 2 - size / 2}px`;
    }
    layer.querySelectorAll('.camtile').forEach((t) => { if (!keep.has(t.dataset.key)) t.remove(); });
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
