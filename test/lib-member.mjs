// Make a member on a LOCAL server (DEV=1 returns the code): email code, then the one-time profile.
export async function makeMember(base, { email, pid, token, name = 'Player', profile = {} }) {
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const s = await post('/api/auth/start', { email });
  const v = await post('/api/auth/verify', { email, code: s.j.dev, pid, token, name });
  const p = await post('/api/me/profile', { pid: v.j.pid, token: v.j.token, name, profile: { ...PROFILE, ...profile } });
  return { ...v.j, profileStatus: p.status, profileError: p.j.error };
}
export const PROFILE = { first: 'Pat', last: 'Tester', birthday: '1985-06-15', street: '1 Main St', city: 'Salt Lake City', state: 'UT', zip: '84101' };
export const setProfile = async (base, pid, token, profile) => (await fetch(base + '/api/me/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid, token, profile: { ...PROFILE, ...profile } }) })).json();

// Puppeteer: sign in through the gate and fill the profile sheet.
export async function uiSignIn(page, email, sleep) {
  await page.waitForSelector('#sem');
  await page.type('#sem', email); await page.click('#sf1 button'); await sleep(800);
  await page.click('#sf2 button'); await sleep(1200);
  if (await page.$('#pf')) {
    await page.evaluate((P) => {
      const f = document.querySelector('#pf');
      for (const [k, v] of Object.entries({ name: 'Scott', ...P })) if (f[k]) f[k].value = v;
    }, PROFILE);
    await page.click('#pf button.primary'); await sleep(1200);
  }
}
