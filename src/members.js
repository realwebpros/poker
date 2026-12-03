// Members: people who signed up with their email. One Durable Object holds them all.
// Signing in = proving the email with a 6-digit code (typed in, so it works inside an installed phone app too).
// A member's identity IS a device identity (pid + token): the first device's pair becomes the member's, and
// any other device that signs in adopts that same pair. Signing out makes the device a fresh guest again.
import { DurableObject } from 'cloudflare:workers';
import { sha256Hex } from '../public/js/shuffle.js';
import { sendMail, mailReady } from './mail.js';
import { cleanText } from './table.js';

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

// Who is this device? The member, or null. (Local dev servers with DEV=1 let guests play, for the bot tests.)
export async function whois(env, pid, token) {
  if (!env.MEMBERS) return null;
  const r = await env.MEMBERS.get(env.MEMBERS.idFromName('members')).fetch('https://members/whois', { method: 'POST', body: JSON.stringify({ pid, token }) });
  return (await r.json()).member;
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
        subject: `${code} is your Square Deal code`,
        text: `Your Square Deal ${member ? 'sign-in' : 'sign-up'} code is ${code}\n\nType it into the box on wpn.us. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email.\n\nSquare Deal · play chips only · https://wpn.us`,
        html: `<div style="font-family:Inter,Arial,sans-serif;max-width:440px;margin:auto;padding:24px;color:#15181d"><div style="font-weight:800;font-size:18px">♠ Square Deal</div><p>Your ${member ? 'sign-in' : 'sign-up'} code is</p><div style="font-size:34px;font-weight:800;letter-spacing:.12em;background:#f2f3f5;border-radius:12px;padding:14px;text-align:center">${code}</div><p style="color:#555">Type it into the box on wpn.us. It works for 15 minutes. If you did not ask for this, ignore this email.</p></div>`,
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
      let m = await S.get('e:' + email);
      if (!m) {
        const pid = String(b.pid || ''), token = String(b.token || '');
        if (!/^[a-z0-9]{8,40}$/.test(pid) || token.length < 20) return json({ error: 'bad identity' }, 400);
        if (await S.get('p:' + pid)) return json({ error: 'This device is signed in to another account. Sign out first.' }, 409);
        m = { email, pid, token, name: cleanText(b.name, 20) || '', created: Date.now() };
        await S.put('p:' + pid, email);
      }
      m.last = Date.now();
      await S.put('e:' + email, m);
      return json({ ok: true, email, pid: m.pid, token: m.token, name: m.name, created: m.created });
    }

    if (path === '/whois') { // { pid, token } -> the member, if this pair belongs to one
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m || !same(m.token, String(b.token || ''))) return json({ member: null });
      return json({ member: { email: m.email, name: m.name, created: m.created } });
    }

    if (path === '/name') {
      const email = await S.get('p:' + String(b.pid || ''));
      const m = email && await S.get('e:' + email);
      if (!m || !same(m.token, String(b.token || ''))) return json({ error: 'Not signed in' }, 403);
      m.name = cleanText(b.name, 20) || m.name;
      await S.put('e:' + email, m);
      return json({ ok: true });
    }

    if (path === '/list') { // admin
      const rows = [...(await S.list({ prefix: 'e:' })).values()].map(({ token, pid, ...m }) => m).sort((a, b) => b.created - a.created);
      return json({ members: rows });
    }
    return json({ error: 'not found' }, 404);
  }
}
