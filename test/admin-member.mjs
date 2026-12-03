// Admin by account: a member with the admin flag opens /api/admin/*; others and old key links do not.
// node test/admin-member.mjs [base]   (local dev server; ADMIN_KEY from .dev.vars sets the flag)
import fs from 'node:fs';
import { makeMember } from './lib-member.mjs';
import { randomHex } from '../public/js/shuffle.js';
const base = process.argv[2] || 'http://127.0.0.1:8799';
const KEY = fs.readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/ADMIN_KEY=["']?([^"'\r\n]+)/)[1];
let fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail++; };
const mk = async (email) => { const id = { email, pid: randomHex(10), token: randomHex(24) }; await makeMember(base, id); return id; };
const boss = await mk(`boss${Date.now()}@example.com`), joe = await mk(`joe${Date.now()}@example.com`);
const as = (m) => ({ 'x-pid': m.pid, 'x-token': m.token });
ok((await fetch(base + '/api/admin/games', { headers: as(boss) })).status === 403, 'member without the flag is refused');
const r = await fetch(base + '/api/admin/admin-flag', { method: 'POST', headers: { 'x-admin-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: boss.email, on: true }) });
ok(r.ok, 'server key can set the admin flag');
ok((await fetch(base + '/api/admin/games', { headers: as(boss) })).status === 200, 'admin member gets in by their own sign-in');
ok((await fetch(base + '/api/admin/games', { headers: as(joe) })).status === 403, 'another member is still refused');
ok((await fetch(base + '/api/admin/games', { headers: { 'x-pid': boss.pid, 'x-token': randomHex(24) } })).status === 403, 'wrong token is refused');
ok((await fetch(base + '/api/admin/games')).status === 403, 'no identity is refused');
const me = await (await fetch(base + '/api/me', { method: 'POST', body: JSON.stringify({ pid: boss.pid, token: boss.token }) })).json();
ok(me.member?.admin === true, 'whois reports admin');
console.log(fail ? `${fail} failed` : 'all good'); process.exit(fail ? 1 : 0);
