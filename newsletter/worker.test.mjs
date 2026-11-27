import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../_worker.js';

const base = 'https://mounjarotokillimanjaro.com';
const env = {
  RESEND_API_KEY: 'test-key', RESEND_SEGMENT_ID: 'segment-1',
  NEWSLETTER_FROM: 'Luana <letters@mounjarotokillimanjaro.com>',
  NEWSLETTER_OWNER_EMAIL: 'owner@example.com',
  NEWSLETTER_CONFIRM_SECRET: 'long-test-secret-that-is-at-least-32-characters',
  TURNSTILE_SITE_KEY: 'test-site-key', TURNSTILE_SECRET_KEY: 'test-secret-key',
};

test('subscription requires configuration and confirmation before adding a contact', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  const contacts = new Map();
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/turnstile/v0/siteverify') return Response.json({ success: true, hostname: 'mounjarotokillimanjaro.com' });
    if (path === '/emails' && options.method === 'POST') {
      sent.push(JSON.parse(options.body));
      return Response.json({ id: `email-${sent.length}` });
    }
    if (path === '/contacts' && options.method === 'POST') {
      const contact = JSON.parse(options.body);
      contacts.set(contact.email, { id: 'contact-1', ...contact });
      return Response.json({ id: 'contact-1' });
    }
    if (path === '/contacts/reader%40example.com') {
      return contacts.has('reader@example.com') ? Response.json(contacts.get('reader@example.com')) : Response.json({ name: 'not_found' }, { status: 404 });
    }
    if (path === '/contacts/contact-1/segments') return Response.json({ data: [{ id: 'segment-1' }] });
    throw new Error(`Unexpected API request: ${path}`);
  };
  try {
    const form = new FormData();
    form.set('email', 'reader@example.com');
    form.set('cf-turnstile-response', 'test-token');
    const request = () => new Request(`${base}/api/newsletter/subscribe`, { method: 'POST', body: form, headers: { origin: base } });
    const closed = await worker.fetch(request(), { ASSETS: { fetch: () => { throw new Error('Unexpected asset'); } } });
    assert.equal(closed.status, 503);
    assert.equal(sent.length, 0);

    const unverified = new FormData();
    unverified.set('email', 'reader@example.com');
    const blocked = await worker.fetch(new Request(`${base}/api/newsletter/subscribe`, { method: 'POST', body: unverified, headers: { origin: base } }), env);
    assert.equal(blocked.status, 400);
    assert.equal(sent.length, 0);

    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /confirmation link is on its way/i);
    assert.equal(contacts.size, 0);
    assert.equal(sent.length, 1);
    assert.match(sent[0].html, /Before we set off\./);
    assert.match(sent[0].html, /Confirm my email/);
    assert.match(sent[0].html, /This is a signup check, not a journal entry/);
    assert.match(sent[0].text, /Confirm your email:/);
    const link = sent[0].text.match(/https:\/\/[^\s]+/)[0];

    const invalid = new URL(link);
    invalid.searchParams.set('signature', 'invalid');
    assert.equal((await worker.fetch(new Request(invalid), env)).status, 400);
    assert.equal(contacts.size, 0);

    const confirmed = await worker.fetch(new Request(link), env);
    assert.equal(confirmed.status, 200);
    assert.match(await confirmed.text(), /You are on the list/);
    assert.equal(contacts.size, 1);
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[1].to, ['owner@example.com']);
    assert.match(sent[1].html, /Someone joined the walk\./);
    assert.match(sent[1].html, /reader@example\.com/);
    assert.match(sent[1].html, /Open the reader list/);

    await worker.fetch(new Request(link), env);
    assert.equal(sent.length, 2, 'repeat confirmation should not notify owner twice');
  } finally { globalThis.fetch = originalFetch; }
});
