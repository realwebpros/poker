// Email through Amazon SES (us-east-1), signed by hand with SigV4 so there is no SDK to ship.
// Secrets SES_KEY / SES_SECRET; sender MAIL_FROM (a var). Without the secrets nothing is sent.
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hmac = async (key, s) => crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(s));

export const mailReady = (env) => !!(env.SES_KEY && env.SES_SECRET);

export async function sendMail(env, { to, subject, text, html, replyTo }) {
  if (!mailReady(env)) throw new Error('Email is not set up yet');
  const host = 'email.us-east-1.amazonaws.com';
  const p = new URLSearchParams({
    Action: 'SendEmail', Version: '2010-12-01', Source: env.MAIL_FROM || 'Square Deal <noreply@webpros.net>',
    'Destination.ToAddresses.member.1': to, 'Message.Subject.Data': subject, 'Message.Subject.Charset': 'UTF-8',
    'Message.Body.Text.Data': text, 'Message.Body.Text.Charset': 'UTF-8',
  });
  if (html) { p.set('Message.Body.Html.Data', html); p.set('Message.Body.Html.Charset', 'UTF-8'); }
  if (replyTo) p.set('ReplyToAddresses.member.1', replyTo);
  const body = p.toString();
  const amz = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = amz.slice(0, 8);
  const signed = 'content-type;host;x-amz-date';
  const canon = `POST\n/\n\ncontent-type:application/x-www-form-urlencoded\nhost:${host}\nx-amz-date:${amz}\n\n${signed}\n${await sha(body)}`;
  const scope = `${day}/us-east-1/ses/aws4_request`;
  const toSign = `AWS4-HMAC-SHA256\n${amz}\n${scope}\n${await sha(canon)}`;
  let k = await hmac('AWS4' + env.SES_SECRET, day);
  for (const x of ['us-east-1', 'ses', 'aws4_request']) k = await hmac(k, x);
  const sig = hex(await hmac(k, toSign));
  const r = await fetch(`https://${host}/`, {
    method: 'POST', body,
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-amz-date': amz,
      authorization: `AWS4-HMAC-SHA256 Credential=${env.SES_KEY}/${scope}, SignedHeaders=${signed}, Signature=${sig}` },
  });
  if (!r.ok) throw new Error('SES ' + r.status + ' ' + (await r.text()).slice(0, 200));
  console.log('[ses] sent', subject.replace(/\d{6}/g, '######'), 'to', to.replace(/^(.).*@/, '$1…@'));
}
