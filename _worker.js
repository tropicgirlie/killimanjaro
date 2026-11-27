// Cloudflare Pages advanced mode. All secrets are Pages environment bindings.
const CONTACTS = 'https://api.resend.com/contacts';
const EMAILS = 'https://api.resend.com/emails';
const FORM = `<span class="eyebrow fade in" style="justify-content:center;">Letters from the long way round</span>
  <h2 class="fade in">Walk with me.</h2>
  <p class="fade in">Occasional letters about the walks, the questions, the birds and the ordinary days. Confirm your email to join. You can leave whenever you like.</p>
  <form class="newsletter-form fade in" method="post" action="/api/newsletter/subscribe">
    <label for="newsletter-email">Your email address</label>
    <div class="newsletter-fields"><input id="newsletter-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" maxlength="320" required><button type="submit">Send me the letters <span aria-hidden="true">↗</span></button></div>
    <div class="cf-turnstile" data-sitekey="__TURNSTILE_SITE_KEY__" data-theme="light"></div>
    <div class="newsletter-trap" aria-hidden="true"><label for="newsletter-website">Website</label><input id="newsletter-website" name="website" tabindex="-1" autocomplete="off"></div>
  </form>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <p class="mini fade in">One click in your inbox confirms the signup. No diary has been sent yet.</p>`;

const ready = env => Boolean(env.RESEND_API_KEY && env.RESEND_SEGMENT_ID && env.NEWSLETTER_FROM && env.NEWSLETTER_OWNER_EMAIL && env.NEWSLETTER_CONFIRM_SECRET && env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY);
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const html = (title, detail, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Mounjaro to Kilimanjaro</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:2rem;box-sizing:border-box;background:#f6f3e9;color:#27352b;font:1.1rem/1.65 Georgia,serif}main{max-width:34rem}h1{font-size:clamp(2rem,6vw,3.4rem);line-height:1.1}a{color:#47683d}a:focus-visible{outline:3px solid #a4762a;outline-offset:5px}</style><main><p>✦ Mounjaro to Kilimanjaro</p><h1>${esc(title)}</h1><p>${esc(detail)}</p><a href="/#join">Back to the story ↗</a></main></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });

async function resend(env, url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  if (!response.ok && response.status !== 404) console.error('Resend request failed', method, new URL(url).pathname, response.status, data?.name || '');
  return { ok: response.ok, status: response.status, data };
}

const key = secret => crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const unb64url = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), char => char.charCodeAt(0));
const message = (email, expires) => `${email}\n${expires}`;
async function sign(secret, email, expires) { return b64url(await crypto.subtle.sign('HMAC', await key(secret), new TextEncoder().encode(message(email, expires)))); }
async function valid(secret, email, expires, signature) {
  if (!/^\d{10,13}$/.test(expires) || Number(expires) < Date.now() || Number(expires) > Date.now() + 25 * 60 * 60 * 1000 || !/^[\w-]{43}$/.test(signature)) return false;
  try { return crypto.subtle.verify('HMAC', await key(secret), unb64url(signature), new TextEncoder().encode(message(email, expires))); } catch { return false; }
}

async function subscribe(request, env) {
  if (!ready(env)) return html('Letters are coming soon', 'Sign-up is not open yet. Please check back later.', 503);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return html('Please use the form on this site', 'Your request could not be accepted.', 403);
  if (Number(request.headers.get('content-length') || 0) > 4096) return html('That did not work', 'Please use a shorter email address.', 413);
  let form;
  try { form = await request.formData(); } catch { return html('That did not work', 'Please try the form again.', 400); }
  if (form.get('website')) return html('Check your inbox', 'If that address can receive mail, a confirmation link is on its way.');
  const token = String(form.get('cf-turnstile-response') || '');
  if (!token || token.length > 2048) return html('Please verify the form', 'Complete the verification and try again.', 400);
  let verification;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: request.headers.get('cf-connecting-ip') || undefined }),
    });
    verification = await response.json();
  } catch { return html('Verification is unavailable', 'Please try again later.', 503); }
  if (!verification.success || verification.hostname !== new URL(request.url).hostname) return html('Please verify the form', 'Complete the verification and try again.', 400);
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return html('Check the email address', 'Please enter a valid email address and try again.', 400);
  const expires = String(Date.now() + 24 * 60 * 60 * 1000);
  const confirm = new URL('/api/newsletter/confirm', request.url);
  confirm.searchParams.set('email', email);
  confirm.searchParams.set('expires', expires);
  confirm.searchParams.set('signature', await sign(env.NEWSLETTER_CONFIRM_SECRET, email, expires));
  const result = await resend(env, EMAILS, 'POST', {
    from: env.NEWSLETTER_FROM, to: [email], subject: 'Confirm your place on the walk',
    html: `<p>Hello,</p><p>Please confirm that you want occasional letters from Mounjaro to Kilimanjaro.</p><p><a href="${esc(confirm.href)}">Confirm my email</a></p><p>This link expires in 24 hours. If you did not ask for this, you can ignore this email.</p><p>Luana</p>`,
    text: `Please confirm that you want occasional letters from Mounjaro to Kilimanjaro:\n\n${confirm.href}\n\nThis link expires in 24 hours. If you did not ask for this, ignore this email.`,
  });
  return result.ok
    ? html('Check your inbox', 'A confirmation link is on its way. You will be on the list after you click it.')
    : html('The letter could not leave yet', 'Please try again later. Your address was not added to the list.', 503);
}

