// Square Deal: routes requests to tables (Durable Objects), the public lobby, and the app files.
import { DurableObject } from 'cloudflare:workers';
import { Table } from './table.js';
import { Tourney } from './tourney.js';
import { sha256Hex } from '../public/js/shuffle.js';

export { Table, Tourney };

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

    if (path === '/api/tables' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
      const pid = String(body.pid || '');
      const token = String(body.token || '');
      if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
      const tokenHash = await sha256Hex(token);
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        const stub = env.TABLE.get(env.TABLE.idFromName(code));
        const r = await stub.fetch('https://table/init', {
          method: 'POST', body: JSON.stringify({ code, pid, tokenHash, settings: body.settings || {} }),
        });
        if (r.status === 200) return json({ code });
      }
      return json({ error: 'Could not make a table, try again' }, 503);
    }

    if (path === '/api/tourneys' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
      const pid = String(body.pid || '');
      const token = String(body.token || '');
      if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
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

    const mm = path.match(/^\/api\/m\/([A-Z0-9]{6})(\/.*)?$/i);
    if (mm) {
      const sub = mm[2] || '/info';
      if (!/^\/(info|ws)$/.test(sub)) return json({ error: 'not found' }, 404);
      const inner = new URL(`https://tourney${sub}`);
      inner.search = url.search;
      const r = await env.TOURNEY.get(env.TOURNEY.idFromName(mm[1].toUpperCase())).fetch(new Request(inner, request));
      if (sub === '/ws') return r;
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

    if (path === '/api/lobby') {
      const stub = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
      return stub.fetch('https://lobby/list');
    }

    if (path.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(request);
  },
};

// The list of public tables. Tables report themselves here when something changes.
export class Lobby extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const tables = (await this.ctx.storage.get('tables')) || {};
    const now = Date.now();
    if (url.pathname === '/update') {
      const info = await request.json();
      if (info.public && (info.players > 0 || info.mode === 'mtt')) tables[info.id] = { ...info, at: now };
      else delete tables[info.id];
      for (const [k, v] of Object.entries(tables)) if (now - v.at > 6 * 3600 * 1000) delete tables[k];
      await this.ctx.storage.put('tables', tables);
      return json({ ok: true });
    }
    const list = Object.values(tables).filter((t) => now - t.at < 6 * 3600 * 1000)
      .sort((a, b) => b.players - a.players || b.at - a.at).slice(0, 100);
    return json({ tables: list });
  }
}
