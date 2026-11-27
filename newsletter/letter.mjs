import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEntry } from './render.mjs';

function loadEntry(path, mode) {
  if (!path || basename(path) === 'example.json') throw new Error('Choose a real letter file, never the fabricated example.');
  const entry = JSON.parse(readFileSync(resolve(path), 'utf8'));
  for (const field of ['subject', 'preheader', 'dateRange', 'place', 'headline', 'greeting', 'signoff']) {
    if (typeof entry[field] !== 'string' || !entry[field].trim() || /\[[^\]]+\]/.test(entry[field])) throw new Error(`Fill in ${field} with your own text.`);
  }
  if (!Array.isArray(entry.intro) || !entry.intro.length || entry.intro.some(p => typeof p !== 'string' || !p.trim() || /\[[^\]]+\]/.test(p))) throw new Error('Write at least one real opening paragraph.');
  for (const name of ['hero', 'photo']) {
    const image = entry[name];
    if (!image) continue;
    if (!image.alt || !image.src) throw new Error(`${name} needs an image source and alt text.`);
    if (mode === 'draft' && !/^https:\/\//.test(image.src)) throw new Error(`Host the ${name} image at an HTTPS URL before creating a Resend draft.`);
  }
  const hasPlaceholder = value => typeof value === 'string' ? /\[[^\]]+\]/.test(value) : Array.isArray(value) ? value.some(hasPlaceholder) : value && typeof value === 'object' ? Object.values(value).some(hasPlaceholder) : false;
  if (hasPlaceholder(entry)) throw new Error('Replace every bracketed placeholder before previewing or drafting.');
  return entry;
}

function withLocalPreviewImages(entry, entryPath) {
  const preview = structuredClone(entry);
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
  for (const name of ['hero', 'photo']) {
    const image = preview[name];
    if (!image || /^https:\/\//.test(image.src)) continue;
    const path = resolve(dirname(resolve(entryPath)), image.src);
    const type = mime[extname(path).toLowerCase()];
    if (!type) throw new Error(`${name} must be a PNG, JPEG or WebP image.`);
    image.src = `data:${type};base64,${readFileSync(path).toString('base64')}`;
  }
  return preview;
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
    const entry = loadEntry(arg, mode);
    const html = renderEntry(mode === 'preview' ? withLocalPreviewImages(entry, arg) : entry);
    if (mode === 'preview') {
      const output = fileURLToPath(new URL('./template.html', import.meta.url));
      for (const name of ['template.html', 'filled-newsletter.html', 'template-source.html', 'template-v1-quiet.html', 'example.html']) {
        writeFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), html);
      }
      writeFileSync(resolve('newsletter-preview.html'), html);
      console.log(`Rendered newsletter preview written to ${output}`);
    } else {
      if (!process.env.RESEND_SEGMENT_ID || !process.env.NEWSLETTER_FROM) throw new Error('Set RESEND_SEGMENT_ID and NEWSLETTER_FROM.');
      const draft = await api('/broadcasts', { segment_id: process.env.RESEND_SEGMENT_ID, from: process.env.NEWSLETTER_FROM, subject: entry.subject, html });
      console.log(`API draft broadcast created: ${draft.id}. View it in Resend; edit the JSON and create a new draft if needed. Send only when ready.`);
    }
  } else if (mode === 'send') {
    if (!/^[0-9a-f-]{36}$/i.test(arg || '')) throw new Error('Pass the draft broadcast ID returned by the draft command.');
    const result = await api(`/broadcasts/${arg}/send`, {});
    console.log(`Broadcast ${arg} sent.`, result.id || '');
  } else {
    throw new Error('Usage: node newsletter/letter.mjs preview|draft entry.json OR node newsletter/letter.mjs send BROADCAST_ID');
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
