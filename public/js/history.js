// Hand history: every hand at a table in plain words, street by street, with who had what.
// Like a real table: you see your own cards and the ones turned over at the end. Cards other people folded, or won
// with and didn't have to show, stay private here even after the shuffle proof opens.
import { best } from './evaluator.js';

const STREET = { preflop: 'Before the flop', flop: 'The flop', turn: 'The turn', river: 'The river' };
const aHand = (n) => n.toLowerCase().replace(/^(pair|straight|flush|full house|royal flush)\b/, 'a $1');
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// What each seat put in, street by street, from the log.
export function putIn(log) {
  const total = {}, street = {};
  for (const l of log) {
    if (l.type === 'deal') { for (const k in street) street[k] = 0; continue; }
    if (l.seat == null) continue;
    const add = l.to != null ? l.to - (street[l.seat] || 0) : l.amount || 0;
    street[l.seat] = (street[l.seat] || 0) + add;
    total[l.seat] = (total[l.seat] || 0) + add;
  }
  return total;
}

// H: helpers from app.js. codes: the tables to show (a big tournament can move you between several), newest first.
export async function openHistory(codes, H, want = null) {
  const { esc, fmt, cardHTML, icon, api, sheet, ME, actionWords } = H;
  const mine8 = ME.pid.slice(0, 8);
  const auth = { headers: { 'x-pid': ME.pid, 'x-token': ME.token } };
  let rows = [], only = false, shown = 40;
  const el = sheet('Hand history', '<div class="empty">Loading…</div>').querySelector('.sheet-body');
  try {
    const all = await Promise.all(codes.map((c) => api(`/api/t/${c}/hands`).then((r) => r.hands.map((h) => ({ ...h, code: c })), () => [])));
    rows = all.flat().sort((a, b) => b.at - a.at);
  } catch { /* shown as empty */ }
  if (!el.isConnected) return;
  const inIt = (r) => r.net && r.net[mine8] != null;
  const haveMine = rows.some(inIt);
  const view = () => (only ? rows.filter(inIt) : rows);
  const signed = (n) => `<b class="hh-net ${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}</b>`;
  const when = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  function showList() {
    const v = view();
    el.innerHTML = `${haveMine ? `<div class="seg" style="margin-bottom:8px"><button data-only="" class="${only ? '' : 'on'}">Every hand</button><button data-only="1" class="${only ? 'on' : ''}">Hands I was dealt</button></div>` : ''}
      ${v.length ? v.slice(0, shown).map((r, i) => `<button class="hh-row" data-i="${i}"><span class="hh-no">${r.no}</span><span class="hh-w">${esc(r.winners.replace(/ \+(\d+)/g, (_, n) => ` won ${fmt(Number(n))}`))}<small>${when(r.at)}${codes.length > 1 ? ` · table ${r.code}` : ''}</small></span>${inIt(r) ? `<span class="hh-me"><small>You</small>${signed(r.net[mine8])}</span>` : ''}</button>`).join('') : '<div class="empty">No finished hands yet.</div>'}
      ${v.length > shown ? '<button class="btn" data-more style="width:100%;margin-top:10px">Show older hands</button>' : ''}`;
    el.querySelectorAll('[data-only]').forEach((b) => (b.onclick = () => { only = !!b.dataset.only; shown = 40; showList(); }));
    el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => showHand(Number(b.dataset.i))));
    const m = el.querySelector('[data-more]'); if (m) m.onclick = () => { shown += 60; showList(); };
  }

  async function showHand(i) {
    const v = view(), r = v[i];
    if (!r) return showList();
    el.innerHTML = '<div class="empty">Loading…</div>';
    let h;
    try { h = await api(`/api/t/${r.code}/hands/${r.no}`, auth); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    if (!el.isConnected) return;
    el.innerHTML = `<div class="hh-nav"><button class="btn small" data-back>${icon('list')} All hands</button><span></span>
        <button class="btn small" data-go="${i + 1}" ${v[i + 1] ? '' : 'disabled'}>Earlier</button><button class="btn small" data-go="${i - 1}" ${v[i - 1] ? '' : 'disabled'}>Later</button></div>
      ${handHTML(h)}
      <p class="small muted" style="margin:14px 0 0">You see your own cards and any that were shown at the end. What others folded stays private.</p>`;
    el.querySelector('[data-back]').onclick = showList;
    el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => showHand(Number(b.dataset.go))));
    el.closest('.sheet').scrollTop = 0;
  }

  function handHTML(h) {
    const name = (s) => (h.names[s]?.pid === ME.pid ? 'You' : esc(h.names[s]?.name || `Seat ${Number(s) + 1}`));
    const you = (s) => h.names[s]?.pid === ME.pid;
    const R = h.result, put = putIn(h.log);
    // the end first: that is the question people come with
    const wins = R.pots.filter((p) => !p.returned);
    const top = wins.map((p, k) => {
      const w = p.winners, hand = !R.byFold && R.hands[w[0]];
      const verb = w.length > 1 ? 'split' : you(w[0]) ? 'win' : 'wins';
      return `<b>${list(w.map(name))}</b> ${verb} ${wins.length > 1 ? (k ? 'the side pot, ' : 'the main pot, ') : ''}<b>${fmt(p.amount)}</b>${hand ? ` with ${esc(aHand(hand.name))}` : ''}`;
    });
    const back = R.pots.filter((p) => p.returned).map((p) => `${fmt(p.amount)} went back to ${you(p.winners[0]) ? 'you' : name(p.winners[0])}: nobody could match it.`);
    let out = `<div class="hh-top"><div class="small muted">Hand ${h.hand} · blinds ${fmt(h.blinds.sb)}/${fmt(h.blinds.bb)} · ${when(h.endedAt)}</div>${top.map((t) => `<div class="hh-win">${t}</div>`).join('')}
      ${R.byFold ? '<div class="small">Everyone else folded.</div>' : ''}${back.map((t) => `<div class="small">${t}</div>`).join('')}</div>`;

    // who had what
    const winCards = new Set(R.byFold ? [] : Object.keys(R.won).flatMap((s) => R.hands[s]?.cards || []));
    const foldedOn = {};
    for (const l of h.log) if (l.type === 'fold') foldedOn[l.seat] = l.street;
    const order = h.dealOrder.slice().sort((a, b) => (foldedOn[a] ? 1 : 0) - (foldedOn[b] ? 1 : 0) || (R.won[b] || 0) - (R.won[a] || 0));
    out += `<div class="hh-who">${order.map((s) => {
      const f = foldedOn[s], hole = you(s) ? h.holes[s] : R.shown?.[s]; // never anyone else's unshown cards
      let note = f ? `Folded ${f === 'preflop' ? 'before the flop' : `on the ${f}`}` : R.hands[s] ? esc(R.hands[s].name) : 'Did not have to show';
      if (f && hole && h.board.length === 5) note += ` · would have had ${esc(aHand(best([...hole, ...h.board]).name))}`;
      return `<div class="hh-p ${f ? 'out' : ''} ${R.won[s] ? 'champ' : ''}"><span class="hh-cards">${hole ? hole.map((c) => cardHTML(c, !f && R.won[s] && winCards.has(c) ? 'win' : '')).join('') : cardHTML(null) + cardHTML(null)}</span>
        <span class="hh-n"><b>${name(s)}</b><small>${note}</small></span>${signed((R.won[s] || 0) - (put[s] || 0))}</div>`;
    }).join('')}</div>`;

    // how it was played
    let pot = 0; const bets = {};
    const act = (l) => {
      const add = l.to != null ? l.to - (bets[l.seat] || 0) : l.amount || 0;
      bets[l.seat] = (bets[l.seat] || 0) + add; pot += add;
      if (l.type === 'sb' || l.type === 'bb') return `${you(l.seat) ? 'post' : 'posts'} the ${l.type === 'sb' ? 'small' : 'big'} blind, ${fmt(l.amount)}`;
      const w = actionWords(l).replace(/^All in (.*)$/, 'Goes all in for $1').toLowerCase();
      return you(l.seat) ? w.replace(/^goes/, 'go').replace(/^(\w+?)s\b/, '$1') : w;
    };
    const part = (title, board, rows) => `<div class="hh-st"><div class="hh-sh"><b>${title}</b>${board}${pot ? `<span>Pot ${fmt(pot)}</span>` : ''}</div>`;
    out += part(STREET.preflop, '', []);
    let folds = [], seen = 0;
    const flush = () => { if (folds.length) out += `<div class="hh-a fold">${list(folds)} ${folds.length > 1 || folds[0] === 'You' ? 'fold' : 'folds'}</div>`; folds = []; };
    h.log.forEach((l, k) => {
      if (l.type === 'result') return;
      if (l.type === 'fold') return folds.push(name(l.seat));
      flush();
      if (l.type === 'deal') {
        for (const b in bets) bets[b] = 0;
        out += '</div>' + part(STREET[l.street], `<span class="hh-b">${l.board.map((c, n) => cardHTML(c, n < seen ? 'was' : '')).join('')}</span>`);
        seen = l.board.length;
        const next = h.log[k + 1];
        if (!next || next.type === 'deal' || next.type === 'result') out += '<div class="hh-a fold">No more betting: everyone left is all in</div>';
        return;
      }
      out += `<div class="hh-a ${l.allIn ? 'allin' : l.type === 'bet' || l.type === 'raise' ? 'raise' : ''}"><b>${name(l.seat)}</b> ${act(l)}</div>`;
    });
    flush();
    return out + '</div>';
  }

  if (want) { const i = rows.findIndex((r) => r.no === want); if (i >= 0) return showHand(i); }
  showList();
}
