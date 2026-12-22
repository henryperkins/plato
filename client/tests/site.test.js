/**
 * The public site (site/) describes how plato works to people who can't check.
 * Check the claims against the code and follow links across the static pages.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { groundVerdict } from '../src/lib/assessment.js';
import { can } from '../src/lib/permissions.js';
import { MAX_OBJECTIVES, MIN_OBJECTIVES, MINS_PER_EXCHANGE, MAX_PROGRESS } from '../src/lib/constants.js';
import { SERVICES, TRACKING } from '../src/lib/transparency.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const filenames = readdirSync(new URL('../../site/', import.meta.url)).filter((file) => file.endsWith('.html'));
const pages = Object.fromEntries(filenames.map((file) => [file, read(`site/${file}`)]));
const home = pages['index.html'];
const lesson = pages['how-it-works.html'];
const open = pages['open-source.html'];
const plain = (markup) => markup.replace(/<span class="speaker">.*?<\/span>|<[^>]+>/gs, '').replace(/\s+/g, ' ').trim();
/** A file's text on one line, without markdown's bold. */
const prose = (path) => read(path).replaceAll('**', '').replace(/\s+/g, ' ');
const hrefs = (markup) => [...markup.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);

/** Whether a quote passes the code check after the AI has accepted it. */
function counts(coach, learner, quote = learner) {
  const transcript = [{ by: 'coach', text: coach }, { by: 'learner', text: learner }];
  const verdict = { objectives: [{ n: 1, shown: true, quote }] };
  return groundVerdict(verdict, transcript, [1], { evidence: true }).shown.includes(1);
}

describe('what the site shows is what plato does', () => {
  it('the example that doesn’t count and the one that does are judged that way', () => {
    const cases = [...lesson.matchAll(/<p class="coach">(.*?)<\/p>\s*<p class="bubble">(.*?)<\/p>\s*<p class="verdict">(.*?)<\/p>/gs)]
      .map((match) => match.slice(1).map(plain));
    assert.deepEqual(cases.map(([, , verdict]) => verdict.split('.')[0]), ['Doesn’t count', 'Counts']);
    for (const [coach, learner, verdict] of cases) assert.equal(counts(coach, learner), verdict.startsWith('Counts'), learner);
  });

  it('every sentence marked in the opening message counts', () => {
    const [, proof] = home.match(/<figure class="proof">(.*?)<\/figure>/s);
    const coach = plain(proof.match(/<p class="coach">(.*?)<\/p>/s)[1]);
    const sentences = [...proof.matchAll(/<mark>(.*?)<\/mark>/gs)].map((match) => plain(match[1]));
    assert.equal(sentences.length, 3);
    for (const sentence of sentences) assert.ok(counts(coach, sentences.join(' '), sentence), sentence);
    assert.match(plain(proof), /We highlighted the words that met each objective/);
  });

  it('the quote check cannot establish who wrote text pasted from elsewhere', () => {
    const quote = 'Could I come with you on Thursday’s site visit?';
    assert.ok(counts('What do you need?', `Here is what ChatGPT wrote for me: ${quote}`, quote));
    assert.match(plain(lesson), /can’t tell (?:whether|if) you wrote/);
    assert.doesNotMatch(plain(lesson), /words are the learner’s own/);
  });
});

describe('what the site says matches the code', () => {
  it('the time estimate uses completed public lessons', () => {
    // Snapshot of /v1/health/agents, 2026-12-22. Recheck with site/README.md.
    const medianExchanges = 17;
    assert.equal(Math.round(medianExchanges * MINS_PER_EXCHANGE), 31);
    assert.match(plain(home), /about half an hour/);
    assert.doesNotMatch(plain(home), /20 minutes/);
  });

  it('lesson objectives and completion score', () => {
    assert.deepEqual([MIN_OBJECTIVES, MAX_OBJECTIVES], [2, 4]);
    assert.match(plain(lesson), /two to four objectives/);
    assert.ok(plain(lesson).includes(`met every objective and the coach gives your work a progress score of ${MAX_PROGRESS} out of ${MAX_PROGRESS}`));
  });

  it('a screenshot can count as evidence on the turn it was attached', () => {
    assert.match(plain(lesson), /A screenshot can also count as evidence/);
    const verdict = { objectives: [{ n: 1, shown: true, quote: '[image]' }] };
    assert.deepEqual(groundVerdict(verdict, [], [1], { imageThisTurn: true }).shown, [1]);
    assert.deepEqual(groundVerdict(verdict, [], [1]).shown, []);
  });

  it('the AI model and the license', () => {
    assert.ok(plain(open).includes(`runs on ${SERVICES.model.name} through ${SERVICES.bedrock.name}`));
    assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/);
    assert.match(plain(open), /AGPL-3\.0 license/);
  });

  it('who can read a learner’s conversations', () => {
    assert.match(plain(open), /administrators and testers can open them, including every conversation with the coach\. Educators see progress, but not conversations\./);
    const reads = (permission) => ['admin', 'tester', 'educator', 'learner'].filter((role) => can(role, permission));
    assert.deepEqual(reads('impersonation.use'), ['admin', 'tester']);
    assert.ok(reads('users.read').includes('educator'));
    // The app's Privacy page has to name the same people.
    assert.match(prose('client/src/pages/Privacy.jsx'), /administrators and testers can open your lessons, including every conversation with the coach/);
    assert.match(prose('client/src/pages/Privacy.jsx'), /Educators can see your account and progress, but not your conversations\./);
  });

  it('the records plato keeps about people, in the same words as the app', () => {
    assert.ok(plain(open).includes(TRACKING), TRACKING);
    for (const file of ['client/src/pages/Privacy.jsx', 'client/src/components/chat/TraceTechnology.jsx']) {
      assert.ok(prose(file).includes('<BrandText>{TRACKING}</BrandText>'), file);
    }
    assert.ok(prose('docs/SECURITY_AND_TESTING.md').includes(TRACKING), 'docs/SECURITY_AND_TESTING.md');
  });
});