async function confirm(request, env) {
  if (!ready(env)) return html('Letters are unavailable', 'Please try again later.', 503);
  const query = new URL(request.url).searchParams;
  const email = (query.get('email') || '').toLowerCase();
  const expires = query.get('expires') || '';
  if (!email || !await valid(env.NEWSLETTER_CONFIRM_SECRET, email, expires, query.get('signature') || '')) return html('This link has expired', 'Please request a new confirmation link from the form.', 400);
  let contact = await resend(env, `${CONTACTS}/${encodeURIComponent(email)}`);
  let newlyAdded = false;
  if (contact.status === 404) {
    contact = await resend(env, CONTACTS, 'POST', { email, unsubscribed: false, segments: [{ id: env.RESEND_SEGMENT_ID }] });
    if (!contact.ok) return html('We could not confirm your email', 'Please try again later.', 503);
    newlyAdded = true;
  } else if (!contact.ok) {
    return html('We could not confirm your email', 'Please try again later.', 503);
  } else {
    if (contact.data.unsubscribed) return html('This address opted out', 'This address is currently unsubscribed. Please contact Luana if you want to rejoin.');
    const id = contact.data.id;
    const segments = await resend(env, `${CONTACTS}/${encodeURIComponent(id)}/segments`);
    if (!segments.ok) return html('We could not confirm your email', 'Please try again later.', 503);
    if (!segments.data.data?.some(segment => segment.id === env.RESEND_SEGMENT_ID)) {
      const added = await resend(env, `${CONTACTS}/${encodeURIComponent(id)}/segments/${encodeURIComponent(env.RESEND_SEGMENT_ID)}`, 'POST');
      if (!added.ok) return html('We could not confirm your email', 'Please try again later.', 503);
      newlyAdded = true;
    }
  }
  if (newlyAdded) {
    const notice = await resend(env, EMAILS, 'POST', {
      from: env.NEWSLETTER_FROM, to: [env.NEWSLETTER_OWNER_EMAIL], subject: 'New confirmed newsletter reader',
      text: `A reader confirmed their signup for Mounjaro to Kilimanjaro.\n\nEmail: ${email}\n\nThey are in your Resend newsletter segment.`,
    });
    if (!notice.ok) console.error('Owner signup notice failed after contact was saved');
  }
  return html('You are on the list', 'Your email is confirmed. The first letter will arrive when Luana has something to share.');
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/newsletter/subscribe' && request.method === 'POST') return subscribe(request, env);
    if (path === '/api/newsletter/confirm' && request.method === 'GET') return confirm(request, env);
    if (path.startsWith('/api/newsletter/')) return html('Page not found', 'Please return to the story.', 404);
    const response = await env.ASSETS.fetch(request);
    if ((path === '/' || path === '/index.html') && response.ok && response.headers.get('content-type')?.includes('text/html') && ready(env)) {
      return new HTMLRewriter().on('#newsletter-panel', { element(element) { element.setInnerContent(FORM.replace('__TURNSTILE_SITE_KEY__', esc(env.TURNSTILE_SITE_KEY)), { html: true }); } }).transform(response);
    }
    return response;
  },
};
