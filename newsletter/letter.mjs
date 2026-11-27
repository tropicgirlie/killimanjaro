import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadEntry(path) {
  if (!path || basename(path) === 'example.json') throw new Error('Choose a real letter file, never the fabricated example.');
  const entry = JSON.parse(readFileSync(resolve(path), 'utf8'));
  for (const field of ['subject', 'preview', 'date', 'title', 'greeting', 'signoff']) {
    if (typeof entry[field] !== 'string' || !entry[field].trim() || /\[[^\]]+\]/.test(entry[field])) throw new Error(`Fill in ${field} with your own text.`);
  }
  if (!Array.isArray(entry.paragraphs) || !entry.paragraphs.length || entry.paragraphs.some(p => typeof p !== 'string' || !p.trim() || /\[[^\]]+\]/.test(p))) throw new Error('Write at least one real paragraph.');
  if (entry.image && (!/^https:\/\//.test(entry.image.src || '') || !entry.image.alt)) throw new Error('Use a hosted HTTPS image with alt text.');
  return entry;
}

function render(entry) {
  const paragraphs = entry.paragraphs.map(p => `<p style="margin:0 0 18px;">${esc(p)}</p>`).join('\n');
  const image = entry.image ? `<tr><td style="padding:0 0 24px;"><img src="${esc(entry.image.src)}" alt="${esc(entry.image.alt)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border-radius:8px;"></td></tr>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(entry.subject)}</title></head><body style="margin:0;background:#f2f1e7;color:#26362c;font-family:Georgia,serif;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(entry.preview)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f1e7;"><tr><td align="center" style="padding:30px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;"><tr><td style="padding:0 0 24px;border-bottom:1px solid #c4cbbb;font:600 12px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#47683d;">Mounjaro to Kilimanjaro <span style="float:right;letter-spacing:0;text-transform:none;color:#637064;">${esc(entry.date)}</span></td></tr><tr><td style="padding:30px 0 22px;"><h1 style="margin:0;font:normal 42px/1.08 Georgia,serif;letter-spacing:-1px;">${esc(entry.title)}</h1></td></tr>${image}<tr><td style="padding:26px;background:#fffcf4;border:1px solid #d7ddcf;border-radius:8px;font:18px/1.65 Georgia,serif;"><p style="margin:0 0 18px;font-style:italic;">${esc(entry.greeting)}</p>${paragraphs}<p style="margin:24px 0 0;font-style:italic;">${esc(entry.signoff)}<br>Luana</p></td></tr><tr><td style="padding:24px 8px;color:#637064;font:13px/1.6 Arial,sans-serif;text-align:center;">You signed up for letters about the long way to Monte Roraima. <a href="https://mounjarotokillimanjaro.com/" style="color:#47683d;">Visit the site</a>.<br><a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#47683d;">Unsubscribe</a> whenever you like.</td></tr></table></td></tr></table></body></html>`;
}

async function api(path, body) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('Set RESEND_API_KEY in your local environment. Do not commit it.');
  const response = await fetch(`https://api.resend.com${path}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.message || data.name || 'Resend rejected the request'}`);
  return data;
}

const [mode, arg] = process.argv.slice(2);
try {
  if (mode === 'preview' || mode === 'draft') {
    const entry = loadEntry(arg);
    const html = render(entry);
    if (mode === 'preview') {
      const output = resolve('newsletter-preview.html');
      writeFileSync(output, html);
      console.log(`Preview written to ${output}`);
    } else {
      if (!process.env.RESEND_SEGMENT_ID || !process.env.NEWSLETTER_FROM) throw new Error('Set RESEND_SEGMENT_ID and NEWSLETTER_FROM.');
      const draft = await api('/broadcasts', { segment_id: process.env.RESEND_SEGMENT_ID, from: process.env.NEWSLETTER_FROM, subject: entry.subject, html });
      console.log(`Draft broadcast created: ${draft.id}. Review it in Resend before sending.`);
    }
  } else if (mode === 'send') {
    if (!/^[0-9a-f-]{36}$/i.test(arg || '')) throw new Error('Pass the draft broadcast ID returned by the draft command.');
    const result = await api(`/broadcasts/${arg}/send`, {});
    console.log(`Broadcast ${arg} sent.`, result.id || '');
  } else {
    throw new Error('Usage: node newsletter/letter.mjs preview|draft entry.json OR node newsletter/letter.mjs send BROADCAST_ID');
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
