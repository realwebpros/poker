// "Sign in with Google": check the ID token Google's button hands the browser. It is a JWT signed by Google (RS256);
// we check the signature against Google's published keys, then who it is for (our client id), who issued it, that it
// has not expired and that Google has verified the email. A good token proves the email, the same as a typed code.
let KEYS = null, KEYS_AT = 0;
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const dec = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));

async function keys() {
  if (KEYS && Date.now() - KEYS_AT < 3600000) return KEYS;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!r.ok) throw new Error('google keys ' + r.status);
  KEYS = (await r.json()).keys; KEYS_AT = Date.now();
  return KEYS;
}

export async function googleEmail(credential, clientId) {
  const parts = String(credential || '').split('.');
  if (parts.length !== 3 || !clientId) return null;
  let head, claims;
  try { head = dec(parts[0]); claims = dec(parts[1]); } catch { return null; }
  if (head.alg !== 'RS256') return null;
  let jwk = (await keys()).find((k) => k.kid === head.kid);
  if (!jwk) { KEYS = null; jwk = (await keys()).find((k) => k.kid === head.kid); } // Google rotated its keys
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) return null;
  const now = Date.now() / 1000;
  if (claims.aud !== clientId) return null;
  if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') return null;
  if (!(claims.exp > now) || (claims.iat && claims.iat > now + 300)) return null;
  if (claims.email_verified !== true || !claims.email) return null;
  return { email: String(claims.email).toLowerCase(), name: claims.given_name || claims.name || '' };
}