describe('what the site quotes from philosophers.group', () => {
  const blog = 'https://philosophers.group/';
  // The published words. Check the post before changing one here.
  const quotes = {
    'index.html': {
      'plato-agentic-classroom/': [
        'What would a classroom look like if it actually adapted – to the subject, to the student, and to the moment?',
        'Most online courses work like textbooks,',
        'You write the content, you publish it, and it sits there aging.',
      ],
    },
    'how-it-works.html': {
      'psa-__plato__-is-bold-and-lowercase-test-economy-tier-models-and-apps-using-them/': [
        'An assessment that can be passed without learning anything is a very polite formality,',
      ],
    },
    'research.html': {
      'platos-microlearning/': [
        'the amount of information our working memory can hold at once.',
        'If not carefully designed, delivering isolated snippets can cause learners to lose sight of the big picture.',
      ],
    },
    'open-source.html': {
      'the-open-source-frontier-gap-is-an-ai-safety-gap/': [
        'plato is a learning tool, and learners trust it with a lot: their questions, their mistakes, screenshots of their work. To keep that trust, I need to know two things. What happens to their data? And why does the model say what it says to them?',
        'what it was trained on, or what its weights push it to encourage.',
        'The day one passes, we’ll use it.',
      ],
      'testing-what-lasts-ai-safety/': [
        'Nobody has written good tests for whether a blind reader can use a document, or whether a learner was graded fairly,',
      ],
    },
    'contact.html': {
      '': ['where we argued about how to do good better.'],
    },
  };

  it('keeps the published words, and links to the post they came from', () => {
    for (const [file, posts] of Object.entries(quotes)) {
      for (const [post, words] of Object.entries(posts)) {
        assert.ok(hrefs(pages[file]).includes(blog + post), `${file}: ${post}`);
        for (const quote of words) assert.ok(plain(pages[file]).includes(`“${quote}”`), `${file}: ${quote}`);
      }
    }
  });

  it('names who said each displayed quote', () => {
    for (const [file, html] of Object.entries(pages)) {
      for (const [, figure] of html.matchAll(/<figure class="quote">(.*?)<\/figure>/gs)) {
        const [, source] = figure.match(/<blockquote cite="([^"]+)">/);
        assert.ok(hrefs(html).includes(source), `${file}: ${source}`);
        assert.match(plain(figure.match(/<figcaption>(.*?)<\/figcaption>/s)[1]), /^Blake Bertuccelli-Booth, /, file);
      }
    }
  });
});

describe('navigation between the public pages', () => {
  it('the homepage offers contact, and people apply to AI Leaders on its own site', () => {
    const pitch = home.match(/<div class="pitch">(.*?)<\/div>/s)[1];
    assert.match(plain(pitch), /coach adapts/);
    assert.match(plain(pitch), /Educators and employers/);
    assert.match(pitch, /href="contact\.html">Talk to us</);
    assert.doesNotMatch(pitch, /Apply to/);
    for (const html of [home, lesson]) {
      const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs)].filter(([, , label]) => plain(label) === 'Apply to AI Leaders');
      assert.deepEqual(links.map(([, href]) => href), ['https://ai-leaders.org/#apply']);
    }
    // The app's own wait-list page doesn't explain AI Leaders.
    for (const [file, html] of Object.entries(pages)) assert.doesNotMatch(html, /plato\.courses\/waitlist/, file);
  });

  it('every page has its own title and the same links in the main navigation', () => {
    const titles = new Set();
    const header = (html) => html.match(/<header\b.*?<\/header>/s)[0];
    for (const [file, html] of Object.entries(pages)) {
      titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
      assert.equal(html.match(/<h1\b/g)?.length, 1, file);
      const nav = header(html);
      assert.deepEqual(hrefs(nav), hrefs(header(home)), file);
      assert.equal(plain(nav), plain(header(home)), file);
      const current = nav.match(/<a\b[^>]*aria-current="page"[^>]*>/g) || [];
      assert.deepEqual(current.flatMap(hrefs), [file], file);
    }
    assert.equal(titles.size, filenames.length);
  });

  it('local links, including anchors and form links, work under a subfolder', () => {
    const base = 'https://example.org/about/';
    for (const [file, html] of Object.entries(pages)) {
      for (const href of hrefs(html)) {
        if (/^(https:|mailto:)/.test(href)) continue;
        const url = new URL(href, base + file);
        const where = `${file}: ${href}`;
        assert.ok(url.href.startsWith(base), where);
        const target = url.pathname.slice('/about/'.length);
        assert.ok(existsSync(new URL(`../../site/${target}`, import.meta.url)), where);
        if (url.hash) assert.ok(pages[target]?.includes(`id="${url.hash.slice(1)}"`), where);
      }
    }
  });

  it('links to the app and the repository lead somewhere', () => {
    const links = Object.values(pages).flatMap(hrefs);
    const app = read('client/src/App.jsx');
    const routes = links.filter((href) => href.startsWith('https://plato.courses/')).map((href) => new URL(href).pathname);
    assert.ok(routes.includes('/login'));
    for (const route of routes) assert.ok(app.includes(`path="${route}"`), route);
    const files = links.flatMap((href) => href.match(/^https:\/\/github\.com\/1111philo\/plato\/blob\/main\/(.+)$/)?.[1] ?? []);
    assert.ok(files.length > 0);
    for (const file of files) assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file);
  });
});
