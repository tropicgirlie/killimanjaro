// Renders the designed diary template from an entry JSON.
// Usage: node newsletter/render.mjs newsletter/entries/your-entry.json > out.html
// Supports a tiny Mustache subset: {{key.path}}, {{.}}, {{#section}}…{{/section}}, {{^inverse}}…{{/inverse}}
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const template = readFileSync(join(here, 'diary-template.mustache'), 'utf8');
const baseLabels = JSON.parse(readFileSync(join(here, 'labels.json'), 'utf8'));

const fmtChange = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(1) + ' kg';

const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lookup = (stack, path) => {
  if (path === '.') return stack[0];
  for (const ctx of stack) {
    if (ctx && typeof ctx === 'object') {
      const val = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx);
      if (val !== undefined) return val;
    }
  }
  return undefined;
};
const empty = v => v == null || v === false || v === '' || (Array.isArray(v) && v.length === 0);

function render(tpl, stack) {
  tpl = tpl.replace(/\{\{([#^])([\w.]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, kind, key, inner) => {
    const val = lookup(stack, key);
    if (kind === '^') return empty(val) ? render(inner, stack) : '';
    if (empty(val)) return '';
    if (Array.isArray(val)) return val.map(item => render(inner, [item, ...stack])).join('');
    return render(inner, typeof val === 'object' ? [val, ...stack] : stack);
  });
  return tpl.replace(/\{\{([\w.]+|\.)\}\}/g, (_, key) => { const v = lookup(stack, key); return v == null ? '' : esc(v); });
}

export function renderEntry(entry) {
  if (!entry || typeof entry !== 'object' || !entry.subject || !entry.preheader || !entry.headline || !Array.isArray(entry.intro) || !entry.intro.length) {
    throw new Error('A diary entry needs a subject, preheader, headline and opening paragraphs.');
  }
  const labels = { ...baseLabels, ...entry.labels };
  const data = { ...entry, labels };
  if (entry.mood) {
    const score = Number(entry.mood.score);
    if (!Number.isInteger(score) || score < 0 || score > 5) throw new Error('Mood score must be 0 to 5.');
    data.mood = { ...entry.mood, dots: '●'.repeat(score) + '○'.repeat(5 - score) };
  }
  if (entry.weight && entry.showWeight !== false) {
    const { kg, lastWeekKg, startKg } = entry.weight;
    if (typeof kg !== 'number' || !Number.isFinite(kg)) throw new Error('Weight needs a numeric kg value.');
    data.weight = {
      value: Number.isInteger(kg) ? String(kg) : kg.toFixed(1),
      week: typeof lastWeekKg === 'number' ? fmtChange(kg - lastWeekKg) : null,
      total: typeof startKg === 'number' && startKg !== kg ? fmtChange(kg - startKg) : null,
      width: entry.mood ? '50%' : '100%',
    };
  } else data.weight = null;
  if (entry.road) {
    const { done, goal } = entry.road;
    const progress = typeof done === 'number' && typeof goal === 'number' && goal > 0
      ? { done, goal, percent: Math.max(0, Math.min(100, Math.round(done / goal * 100))) }
      : null;
    data.road = { ...entry.road, progress };
  }
  data.stats = [
    entry.energy && { label: labels.energy, value: entry.energy },
    entry.sleepHours && { label: labels.sleep, value: `${entry.sleepHours} h` },
    entry.steps && { label: labels.steps, value: entry.steps.toLocaleString('en-IE') },
    entry.water && { label: labels.water, value: entry.water },
    entry.dose && { label: labels.dose, value: entry.dose },
  ].filter(Boolean);
  data.hasLog = Boolean(data.weight || data.mood || data.stats.length);
  data.hasStats = data.stats.length > 0;
  data.hasMovement = Boolean(entry.exercises?.length || entry.movementPlans?.length || entry.restWeek);
  data.hasWinHard = Boolean(entry.win || entry.hard);
  data.winWidth = entry.hard ? '50%' : '100%';
  data.hardWidth = entry.win ? '50%' : '100%';
  const html = render(template, [data]);
  const unresolved = html.replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}', '').match(/\{\{[^}]+\}\}/);
  if (unresolved) throw new Error(`An unresolved template field remains in the rendered letter: ${unresolved[0]}`);
  return html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const entry = JSON.parse(readFileSync(resolve(process.argv[2]), 'utf8'));
    process.stdout.write(renderEntry(entry));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
