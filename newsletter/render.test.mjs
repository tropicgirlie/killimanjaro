import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderEntry } from './render.mjs';

test('the diary template can show a starting point without inventing a weekly log', () => {
  const html = renderEntry({
    subject: 'Page 1', preheader: 'A beginning', headline: 'Starting here',
    issueNumber: 1, dateRange: 'January 2027', place: 'Dublin',
    greeting: 'Dear you,', intro: ['A real opening.'], signoff: 'Até a próxima,',
    weight: { kg: 98 },
    movementPlans: [{ activity: 'A longer walk', note: 'A plan, not a completed hike.' }],
    road: { description: 'Build time on my feet.', nextMilestone: 'Walk a little longer.' },
    sections: [{ title: 'Looking ahead', paragraphs: ['A future plan.'] }],
    win: 'An existing routine.', hard: 'A real constraint.',
    unsubscribeUrl: '{{{RESEND_UNSUBSCRIBE_URL}}}',
  });
  for (const text of ['background:#E08A2A', '98', 'A plan, not a completed hike.', 'Build time on my feet.', 'Looking ahead']) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
  for (const text of ['NaN', 'undefined', 'this week', 'Mood', 'Rest week', '{{#']) {
    assert.ok(!html.includes(text), `unexpected ${text}`);
  }
  assert.doesNotMatch(html, />0%</);
});

test('existing weekly entries retain their reported log blocks', () => {
  const example = JSON.parse(readFileSync(new URL('./entries/example.json', import.meta.url)));
  const html = renderEntry({ ...example, unsubscribeUrl: '{{{RESEND_UNSUBSCRIBE_URL}}}' });
  assert.match(html, /84\.2/);
  assert.match(html, /36%/);
  assert.match(html, /Walk with the buggy/);
  assert.match(html, /Mood/);
});
