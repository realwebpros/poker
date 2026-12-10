// Pure: no Worker imports, so tests can load it in plain Node.
// A bar's report from its nights: who came, who came back, how long they stayed, and the bar's own sales numbers.
// Test runs are left out unless asked for. Nights that have not started yet are left out.
export function venueReport(nights, sales = { nights: {} }, { test = false } = {}) {
  const list = nights.filter((n) => n.startedAt && (test || !n.test)).sort((a, b) => a.startedAt - b.startedAt);
  const seen = new Map(); // player key -> nights played
  const out = list.map((n) => {
    const keys = [...new Set(n.players.map((p) => p.k))];
    const back = keys.filter((k) => seen.has(k)).length;
    keys.forEach((k) => seen.set(k, (seen.get(k) || 0) + 1));
    const avg = n.players.length ? Math.round(n.players.reduce((a, p) => a + p.minutes, 0) / n.players.length) : 0;
    const s = sales.nights?.[n.code];
    return { code: n.code, name: n.name, sponsor: n.sponsor, status: n.status, test: n.test, startedAt: n.startedAt, endedAt: n.endedAt,
      players: keys.length, newPlayers: keys.length - back, returning: back, avgMinutes: avg, playerHours: Math.round(n.players.reduce((a, p) => a + p.minutes, 0) / 6) / 10,
      optIns: n.optIns || 0, messageViews: n.messageViews || 0, minutes: n.minutes || 0, top: n.top || [], vouchers: n.vouchers || null,
      sales: s ?? null, lift: s != null && sales.baseline != null ? s - sales.baseline : null };
  });
  const withSales = out.filter((n) => n.lift != null);
  return {
    baseline: sales.baseline ?? null,
    nights: out.reverse(), // newest first
    totals: {
      nights: out.length, uniquePlayers: seen.size, regulars: [...seen.values()].filter((c) => c >= 3).length,
      avgPlayers: out.length ? Math.round(out.reduce((a, n) => a + n.players, 0) / out.length * 10) / 10 : 0,
      playerHours: Math.round(out.reduce((a, n) => a + n.playerHours, 0) * 10) / 10,
      vouchersIssued: out.reduce((a, n) => a + (n.vouchers?.issued || 0), 0), vouchersUsed: out.reduce((a, n) => a + (n.vouchers?.used || 0), 0),
      salesNights: withSales.length, avgLift: withSales.length ? Math.round(withSales.reduce((a, n) => a + n.lift, 0) / withSales.length) : null,
    },
  };
}
