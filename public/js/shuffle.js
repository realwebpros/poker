// The Square Deal shuffle. This exact file runs on the server to shuffle and in your browser to check.
//
// For each hand:
//   1. Before anything is known, the server picks a secret (serverSeed) and publishes only its
//      SHA-256 fingerprint (the commit), plus the number of a FUTURE drand round.
//   2. Every seated player's device sends its own random clientSeed.
//   3. When that drand round is published (a public random number nobody can predict, drand.love),
//      all of it is mixed together with HMAC-SHA256 into a deck key.
//   4. The deck key drives a Fisher-Yates shuffle, with rejection sampling so every order is equally likely.
//   5. After the hand (or the game) the server reveals serverSeed. Anyone can recompute the deck.
//
// Uses only the standard Web Crypto API, the same in browsers, Cloudflare Workers and Node.

export const DRAND = {
  chain: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971', // "quicknet"
  genesis: 1692803367,
  period: 3,
  relays: ['https://api.drand.sh', 'https://drand.cloudflare.com', 'https://api2.drand.sh', 'https://api3.drand.sh'],
};

export const roundAt = (ms) => Math.floor((ms / 1000 - DRAND.genesis) / DRAND.period) + 1;
export const roundTime = (round) => (DRAND.genesis + (round - 1) * DRAND.period) * 1000;

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function hexToBytes(hex) {
  if (!/^([0-9a-f]{2})*$/.test(hex)) throw new Error('not hex');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
export function randomHex(bytes = 32) {
  return bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  return bytesToHex(new Uint8Array(await subtle().digest('SHA-256', bytes)));
}
async function hmac(keyBytes, msgBytes) {
  const key = await subtle().importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle().sign('HMAC', key, msgBytes));
}

// The exact text that gets mixed. Client seeds are sorted by player id so order of arrival never matters.
export function seedMessage({ tableId, handNo, drandRound, drandRandomness, clientSeeds }) {
  const seeds = Object.keys(clientSeeds || {}).sort().map((k) => `${k}:${clientSeeds[k]}`).join(',');
  return `squaredeal/v1|table=${tableId}|hand=${handNo}|drand=${drandRound}:${drandRandomness || 'none'}|players=${seeds}`;
}

export async function shuffleDeck(input) {
  const deckKey = await hmac(hexToBytes(input.serverSeed), enc.encode(seedMessage(input)));
  let counter = 0;
  const pool = [];
  async function next32() {
    if (!pool.length) {
      const msg = new Uint8Array(4);
      new DataView(msg.buffer).setUint32(0, counter++);
      const block = await hmac(deckKey, msg);
      const view = new DataView(block.buffer);
      for (let i = 0; i < 8; i++) pool.push(view.getUint32(i * 4));
    }
    return pool.shift();
  }
  // A uniform whole number in [0, n). Numbers past the last full multiple of n are thrown away
  // (rejection sampling), which removes the "modulo bias" that a plain x % n would have.
  async function below(n) {
    const limit = Math.floor(2 ** 32 / n) * n;
    for (;;) {
      const x = await next32();
      if (x < limit) return x % n;
    }
  }
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = await below(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Where every card comes from in the deck, like a real dealer: one card at a time to each player
// starting left of the button, twice; then burn and flop three, burn and turn, burn and river.
export function dealLayout(dealOrder, deck) {
  const n = dealOrder.length;
  const holes = {};
  dealOrder.forEach((seat, i) => { holes[seat] = [deck[i], deck[n + i]]; });
  const p = 2 * n;
  return {
    holes,
    board: [deck[p + 1], deck[p + 2], deck[p + 3], deck[p + 5], deck[p + 7]],
    burns: [deck[p], deck[p + 4], deck[p + 6]],
  };
}

// Check a finished hand's record. Returns every check with a plain-words label.
export async function verifyHand(rec) {
  const checks = [];
  const add = (ok, label, detail = '') => checks.push({ ok, label, detail });
  if (!rec.serverSeed) {
    add(false, 'The secret is not revealed yet', 'It is revealed when the hand or game ends, depending on the table setting.');
    return { ok: false, sealed: true, checks };
  }
  add((await sha256Hex(hexToBytes(rec.serverSeed))) === rec.commit,
    'The revealed secret matches the fingerprint published before the hand',
    `SHA-256(secret) = ${rec.commit}`);
  if (rec.drand) {
    add((await sha256Hex(hexToBytes(rec.drand.signature))) === rec.drand.randomness,
      `The drand number belongs to its signature (round ${rec.drand.round})`);
    add(rec.drand.round > (rec.committedRound || 0),
      'The drand round was still in the future when the fingerprint was published',
      `published during round ${rec.committedRound}, used round ${rec.drand.round}`);
  } else {
    add(false, 'No drand number was mixed in (drand could not be reached for this hand)');
  }
  const deck = await shuffleDeck({
    serverSeed: rec.serverSeed, tableId: rec.table, handNo: rec.hand,
    drandRound: rec.drand ? rec.drand.round : 0, drandRandomness: rec.drand ? rec.drand.randomness : null,
    clientSeeds: rec.clientSeeds,
  });
  add(deck.join(',') === (rec.deck || []).join(','), 'Shuffling again gives exactly the same deck');
  const lay = dealLayout(rec.dealOrder, deck);
  const holesOk = Object.entries(rec.holes || {}).every(([seat, cards]) => cards.join(',') === lay.holes[seat]?.join(','));
  add(holesOk, 'Every hole card came from its right place in the deck');
  const boardOk = (rec.board || []).every((c, i) => c === lay.board[i]);
  add(boardOk, 'Every board card came from its right place in the deck');
  return { ok: checks.every((c) => c.ok), deck, layout: lay, checks };
}
