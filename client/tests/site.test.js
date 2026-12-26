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
// 404.html stands apart: it has to work at any address, so its links start at the domain root.
const filenames = readdirSync(new URL('../../site/', import.meta.url)).filter((file) => file.endsWith('.html') && file !== '404.html');
const pages = Object.fromEntries(filenames.map((file) => [file, read(`site/${file}`)]));
const home = pages['index.html'];
const lesson = pages['how-it-works.html'];
const research = pages['research.html'];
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
    const cases = [...lesson.matchAll(/<div class="case">\s*<p class="coach">(.*?)<\/p>\s*<p class="bubble">(.*?)<\/p>\s*<p class="verdict">(.*?)<\/p>/gs)]
      .map((match) => match.slice(1).map(plain));
    assert.deepEqual(cases.map(([, , verdict]) => verdict.split('.')[0]), ['Doesn’t count', 'Counts']);
    for (const [coach, learner, verdict] of cases) assert.equal(counts(coach, learner), verdict.startsWith('Counts'), learner);
  });

  it('the homepage starts the same lesson and continues at the coach’s reply', () => {
    const sample = home.match(/<div class="proof">(.*?)<\/div>/s)[1];
    const steps = [...lesson.matchAll(/<div class="slide" id="([^"]+)">/g)];
    assert.equal(steps.length, 5);
    assert.ok(plain(sample).includes('1 / ' + steps.length));
    assert.equal(plain(sample.match(/<h2>(.*?)<\/h2>/s)[1]), plain(lesson.match(/<h1 [^>]+>(.*?)<\/h1>/s)[1]));
    const draft = (html) => html.match(/<img src="(assets\/replay\/[^"]+)"[^>]* alt="([^"]+)"/).slice(1);
    assert.deepEqual(draft(sample), draft(lesson));
    assert.match(draft(sample)[1], /^Learner\. .+\?$/);
    assert.equal(steps[1][1], 'feedback');
    assert.deepEqual(hrefs(sample), ['how-it-works.html#feedback']);
  });

  it('the quote check cannot establish who wrote text pasted from elsewhere', () => {
    const quote = 'Could you email me one tip for testing that flow with just a keyboard?';
    assert.ok(counts('What would you write?', `Here is what ChatGPT wrote for me: ${quote}`, quote));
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
    assert.ok(plain(lesson).includes(`meet every objective and earn a progress score of ${MAX_PROGRESS} out of ${MAX_PROGRESS}`));
  });

  it('a screenshot can count as evidence on the turn it was attached', () => {
    assert.match(plain(lesson), /evidence in your messages or screenshots/);
    const verdict = { objectives: [{ n: 1, shown: true, quote: '[image]' }] };
    assert.deepEqual(groundVerdict(verdict, [], [1], { imageThisTurn: true }).shown, [1]);
    assert.deepEqual(groundVerdict(verdict, [], [1]).shown, []);
  });

  it('the AI model and the license', () => {
    assert.ok(plain(open).includes(`uses ${SERVICES.model.name}, a proprietary model served through ${SERVICES.bedrock.name}`));
    assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/);
    assert.match(read('LICENSE'), /either version 3 of the License, or\s+\(at your option\) any later version/);
    assert.match(plain(open), /AGPL-3\.0 or later/);
  });

  it('who can read a learner’s conversations', () => {
    assert.match(plain(open), /administrators and testers can review your conversations, screenshots, progress and profile\. Each session is logged\. Testers have read-only access/);
    assert.match(plain(open), /Educators can see your progress but can’t open your conversations or profile/);
    const reads = (permission) => ['admin', 'tester', 'educator', 'learner'].filter((role) => can(role, permission));
    assert.deepEqual(reads('impersonation.use'), ['admin', 'tester']);
    assert.ok(reads('users.read').includes('educator'));
    // The app's Privacy page has to name the same people.
    assert.match(prose('client/src/pages/Privacy.jsx'), /administrators and testers can open your lessons, including every conversation with the coach/);
    assert.match(prose('client/src/pages/Privacy.jsx'), /Educators can see your account and progress, but not your conversations\./);
  });

  it('names the learner material sent to the model', () => {
    const categories = [
      [/recent conversation/, /recent messages/],
      [/context plato assembled/, /context about your lesson and profile/],
      [/message’s images/, /screenshots you attach/],
      [/text of pages plato opened from its links/, /text from pages plato opens through links in your message/],
    ];
    const data = plain(open.match(/<section id="data"[^>]*>.*?<\/section>/s)[0]);
    for (const [service, disclosure] of categories) {
      assert.match(SERVICES.bedrock.sent, service);
      assert.match(data, disclosure);
    }
  });

  it('the records plato keeps about people, in the same words as the app', () => {
    assert.ok(plain(open).includes(TRACKING), TRACKING);
    for (const file of ['client/src/pages/Privacy.jsx', 'client/src/components/chat/TraceTechnology.jsx']) {
      assert.ok(prose(file).includes('<BrandText>{TRACKING}</BrandText>'), file);
    }
    assert.ok(prose('docs/SECURITY_AND_TESTING.md').includes(TRACKING), 'docs/SECURITY_AND_TESTING.md');
  });
});

