// The contact form on a LOCAL server: a message becomes a ticket, the admin sees it, notes and status stick,
// bad input and robots are turned away, and only an admin can read tickets.  node test/contact.mjs [baseUrl]
const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const KEY = 'local-admin-key-for-dev-only-123';
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const post = async (p, body, h = {}) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const A = { 'x-admin-key': KEY };
const msg = { about: 'bar', name: 'Test Bar Owner', email: 'success+contact@simulator.amazonses.com', business: 'The Test Tap', message: 'We want a Tuesday pilot. ' + Date.now() };
const r = await post('/api/contact', msg);
check(r.status === 200 && r.j.no > 100, 'message becomes ticket #' + r.j.no);
check((await post('/api/contact', { ...msg, email: 'nope' })).status === 400, 'bad email refused');
check((await post('/api/contact', { ...msg, message: '' })).status === 400, 'empty message refused');
const bot = await post('/api/contact', { ...msg, website: 'http://spam' });
check(bot.status === 200 && bot.j.no === 0, 'robot (hidden field) gets a fake ok and no ticket');
check((await fetch(BASE + '/api/admin/tickets')).status === 403, 'tickets are admin only');
let list = await (await fetch(BASE + '/api/admin/tickets', { headers: A })).json();
const t = list.tickets.find((x) => x.no === r.j.no);
check(t && t.status === 'new' && t.message === msg.message && t.business === 'The Test Tap', 'admin sees the new ticket');
check(!list.tickets.some((x) => x.message === msg.message && x.no !== r.j.no), 'robot message not kept');
await post('/api/admin/ticket', { no: r.j.no, note: 'Called them back' }, A);
await post('/api/admin/ticket', { no: r.j.no, status: 'done' }, A);
list = await (await fetch(BASE + '/api/admin/tickets', { headers: A })).json();
const t2 = list.tickets.find((x) => x.no === r.j.no);
check(t2.status === 'done' && t2.notes[0].text === 'Called them back', 'note and done saved');
check((await post('/api/admin/contact-to', { to: 'not-an-email' }, A)).status === 400, 'bad forward address refused');
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
