/**
 * The public site (site/) describes how plato works to people who can't check.
 * This checks what it says against the code, so a change here can't quietly
 * make the page untrue.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { groundVerdict } from '../src/lib/assessment.js';
import { can } from '../src/lib/permissions.js';
import { MAX_EXCHANGES, MAX_OBJECTIVES, MIN_OBJECTIVES, MINS_PER_EXCHANGE } from '../src/lib/constants.js';
import { SERVICES } from '../src/lib/transparency.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = read('site/index.html');
const plain = (markup) => markup.replace(/<span class="speaker">.*?<\/span>|<[^>]+>/gs, '').replace(/\s+/g, ' ').trim();
const text = plain(html);

/** Whether plato's own code accepts `quote` as the learner's, in a two-message lesson. */
function counts(coach, learner, quote = learner) {
  const transcript = [{ by: 'coach', text: coach }, { by: 'learner', text: learner }];
  const verdict = { objectives: [{ n: 1, shown: true, quote }] };
  return groundVerdict(verdict, transcript, [1], { evidence: true }).shown.includes(1);
}

describe('what the site shows is what plato does', () => {
  it('the example that doesn’t count and the one that does are judged that way', () => {
    const cases = [...html.matchAll(/<p class="coach">(.*?)<\/p>\s*<p class="bubble">(.*?)<\/p>\s*<p class="verdict">(.*?)<\/p>/gs)]
      .map((match) => match.slice(1).map(plain));
    assert.deepEqual(cases.map(([, , verdict]) => verdict.split('.')[0]), ['Doesn’t count', 'Counts']);
    for (const [coach, learner, verdict] of cases) assert.equal(counts(coach, learner), verdict.startsWith('Counts'), learner);
  });

  it('every sentence marked in the opening message counts', () => {
    const [, proof] = html.match(/<figure class="proof">(.*?)<\/figure>/s);
    const coach = plain(proof.match(/<p class="coach">(.*?)<\/p>/s)[1]);
    const sentences = [...proof.matchAll(/<mark>(.*?)<\/mark>/gs)].map((match) => plain(match[1]));
    assert.equal(sentences.length, 3);
    for (const sentence of sentences) assert.ok(counts(coach, sentences.join(' '), sentence), sentence);
  });
});

describe('what the site says matches the code', () => {
  it('lesson length and number of objectives', () => {
    assert.equal(Math.round(MAX_EXCHANGES * MINS_PER_EXCHANGE), 20);
    assert.match(text, /designed to take about 20 minutes/);
    assert.deepEqual([MIN_OBJECTIVES, MAX_OBJECTIVES], [2, 4]);
    assert.match(text, /two to four objectives/);
  });

  it('the AI model and the license', () => {
    assert.ok(text.includes(`runs on ${SERVICES.model.name} through ${SERVICES.bedrock.name}`));
    assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/);
    assert.match(text, /AGPL-3\.0 license/);
  });

  it('who can read a learner’s conversations', () => {
    assert.match(text, /administrators and testers can open them, including every conversation with the coach\. Educators see progress, but not conversations\./);
    const reads = (permission) => ['admin', 'tester', 'educator', 'learner'].filter((role) => can(role, permission));
    assert.deepEqual(reads('impersonation.use'), ['admin', 'tester']);
    assert.ok(reads('users.read').includes('educator'));
  });

  it('links to the app and the repository lead somewhere', () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    const app = read('client/src/App.jsx');
    const routes = hrefs.filter((href) => href.startsWith('https://plato.courses/')).map((href) => new URL(href).pathname);
    assert.ok(routes.length > 0);
    for (const route of routes) assert.ok(app.includes(`path="${route}"`), route);
    const files = hrefs.flatMap((href) => href.match(/^https:\/\/github\.com\/1111philo\/plato\/blob\/main\/(.+)$/)?.[1] ?? []);
    assert.ok(files.length > 0);
    for (const file of files) assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file);
    for (const href of hrefs.filter((h) => /^#./.test(h) && h !== '#top')) assert.ok(html.includes(`id="${href.slice(1)}"`), href);
  });
});