describe('the studies on the Research page', () => {
  it('are recent, and each one is dated and linked to the paper', () => {
    const papers = [...research.matchAll(/<p>(.*?)<\/p>/gs)].map(([, text]) => text).filter((text) => text.includes('https://doi.org/'));
    assert.equal(papers.length, 6);
    for (const text of papers) {
      // The team asked for studies from about the last five years (December 2026).
      const [year] = plain(text).match(/\b(?:19|20)\d{2}\b/) ?? [];
      assert.ok(Number(year) >= 2021, plain(text));
    }
    assert.match(plain(research), /None of them tested plato itself/);
  });

  it('come with their source and limits in the site’s documentation', () => {
    const sources = hrefs(research).filter((href) => href.startsWith('https://doi.org/'));
    for (const source of sources) assert.ok(read('site/README.md').includes(source), source);
  });
});

describe('what the site quotes from philosophers.group', () => {
  const blog = 'https://philosophers.group/';
  // The published words. Check the post before changing one here.
  const quotes = {
    'index.html': {
      'plato-agentic-classroom/': [
        'What would a classroom look like if it actually adapted – to the subject, to the student, and to the moment?',
      ],
    },
    'how-it-works.html': {
      'psa-__plato__-is-bold-and-lowercase-test-economy-tier-models-and-apps-using-them/': [
        'An assessment that can be passed without learning anything is a very polite formality,',
      ],
    },
    'research.html': {
      'platos-microlearning/': [
        'If not carefully designed, delivering isolated snippets can cause learners to lose sight of the big picture.',
      ],
    },
    'open-source.html': {
      'the-open-source-frontier-gap-is-an-ai-safety-gap/': [
        'The day one passes, we’ll use it.',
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
    assert.match(plain(home), /open source learning platform/);
    const audience = home.match(/<section [^>]*id="who"[^>]*>(.*?)<\/section>/s)[1];
    assert.deepEqual([...audience.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, heading]) => heading), ['Educators', 'Employers', 'Learners']);
    assert.match(plain(audience), /AI Leaders.*free micro-credential.*wait-list.*phone number, employment status and learning goals.*Apply to AI Leaders/);
    assert.match(home.match(/<header\b.*?<\/header>/s)[0], /href="contact\.html">Talk to us</);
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
      // The header doesn't link to the privacy policies.
      assert.deepEqual(current.flatMap(hrefs), hrefs(nav).includes(file) ? [file] : [], file);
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
    const files = links.flatMap((href) => href.match(/^https:\/\/github\.com\/1111philo\/plato\/(?:blob|tree)\/main\/([^#?]+)/)?.[1] ?? []);
    assert.ok(files.length > 0);
    for (const file of files) assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file);
  });
});

describe('the privacy policy', () => {
  const policy = () => plain(read('site/privacy.html'));
  const contact = pages['contact.html'];
  const script = read('site/site.js');

  it('names everything the contact form sends', () => {
    const disclosed = {
      message: /your message/, name: /your name/, email: /email address/, organization: /organization/,
      role: /an educator, an employer, a learner or someone else/, meeting: /ask for a meeting/,
      times: /days and times/, time_zone: /time zone/,
    };
    const fields = [...contact.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]+)"/g), ...script.matchAll(/formData\.set\('([^']+)'/g)];
    assert.deepEqual([...new Set(fields.map(([, name]) => name))].sort(), Object.keys(disclosed).sort());
    for (const [field, words] of Object.entries(disclosed)) assert.match(policy(), words, field);
  });

  it('is right that the browser keeps an unsent message, and nothing else', () => {
    const scripts = script + read('site/motion.js') + read('site/lesson.js');
    assert.doesNotMatch(scripts, /localStorage|indexedDB|\.cookie\b/);
    assert.deepEqual([...scripts.matchAll(/sessionStorage\.setItem\(([^,]+),/g)].map(([, key]) => key), ['DRAFT']);
    assert.match(policy(), /clear the message field or close the tab/i);
    assert.match(policy(), /sending (an )?email.*doesn’t clear/i);
  });

  it('is available before the first field and from every page', () => {
    assert.match(contact.split('<textarea')[0], /href="privacy\.html"/);
    for (const [file, html] of Object.entries(pages)) {
      const footer = html.match(/<footer\b.*?<\/footer>/s)[0];
      assert.match(footer, /href="privacy\.html"[^>]*>Website privacy policy(?: \(new tab\))?<\/a>/, file);
    }
  });
});

describe('the AI Leaders privacy policy', () => {
  const policy = () => plain(read('site/ai-leaders-privacy.html'));

  it('is linked from this website’s own policy, which doesn’t cover the program', () => {
    assert.ok(hrefs(read('site/privacy.html')).includes('ai-leaders-privacy.html'));
  });

  it('says it isn’t in effect for as long as it has gaps', () => {
    if (policy().includes('[')) assert.match(policy(), /Draft for review\. Not in effect/);
  });

  it('is right about who can see and do what in plato', () => {
    const allowed = (permission) => ['admin', 'educator', 'tester', 'learner'].filter((role) => can(role, permission));
    assert.match(policy(), /Administrators can see everything in plato, including your conversations with the coach\./);
    assert.match(policy(), /Educators can see your registration answers and progress, but not your conversations\. Testers can see what administrators see, but can’t change anything\./);
    assert.deepEqual(allowed('impersonation.use'), ['admin', 'tester']);
    assert.deepEqual(allowed('users.write'), ['admin']);
    assert.match(policy(), /All three can download a list of participants/);
    assert.deepEqual(allowed('users.read'), ['admin', 'educator', 'tester']);
    assert.match(policy(), /Messages in plato\. Only our administrators can send these/);
    assert.deepEqual(allowed('notifications.write'), ['admin']);
  });

  it('is right about the AI model, and the log that keeps names', () => {
    assert.match(policy(), /runs on Claude, a model made by Anthropic, through Amazon Bedrock/);
    assert.match(SERVICES.model.name, /^Claude /);
    assert.match(policy(), /log of sign-ins and account changes isn’t deleted on a schedule/);
    const [table] = read('server/template.yaml').match(/^ {2}AuditLogTable:\n(?: {4}.*\n|\n)+/m);
    assert.match(table, /audit-log/);
    assert.doesNotMatch(table, /TimeToLive/);
  });
});

describe('hosting on Cloudflare', () => {
  it('the security policy lets the contact form reach its inbox, with and without JavaScript', () => {
    const [, policy] = read('site/_headers').match(/^ +Content-Security-Policy: (.+)$/m);
    const directives = Object.fromEntries(policy.split('; ').map((directive) => {
      const [name, ...sources] = directive.split(' ');
      return [name, sources];
    }));
    const [, action] = pages['contact.html'].match(/<form [^>]*action="([^"]+)"/);
    const { protocol, origin } = new URL(action);
    const inbox = protocol === 'mailto:' ? protocol : origin;
    assert.ok(directives['form-action'].includes(inbox), `form-action needs ${inbox}`);
    // site.js sends the answers with fetch once the action is an https address.
    if (protocol === 'https:') assert.ok(directives['connect-src'].includes(inbox), `connect-src needs ${inbox}`);
  });

  it('publishes the pages, not the notes and settings beside them', () => {
    const ignored = read('site/.assetsignore').split('\n');
    const notes = readdirSync(new URL('../../site/', import.meta.url)).filter((file) => /\.(md|ts)$/.test(file));
    assert.ok(notes.includes('README.md'));
    assert.deepEqual(notes.filter((file) => !ignored.includes(file)), []);
  });

  it('the page for a missing address has the same navigation, from the domain root so it works at any depth', () => {
    const missing = read('site/404.html');
    const header = (html) => html.match(/<header\b.*?<\/header>/s)[0];
    assert.equal(plain(header(missing)), plain(header(home)));
    const local = [...missing.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]).filter((url) => !/^(#|https:)/.test(url));
    assert.ok(local.length > 0);
    for (const url of local) {
      assert.match(url, /^\/(?!\/)/, url);
      assert.ok(existsSync(new URL(`../../site${url === '/' ? '/index.html' : url}`, import.meta.url)), url);
    }
  });

  it('a change to the website alone doesn’t deploy the app or tag a release of it', () => {
    for (const workflow of ['trigger-deploy.yml', 'version-bump.yml']) {
      const ignored = read(`.github/workflows/${workflow}`).match(/^ {4}paths-ignore:\n((?: {6}- .+\n)+)/m)?.[1] ?? '';
      assert.ok(ignored.includes("- 'site/**'"), workflow);
    }
  });
});
