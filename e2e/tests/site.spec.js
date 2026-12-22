import { expect } from '@playwright/test';
import { BRAND_RE } from '../../client/src/lib/brand.js';
import { test, sitePages, INBOX } from '../website.js';
import { expectAccessible } from '../helpers.js';

const send = (page) => page.getByRole('button', { name: 'Send message' }).click();

/** The focused element's ring: how wide it is, and how it contrasts with what it's drawn on. */
const focusRing = (page) => page.evaluate(() => {
  const el = document.activeElement;
  const style = getComputedStyle(el);
  const channels = (color) => color.match(/[\d.]+/g).map(Number);
  const luminance = ([r, g, b]) => [r, g, b]
    .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const width = style.outlineStyle === 'none' ? 0 : parseFloat(style.outlineWidth);
  const out = parseFloat(style.outlineOffset) + width / 2;
  const box = el.getBoundingClientRect();
  const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const contrasts = [[box.left - out, y], [box.right + out, y], [x, box.top - out], [x, box.bottom + out]].flatMap(([px, py]) => {
    const behind = document.elementsFromPoint(px, py)
      .map((node) => channels(getComputedStyle(node).backgroundColor))
      .find(([, , , alpha = 1]) => alpha === 1);
    if (!behind) return [];
    const [light, dark] = [luminance(channels(style.outlineColor)), luminance(behind)].sort((a, b) => b - a);
    return [(light + 0.05) / (dark + 0.05)];
  });
  return { label: el.outerHTML.slice(0, 80), width, contrast: Math.min(...contrasts) };
});

async function fillIn(page) {
  await page.getByLabel('What would you like to use plato for?').fill('Safety talks for new crew leads.');
  await page.getByLabel('an educator').check();
  await page.getByLabel('Name').fill('Avery Stone');
  await page.getByLabel('Email').fill('avery@example.com');
}

// a11y.spec.js covers every page on first load. Also check the content a
// visitor uncovers by using the lesson page and the form.
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`lesson details open by keyboard and are accessible on a ${name}`, async ({ page, siteUrl }) => {
    await page.setViewportSize(viewport);
    await page.goto(siteUrl);
    const phoneImages = [];
    page.on('request', (request) => {
      if (request.url().endsWith('-phone.webp')) phoneImages.push(request.url());
    });
    await page.getByRole('link', { name: 'See a lesson' }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html');
    const screens = page.locator('#lesson img:visible');
    await expect(screens).toHaveCount(name === 'phone' ? 3 : 1);
    await screens.first().evaluate((img) => img.decode());
    if (name === 'phone') {
      expect(phoneImages.filter((url) => url.endsWith('/lesson-phone.webp'))).toHaveLength(1);
    } else {
      expect(phoneImages).toEqual([]);
    }
    for (const id of ['quote', 'profile', 'builder']) {
      const details = page.locator(`#${id}`);
      const summary = details.locator('summary');
      await expect(summary.getByRole('heading', { level: 2 })).toBeVisible();
      if (id === 'builder') {
        await expect(details.locator('img')).toBeVisible();
        await summary.press('Enter');
        await expect(details.locator('img')).toBeHidden();
      }
      await summary.press('Enter');
      await expect(details).toHaveAttribute('open', '');
    }
    await expectAccessible(page, { label: `lesson details, ${name}` });
    await page.getByRole('link', { name: 'Talk to us about teaching' }).click();
    await expect(page.getByLabel('an educator')).toBeChecked();
  });

  test(`contact form is accessible on a ${name}, with errors and an unsent message showing`, async ({ page, siteUrl }) => {
    await page.setViewportSize(viewport);
    await page.goto(siteUrl + 'contact.html');
    await send(page);
    await expectAccessible(page, { label: `site, ${name}, errors` });
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await send(page);
    await expect(page.getByLabel('Your message')).toBeVisible();
    await expectAccessible(page, { label: `site, ${name}, unsent` });
  });
}

// On a phone or an upright tablet the notes introduce the revision and final screens.
// On a desktop all four notes follow one screen.
const phoneOrder = ['screen 1', 'note 1', 'note 2', 'screen 2', 'screen 3', 'note 3', 'note 4', 'screen 4'];
const desktopOrder = ['screen 1', 'screen 2', 'screen 3', 'screen 4', 'note 1', 'note 2', 'note 3', 'note 4'];
for (const [width, order] of [[360, phoneOrder], [390, phoneOrder], [768, phoneOrder], [991, phoneOrder], [992, desktopOrder], [1280, desktopOrder]]) {
  test(`the sample lesson's numbers read in order at ${width} px`, async ({ page, siteUrl }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(siteUrl + 'how-it-works.html');
    const numbers = await page.locator('#lesson').evaluate((lesson) => {
      const notes = [...lesson.querySelectorAll('.notes h2')];
      const numbered = (el) => getComputedStyle(el, '::before').content !== 'none' && getComputedStyle(el, '::before').display !== 'none';
      return [...lesson.querySelectorAll('.pin, .notes h2')]
        .filter((el) => el.getClientRects().length && (el.matches('.pin') || numbered(el) || numbered(el.closest('li'))))
        .map((el) => (el.matches('.pin') ? `screen ${el.textContent}` : `note ${notes.indexOf(el) + 1}`));
    });
    expect(numbers).toEqual(order);
    if (order === phoneOrder) {
      for (const note of await page.locator('.notes li:has(.frame)').all()) {
        const heading = await note.locator('h2').boundingBox();
        expect((await note.locator('.frame').boundingBox()).y).toBeGreaterThanOrEqual(heading.y + heading.height);
      }
    }
  });
}

test('text in the screens is big enough to read on a phone, upright or sideways', async ({ page, siteUrl }) => {
  // How wide each screen was in the app. Its smallest running text was 14 px there.
  const widths = { 'lesson-phone': 390, 'revision-phone': 390, 'overview-phone': 390, 'profile-phone': 370, 'editor-phone': 382 };
  // Load at a phone's width. Decoding fails while a picture is switching from its desktop screen.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(siteUrl + 'how-it-works.html');
  await page.locator('details').evaluateAll((panels) => panels.forEach((panel) => { panel.open = true; }));
  await page.locator('main img').evaluateAll((all) => all.forEach((img) => { img.loading = 'eager'; }));
  for (const width of [360, 390, 440, 568, 667, 780, 844, 956]) {
    await page.setViewportSize({ width, height: 800 });
    const screens = await page.locator('main img:visible').evaluateAll((all) => Promise.all(all.map(async (img) => {
      await img.decode();
      return [img.currentSrc.match(/([\w-]+)\.webp$/)[1], img.getBoundingClientRect().width];
    })));
    expect(screens.map(([name]) => name), `at ${width}`).toEqual(Object.keys(widths));
    for (const [name, shown] of screens) expect(14 * shown / widths[name], `${name} at ${width}`).toBeGreaterThanOrEqual(11);
  }
});

test('pointing at a note picks out its number on the screen', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'how-it-works.html');
  const colors = () => page.locator('.pin:visible').evaluateAll((pins) => pins.map((pin) => getComputedStyle(pin).backgroundColor));
  const [resting] = await colors();
  for (let note = 0; note < 4; note += 1) {
    await page.locator('.notes li').nth(note).hover();
    const pickedOut = (await colors()).flatMap((color, number) => (color === resting ? [] : [number]));
    expect(pickedOut).toEqual([note]);
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('educators can go straight to the lesson builder', async ({ page, siteUrl }) => {
    await page.goto(siteUrl);
    await page.getByRole('link', { name: /lesson builder/i }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html#builder');
    await expect(page.locator('#builder img')).toBeInViewport();
    const builder = page.locator('#builder summary');
    await expect(builder.locator('[data-icon="b"]')).toHaveCSS('opacity', '1');
    await builder.press('Space');
    await expect(builder.locator('[data-icon="b"]')).toHaveCSS('opacity', '0');
    await expect(builder.locator('[data-icon="a"]')).toHaveCSS('opacity', '1');
    await builder.press('Enter');
    await expect(page.locator('#builder img')).toBeVisible();
  });

  test('the authored sample stays complete without replay controls', async ({ page, siteUrl }) => {
    await page.goto(siteUrl);
    const sample = page.locator('.proof');
    await expect(sample.getByRole('button')).toHaveCount(0);
    await expect(sample.locator('.shows:visible')).toHaveCount(3);
    await expect(sample.locator('figcaption')).toContainText('We highlighted the words that met each objective.');
    await page.getByRole('link', { name: 'See a lesson' }).click();
    await expect(page.getByRole('heading', { name: 'One lesson, start to finish' })).toBeVisible();
  });

  test('the time field keeps its focus ring visible without JavaScript', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(siteUrl + 'contact.html');
    const times = page.getByLabel('Days and times that suit you');
    await times.focus();
    const gap = await times.evaluate((el) => {
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      return el.closest('#when').getBoundingClientRect().bottom - (box.bottom + ring);
    });
    expect(gap).toBeGreaterThanOrEqual(0);
  });

  test('the form still opens an email under the security policy', async ({ page, siteUrl }) => {
    const blocked = [];
    page.on('console', (message) => { if (/Content.Security.Policy/i.test(message.text())) blocked.push(message.text()); });
    await page.goto(siteUrl + 'contact.html');
    await fillIn(page);
    // Don't wait for the page to change: if the policy blocks the form, it never does.
    await page.getByRole('button', { name: 'Send message' }).click({ noWaitAfter: true });
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(blocked).toEqual([]);
  });

  test('the mobile navigation reaches every page and returns home', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(siteUrl);
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const file of ['how-it-works.html', 'research.html', 'open-source.html', 'contact.html', 'index.html']) {
      await nav.locator(`a[href="${file}"]`).click();
      await expect(page).toHaveURL(siteUrl + file);
      await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('href', file);
      if (file === 'contact.html') await expect(page.locator('form')).toHaveAttribute('action', /^(mailto:|https:)/);
    }
  });
});

for (const file of sitePages) {
  // Zoom and large text leave less room than the smallest phone does.
  for (const [where, width, textSize] of [['at 320 px', 320, '100%'], ['on a phone zoomed to 200%', 195, '100%'], ['on a phone with text at 200%', 390, '200%']]) {
    test(`${file}: fits ${where}, including expanded content`, async ({ page, siteUrl }) => {
      await page.setViewportSize({ width, height: 640 });
      await page.goto(siteUrl + file);
      await page.addStyleTag({ content: `html { font-size: ${textSize}; }` });
      await page.locator('details').evaluateAll((panels) => panels.forEach((panel) => { panel.open = true; }));
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      expect((await page.locator('.logo img').boundingBox()).width).toBeGreaterThanOrEqual(80);
    });
  }

  test(`${file}: loads nothing from anywhere else, and nothing is missing`, async ({ page, siteUrl }) => {
    const elsewhere = [];
    const missing = [];
    const blocked = [];
    page.on('console', (message) => { if (/Content.Security.Policy/i.test(message.text())) blocked.push(message.text()); });
    page.on('request', (request) => { if (!request.url().startsWith(siteUrl) && !request.url().startsWith('data:')) elsewhere.push(request.url()); });
    page.on('response', (response) => { if (!response.ok()) missing.push(response.url()); });
    await page.goto(siteUrl + file);
    await page.evaluate(async () => {
      for (const image of document.images) image.loading = 'eager';
      await Promise.all([...document.images].map((image) => image.decode()));
      await document.fonts.ready;
    });
    await page.waitForLoadState('networkidle');
    expect(elsewhere).toEqual([]);
    expect(missing).toEqual([]);
    expect(blocked).toEqual([]);
  });
}

test('the security policy blocks scripts and requests the site didn’t ship with', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  const blocked = await page.evaluate(async (elsewhere) => {
    const directives = [];
    document.addEventListener('securitypolicyviolation', (event) => directives.push(event.effectiveDirective));
    const run = (setUp) => { const script = document.createElement('script'); setUp(script); document.body.append(script); };
    run((script) => { script.textContent = 'window.injected = true'; });
    run((script) => { script.src = `${elsewhere}/tracker.js`; });
    await fetch(elsewhere).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { directives: directives.sort(), injected: window.injected === true };
  }, 'https://elsewhere.example');
  expect(blocked).toEqual({ directives: ['connect-src', 'script-src-elem', 'script-src-elem'], injected: false });
});

test('a missing page says so at any address, and leads back to the site', async ({ page, rootUrl }) => {
  for (const address of ['nope', 'lessons/deeper/nope']) {
    const response = await page.goto(rootUrl + address);
    expect(response.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('We can’t find that page');
    await page.evaluate(() => document.fonts.ready);
    // Its styles and logo load from any depth.
    await expect(page.locator('header')).toHaveCSS('background-color', 'rgb(71, 13, 153)');
    expect(await page.getByRole('img', { name: 'plato' }).evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole('main').getByRole('link', { name: 'Go to the homepage' }).click();
    await expect(page).toHaveURL(rootUrl);
  }
});

// A link from the homepage selects a role, which turns that choice white.
for (const address of [...sitePages, 'contact.html?role=educator']) {
  test(`${address}: the keyboard reaches everything, and focus always shows`, async ({ page, siteUrl }) => {
    await page.goto(siteUrl + address);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    // Each radio group is one tab stop.
    const stops = await page.locator('a:visible, input:visible:not([type=radio]), fieldset:visible, textarea:visible, button:visible, summary:visible').count();
    for (let i = 0; i < stops; i += 1) {
      if (i > 0) await page.keyboard.press('Tab');
      const { label, width, contrast } = await focusRing(page);
      expect(width, label).toBeGreaterThanOrEqual(2);
      expect(contrast, label).toBeGreaterThanOrEqual(3);
    }
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'GitHub' })).toBeFocused();
  });
}

for (const [name, width] of [['phone', 390], ['desktop', 1280]]) {
  test(`buttons and links that stand alone are big enough to tap on a ${name}`, async ({ page, siteUrl }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const file of sitePages) {
      await page.goto(siteUrl + file);
      // Links inside a sentence stay inline.
      const small = await page.locator('a, button, summary, label:has(input)').evaluateAll((all) => all
        .filter((el) => el.getClientRects().length && getComputedStyle(el).display !== 'inline')
        .map((el) => [el.textContent.trim() || el.getAttribute('aria-label'), el.getBoundingClientRect().height])
        .filter(([, height]) => height < 44));
      expect(small, file).toEqual([]);
    }
  });
}

test('the current page is marked in the header without underlining a button', async ({ page, siteUrl }) => {
  const header = page.getByRole('navigation', { name: 'Main' });
  const line = (link) => link.evaluate((el) => getComputedStyle(el).textDecorationLine);
  await page.goto(siteUrl + 'research.html');
  expect(await line(header.getByRole('link', { name: 'Research' }))).toBe('underline');
  const fill = () => header.getByRole('link', { name: 'Talk to us' }).evaluate((el) => getComputedStyle(el).backgroundColor);
  const elsewhere = await fill();
  await page.goto(siteUrl + 'contact.html');
  expect(await line(header.getByRole('link', { name: 'Talk to us' }))).toBe('none');
  expect(await fill()).not.toBe(elsewhere);
});

test('each page has one main button', async ({ page, siteUrl }) => {
  for (const file of sitePages) {
    await page.goto(siteUrl + file);
    await expect(page.getByRole('main').locator('.button:not(.quiet):visible'), file).toHaveCount(1);
  }
});

test('the homepage buttons keep their arrow and share a row on the smallest phones', async ({ page, siteUrl }) => {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto(siteUrl);
    await page.evaluate(() => document.fonts.ready);
    const [lesson, talk] = await page.locator('.pitch .button').all();
    await expect(lesson.locator('svg')).toBeVisible();
    expect((await talk.boundingBox()).y).toBe((await lesson.boundingBox()).y);
  }
});

test('learners can apply from the hero and before the walkthrough questions', async ({ page, siteUrl }) => {
  const application = 'https://ai-leaders.org/#apply';
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(siteUrl);
  const early = page.getByRole('link', { name: 'Apply to AI Leaders' }).first();
  const lesson = page.getByRole('link', { name: 'See a lesson' });
  await expect(early).toHaveAttribute('href', application);
  await expect(early).toBeInViewport({ ratio: 1 });
  const { y, height } = await early.boundingBox();
  const primary = await lesson.boundingBox();
  expect(y).toBeGreaterThanOrEqual(primary.y + primary.height);
  expect(height).toBeGreaterThanOrEqual(44);
  await lesson.click();
  const afterWalkthrough = page.getByRole('link', { name: 'Apply to AI Leaders' }).first();
  await expect(afterWalkthrough).toHaveAttribute('href', application);
  const beforeQuestions = await afterWalkthrough.boundingBox();
  expect(beforeQuestions.height).toBeGreaterThanOrEqual(44);
  expect(beforeQuestions.y + beforeQuestions.height).toBeLessThan((await page.locator('#quote summary').boundingBox()).y);
});

test('the lines that close a list start where its text starts', async ({ page, siteUrl }) => {
  for (const file of ['research.html', 'open-source.html', 'privacy.html']) {
    for (const width of [390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(siteUrl + file);
      const [text, ...closing] = await page.locator('main :is(.reasons li:last-child p, .after p, .actions)')
        .evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)));
      expect(closing, `${file} at ${width}`).toEqual(closing.map(() => text));
    }
  }
});

test('lines of text are neither long nor cramped', async ({ page, siteUrl }) => {
  /** The most characters on one line of each paragraph. */
  const longestLines = (paragraphs) => paragraphs.evaluateAll((all) => all.filter((p) => p.getClientRects().length).map((p) => {
    const lines = new Map();
    const range = document.createRange();
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (let i = 0; i < node.length; i += 1) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { width, top, bottom } = range.getBoundingClientRect();
        const line = Math.round((top + bottom) / 24);
        if (width) lines.set(line, (lines.get(line) || 0) + 1);
      }
    }
    return [Math.max(...lines.values()), p.textContent.trim().slice(0, 40)];
  }));
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const file of sitePages) {
    await page.goto(siteUrl + file);
    await page.locator('details').evaluateAll((panels) => panels.forEach((panel) => { panel.open = true; }));
    await page.evaluate(() => document.fonts.ready);
    expect((await longestLines(page.locator('main p'))).filter(([length]) => length > 80), file).toEqual([]);
  }
  await page.goto(siteUrl);
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    expect((await longestLines(page.locator('.who p'))).filter(([length]) => length < 30), `at ${width}`).toEqual([]);
  }
});

test('the text pages offer a sample lesson beside the way to contact the team', async ({ page, siteUrl }) => {
  for (const file of ['research.html', 'open-source.html']) {
    await page.goto(siteUrl + file);
    await page.getByRole('main').locator('.actions').getByRole('link', { name: 'See a lesson' }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html');
  }
});

test('each information page ends with a way to contact the team', async ({ page, siteUrl }) => {
  for (const file of ['how-it-works.html', 'research.html', 'open-source.html']) {
    await page.goto(siteUrl + file);
    const actions = page.getByRole('main').locator('.actions').last();
    await actions.getByRole('link', { name: 'Talk to us', exact: true }).click();
    await expect(page).toHaveURL(siteUrl + 'contact.html');
  }
});

test.describe('the highlighter', () => {
  const homepage = (page) => page.locator('.said');
  const answer = (page) => page.locator('#quote .case').filter({ has: page.locator('mark') });
  const openAnswer = (page) => page.locator('#quote summary').press('Enter');
  /** The highlight and stroke for each objective. Drawn strokes keep their final frame. */
  const unfinished = (sample) => sample.evaluate((el) => el.getAnimations({ subtree: true })
    .filter((part) => part.playState !== 'finished' && part.effect.target.matches('mark, path'))
    .map((part) => part.playState));
  /** Whether every highlight is full and every tick shows. */
  const marked = (sample) => sample.evaluate((el) => {
    const marks = [...el.querySelectorAll('mark')];
    const checks = [...el.querySelectorAll('.t-success-check')];
    return checks.length === marks.length
      && marks.every((mark) => getComputedStyle(mark).backgroundSize === '100% 100%')
      && checks.every((check) => getComputedStyle(check).opacity === '1'
        && parseFloat(getComputedStyle(check.querySelector('path')).strokeDashoffset) === 0);
  });

  test.describe('with motion', () => {
    // The rest of the suite asks for reduced motion.
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));

    test('waits on a phone until the sample is on the screen', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      await expect.poll(() => unfinished(homepage(page))).toEqual(Array(6).fill('paused'));
      await homepage(page).scrollIntoViewIfNeeded();
      await expect.poll(() => unfinished(homepage(page))).toEqual([]);
      expect(await marked(homepage(page))).toBe(true);
    });

    test('each line waits until all of it is on the screen, from above or below', async ({ page, siteUrl }) => {
      const lines = homepage(page).locator('li');
      const waiting = () => lines.evaluateAll((all) => all.map((line) => line.getAnimations({ subtree: true }).some((part) => part.playState === 'paused')));
      /** Leaves this much of a line past the top or bottom of the screen. */
      const leaveOut = (line, edge, amount) => lines.nth(line).evaluate(async (el, [at, px]) => {
        const box = el.getBoundingClientRect();
        scrollBy({ top: at === 'bottom' ? box.bottom - innerHeight - px : box.top + px, behavior: 'instant' });
        // Give the page two frames to start anything it was going to start.
        for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame);
      }, [edge, amount]);
      // About what's left of a small phone's screen under its address bar.
      await page.setViewportSize({ width: 390, height: 420 });
      await page.goto(siteUrl);
      for (const [line, after] of [[0, [false, true, true]], [1, [false, false, true]], [2, [false, false, false]]]) {
        const before = await waiting();
        await leaveOut(line, 'bottom', 6);
        expect(await waiting()).toEqual(before);
        await leaveOut(line, 'bottom', -1);
        await expect.poll(waiting).toEqual(after);
      }
      // Someone who comes back to the end of the page meets the last line first.
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await page.reload();
      await leaveOut(2, 'top', 6);
      expect(await waiting()).toEqual([true, true, true]);
      await leaveOut(2, 'top', -1);
      await expect.poll(waiting).toEqual([true, true, false]);
    });

    test('a line that fills the screen still gets its highlight', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 390, height: 80 });
      await page.goto(siteUrl);
      for (const tick of await homepage(page).locator('.shows').all()) {
        await tick.evaluate((el) => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
        await expect.poll(() => tick.evaluate((el) => el.parentElement.classList.contains('waiting'))).toBe(false);
      }
      await expect.poll(() => marked(homepage(page))).toBe(true);
    });

    test('each check waits for its highlight and finishes before the next one', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      const steps = await homepage(page).locator('li').evaluateAll((items) => items.map((item) => {
        const check = item.querySelector('.t-success-check');
        const path = check.querySelector('path');
        const [draw] = path.getAnimations();
        const { delay, duration } = draw.effect.getTiming();
        const [highlight] = item.querySelector('mark').getAnimations();
        const { delay: start, duration: sweep } = highlight.effect.getTiming();
        const effects = check.getAnimations().map(({ effect }) => ({
          delay: effect.getTiming().delay,
          duration: effect.getTiming().duration,
          opacity: effect.getKeyframes().map((frame) => frame.opacity),
        }));
        const offset = () => parseFloat(getComputedStyle(path).strokeDashoffset);
        const before = offset();
        // Inspect the paused stroke without relying on real-time frame sampling.
        draw.currentTime = delay + duration / 4;
        return { start, sweep, delay, duration, effects, before, during: offset(), length: Math.ceil(path.getTotalLength()) };
      }));
      expect(steps).toHaveLength(3);
      for (const { start, sweep, delay, duration, effects, before, during, length } of steps) {
        expect(sweep).toBe(450);
        expect(delay).toBe(start + sweep);
        expect(duration).toBe(180);
        expect(effects).toEqual([{ delay, duration, opacity: ['0', '1'] }]);
        expect(before).toBe(length);
        expect(during).toBeGreaterThan(0);
        expect(during).toBeLessThan(before);
      }
      expect(steps.map(({ start }) => start)).toEqual([250, 900, 1550]);
      expect(steps[2].delay + steps[2].duration).toBe(2180);
    });

    test('waits inside an answer too', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl + 'how-it-works.html');
      await openAnswer(page);
      await expect.poll(() => unfinished(answer(page))).toEqual(['paused', 'paused']);
      await answer(page).scrollIntoViewIfNeeded();
      await expect.poll(() => unfinished(answer(page))).toEqual([]);
      expect(await marked(answer(page))).toBe(true);
    });

    test('plays without scrolling when the sample is already on the screen', async ({ page, siteUrl }) => {
      await page.goto(siteUrl);
      await expect.poll(async () => (await unfinished(homepage(page))).includes('running')).toBe(true);
      // Lines that arrive together still go one after another.
      expect(await homepage(page).locator('li').evaluateAll((all) => all.map((line) => line.style.getPropertyValue('--wait')))).toEqual(['0ms', '650ms', '1300ms']);
      await expect.poll(() => unfinished(homepage(page))).toEqual([]);
      await page.locator('footer').scrollIntoViewIfNeeded();
      await homepage(page).scrollIntoViewIfNeeded();
      expect(await marked(homepage(page))).toBe(true);
      expect(await unfinished(homepage(page))).toEqual([]);
    });

    test('explicit replay restarts the evidence after the draft and revision', async ({ page, siteUrl }) => {
      await page.goto(siteUrl);
      await expect.poll(() => marked(homepage(page))).toBe(true);
      const next = page.locator('.proof button');
      await next.press('Enter');
      await next.press('Enter');
      const revision = page.locator('.sample-request');
      expect(await revision.evaluate((el) => el.getAnimations().map(({ effect }) => effect.getTiming().duration))).toEqual([300]);
      await expect(page.locator('.proof [role="status"]')).toHaveText('Revised request (2 of 3)');
      await expect(next).toHaveText('Next: evidence');
      await next.press('Enter');
      await expect.poll(() => unfinished(homepage(page))).not.toEqual([]);
      await expect.poll(() => marked(homepage(page))).toBe(true);
    });

    test('prints with the words marked, however far down the reader got', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      await expect.poll(() => unfinished(homepage(page))).toEqual(Array(6).fill('paused'));
      await page.emulateMedia({ media: 'print', reducedMotion: 'no-preference' });
      expect(await marked(homepage(page))).toBe(true);
    });
  });

  test('the sample replay keeps keyboard focus and shows each stage instantly with reduced motion', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(siteUrl);
    const sample = page.locator('.proof');
    const next = sample.getByRole('button');
    const status = sample.getByRole('status');
    const caption = sample.locator('figcaption');
    const words = sample.locator('mark').first();
    await expect(next).toHaveText('Replay sample');
    await expect(words).toBeVisible();
    await next.press('Space');
    const draft = sample.getByRole('img', { name: 'Jordan opens with small talk.' });
    await expect(draft).toBeVisible();
    await draft.evaluate((img) => img.decode());
    await expect(words).toBeHidden();
    await expect(status).toHaveText('Original draft (1 of 3)');
    await expect(next).toBeFocused();
    await expect(caption).toContainText('Sample lesson “Ask for what you need”');
    await expectAccessible(page, { label: 'the original draft' });

    await next.press('Enter');
    await expect(status).toHaveText('Revised request (2 of 3)');
    await expect(draft).toBeHidden();
    await expect(words).toHaveCSS('background-image', 'none');
    await expect(sample.locator('.shows:visible')).toHaveCount(0);
    await expect(next).toBeFocused();
    expect(await sample.locator('#sample-stage').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await expectAccessible(page, { label: 'the revised request' });

    await next.press('Enter');
    await expect(status).toHaveText('Words matched to objectives (3 of 3)');
    await expect(words).toHaveCSS('background-size', '100% 100%');
    await expect(sample.locator('.shows:visible')).toHaveCount(3);
    await expect(sample.locator('.t-success-check').first()).toHaveCSS('opacity', '1');
    await expect(next).toHaveText('Replay sample');
    await expect(next).toBeFocused();
  });

  test('is already done when someone asks for reduced motion', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(siteUrl);
    expect(await unfinished(homepage(page))).toEqual([]);
    expect(await marked(homepage(page))).toBe(true);
    await page.goto(siteUrl + 'how-it-works.html');
    await openAnswer(page);
    expect(await marked(answer(page))).toBe(true);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('still marks the words', async ({ page, siteUrl }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      await expect.poll(() => marked(homepage(page))).toBe(true);
      await page.goto(siteUrl + 'how-it-works.html');
      await openAnswer(page);
      await expect.poll(() => marked(answer(page))).toBe(true);
    });
  });
});

test('an answer already open in the page does not animate in on load', async ({ page, siteUrl }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    addEventListener('transitionrun', (event) => {
      if (event.target.closest?.('#builder')) document.documentElement.dataset.builderMoved = 'yes';
    });
  });
  // Most visitors see the page before its script arrives, so hold the script until then.
  let deliver;
  const seen = new Promise((resolve) => { deliver = resolve; });
  await page.route('**/motion.js', async (route) => { await seen; await route.continue(); });
  await page.goto(siteUrl + 'how-it-works.html', { waitUntil: 'commit' });
  await expect(page.locator('#builder img')).toBeVisible();
  deliver();
  await page.waitForLoadState();
  // A transition announces itself on the next frame.
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  expect(await page.evaluate(() => document.documentElement.dataset.builderMoved ?? null)).toBeNull();
});

test('the default-open lesson builder animates its first and subsequent closes', async ({ page, siteUrl }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(siteUrl + 'how-it-works.html');
  const builder = page.locator('#builder');
  const summary = builder.locator('summary');
  const answer = builder.locator('[data-origin]');
  const height = () => builder.evaluate((el) => el.offsetHeight);
  await summary.scrollIntoViewIfNeeded();
  await answer.locator('img').evaluate(async (img) => { await img.decode(); await document.fonts.ready; });
  const expanded = await height();
  await builder.evaluate((el) => {
    const answer = el.lastElementChild;
    answer.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (target !== answer || propertyName !== 'opacity') return;
      const fade = answer.getAnimations().find((animation) => animation.transitionProperty === 'opacity');
      el.dataset[el.open ? 'openMs' : 'closeMs'] = fade.effect.getTiming().duration;
      if (!el.open) {
        el.dataset.closingHeight = el.offsetHeight;
        el.dataset.inertWhileClosing = answer.inert;
      }
    });
  });

  for (const close of [1, 2]) {
    await summary.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.locator('.questions > .actions').getByRole('link', { name: 'Talk to us', exact: true })).toBeFocused();
    await expect(builder).toHaveAttribute('data-close-ms', '150');
    await expect(builder).toHaveAttribute('data-inert-while-closing', 'true');
    await expect(answer).toBeHidden();
    await expect(answer).not.toHaveAttribute('inert', '');
    expect(Number(await builder.getAttribute('data-closing-height'))).toBeGreaterThan(await height());
    if (close === 2) break;
    await builder.evaluate((el) => {
      delete el.dataset.closeMs;
      delete el.dataset.closingHeight;
      delete el.dataset.inertWhileClosing;
    });
    await summary.press('Enter');
    await expect(builder).toHaveAttribute('data-open-ms', '250');
    await expect.poll(height).toBe(expanded);
  }
});

// The rest of the motion is feedback. Everything works the same without it.
for (const motion of ['no-preference', 'reduce']) {
  const moves = motion === 'no-preference';
  test.describe(moves ? 'with motion' : 'for people who ask for less motion', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: motion }));

    test(`a question opens and closes completely, ${moves ? 'easing between the two' : 'at once'}`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + 'how-it-works.html');
      const question = page.locator('#quote');
      const summary = question.locator('summary');
      const height = () => question.evaluate((el) => el.offsetHeight);
      const showsEverything = () => question.evaluate((el) => {
        const bottom = (part) => part.getBoundingClientRect().bottom;
        const answer = el.lastElementChild;
        return getComputedStyle(answer).opacity === '1' && bottom(el) > bottom(answer.lastElementChild);
      });
      // Check each moving part. A chevron alone used to pass even if the answer jumped.
      await question.evaluate((el) => el.addEventListener('transitionrun', ({ target, propertyName }) => {
        if (propertyName === 'transform') target.dataset.moved = 'yes';
      }));
      const moving = question.locator('.t-dropdown[data-moved], .t-icon[data-moved]');
      const closed = await height();
      await summary.press('Enter');
      await expect(question.locator('.fine')).toBeVisible();
      await expect.poll(showsEverything).toBe(true);
      await expect(summary.locator('[data-icon="b"]')).toHaveCSS('opacity', '1');
      await expect(moving).toHaveCount(moves ? 3 : 0);
      await moving.evaluateAll((parts) => parts.forEach((part) => { delete part.dataset.moved; }));
      await summary.press('Enter');
      await page.keyboard.press('Tab');
      await expect(page.locator('#profile summary')).toBeFocused();
      await expect(question.locator('.fine')).toBeHidden();
      await expect.poll(height).toBe(closed);
      await expect(summary.locator('[data-icon="a"]')).toHaveCSS('opacity', '1');
      await expect(moving).toHaveCount(moves ? 3 : 0);
    });

    test(`one page ${moves ? 'fades into' : 'replaces'} the next`, async ({ page, siteUrl }) => {
      // Ask the page being left. A busy browser can still skip the fade on the next one.
      await page.addInitScript(() => addEventListener('pageswap', (event) => sessionStorage.setItem('fades', Boolean(event.viewTransition))));
      await page.goto(siteUrl);
      await page.getByRole('link', { name: 'See a lesson' }).click();
      await expect(page).toHaveURL(siteUrl + 'how-it-works.html');
      expect(await page.evaluate(() => sessionStorage.getItem('fades'))).toBe(String(moves));
    });

    test(`a button ${moves ? 'gives' : 'holds still'} when it's pressed`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + 'research.html');
      const button = page.getByRole('main').getByRole('link', { name: 'Talk to us' });
      const width = () => button.evaluate((el) => el.getBoundingClientRect().width);
      const resting = await width();
      await button.hover();
      await page.mouse.down();
      await expect.poll(async () => (await width()) < resting).toBe(moves);
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await expect.poll(width).toBe(resting);
    });

    test(`the link arrow ${moves ? 'opens on hover' : 'stays still'} without shifting the link`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl);
      await page.evaluate(() => document.fonts.ready);
      const link = page.getByRole('link', { name: 'Talk to us about teaching' });
      const icon = link.locator('svg');
      const before = await icon.boundingBox();
      const width = (await link.boundingBox()).width;
      await link.hover();
      await expect.poll(async () => (await icon.boundingBox()).x - before.x).toBe(moves ? 2 : 0);
      expect((await link.boundingBox()).width).toBe(width);
      await page.mouse.move(0, 0);
      await expect.poll(async () => (await icon.boundingBox()).x).toBe(before.x);
    });

    test(`meeting times, role selection and validation respond ${moves ? 'with motion' : 'immediately'}`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + 'contact.html');
      await page.locator('form').evaluate((form) => {
        form.addEventListener('transitionrun', ({ target, propertyName }) => {
          if (['height', 'grid-template-rows', 'stroke-dashoffset', 'scale'].includes(propertyName)) target.dataset.moved = 'yes';
          if (target.matches('.t-error-msg') && propertyName === 'opacity') target.dataset.faded = 'yes';
        });
        form.addEventListener('animationstart', ({ target }) => {
          if (target.matches('.t-input')) target.dataset.shook = 'yes';
        });
      });
      const meeting = page.getByLabel('I’d like a meeting');
      await meeting.press('Space');
      await page.keyboard.press('Tab');
      await expect(page.locator('#times')).toBeFocused();
      await expect(page.locator('.t-check path')).toHaveCSS('stroke-dashoffset', '0px');
      await meeting.press('Space');
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('an educator')).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByLabel('an employer')).toBeChecked();
      await expect(page.locator('#times')).toBeHidden();
      await send(page);
      await expect(page.locator('#message')).toBeFocused();
      const error = page.locator('#message-error');
      await expect(error).toHaveText('Write a message first.');
      await expect(error).toHaveCSS('opacity', '1');
      await expect(error).toHaveCSS('transition-duration', moves ? '0.14s' : '0s');
      await expect(page.locator('#message-error[data-faded]')).toHaveCount(moves ? 1 : 0);
      await expect(page.locator('#when[data-moved], .t-check path[data-moved], .t-radio-dot[data-moved]')).toHaveCount(moves ? 3 : 0);
      await expect(page.locator('form [data-shook]')).toHaveCount(0);
    });
  });
}

test('forced colors keep the white logo, highlighted words and ticks visible', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    const pairs = await page.evaluate(() => {
      const style = (selector) => getComputedStyle(document.querySelector(selector));
      return [
        ['logo', 'rgb(255, 255, 255)', style('.logo img').backgroundColor],
        ['sample', style('.said mark').color, style('.said mark').backgroundColor],
        ['tick', style('.shows path').stroke, style('.shows circle').fill],
      ];
    });
    for (const [part, foreground, background] of pairs) {
      expect(background, part).not.toMatch(/^rgba\(.*, 0\)$/);
      expect(foreground, part).not.toBe(background);
    }
  }
});

test('the name is always bold, lowercase, and bolder than the words around it', async ({ page, siteUrl }) => {
  let total = 0;
  for (const file of sitePages) {
    await page.goto(siteUrl + file);
    // The app's own rule for what is the name, and what is an address like plato.courses.
    const result = await page.evaluate((pattern) => {
      const name = new RegExp(pattern, 'iu');
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const out = { total: 0, wrong: [] };
      while (walker.nextNode()) {
        const { textContent, parentElement } = walker.currentNode;
        if (!name.test(textContent) || parentElement.closest('script')) continue;
        out.total += 1;
        const weight = (el) => Number(getComputedStyle(el).fontWeight);
        const ok = textContent === 'plato' && weight(parentElement) >= 700 && weight(parentElement) > weight(parentElement.parentElement);
        if (!ok) out.wrong.push(parentElement.parentElement.textContent.trim().slice(0, 80));
      }
      return out;
    }, BRAND_RE.source);
    expect(result.wrong, file).toEqual([]);
    total += result.total;
  }
  expect(total).toBeGreaterThan(10);
});

test('audience links suggest an editable role, while general inquiries start blank', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  await page.getByRole('link', { name: 'Talk to us about teaching' }).click();
  await expect(page.getByLabel('an educator')).toBeChecked();
  await page.getByLabel('a learner').check();
  await expect(page.getByLabel('a learner')).toBeChecked();
  await page.getByRole('link', { name: 'plato home' }).click();
  await page.goBack();
  await expect(page.getByLabel('a learner')).toBeChecked();
  await page.getByRole('link', { name: 'plato home' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Talk to us' }).click();
  await expect(page.locator('input[name="role"]:checked')).toHaveCount(0);
});

test('the employer link sets the role, and validation goes to the first missing field', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  await page.getByRole('link', { name: 'Talk to us about your team' }).click();
  await expect(page.getByLabel('an employer')).toBeChecked();
  await send(page);
  await expect(page.getByLabel('What would you like to use plato for?')).toBeFocused();
  await expect(page.getByText('Write a message first.')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Email').fill('avery@example.com');
  await expect(page.getByLabel('Email')).not.toHaveAttribute('aria-invalid');
});

test.describe('the form', () => {
  const question = (page) => page.getByLabel('What would you like to use plato for?');
  const status = (page) => page.locator('.contact-form').getByRole('status');
  const connect = (page) => page.locator('.contact-form').evaluate((form, inbox) => { form.setAttribute('action', inbox); }, INBOX);
  const answer = (code) => (route) => route.fulfill({ status: code, headers: { 'access-control-allow-origin': '*' }, json: {} });

  test.beforeEach(({ page, siteUrl }) => page.goto(siteUrl + 'contact.html'));

  test('a reload and the header’s own link keep the message, and only the message, until it’s sent', async ({ page }) => {
    const [text, edited] = ['Safety talks for new crew leads.', 'One more thing.'];
    await fillIn(page);
    await page.reload();
    await expect(question(page)).toHaveValue(text);
    await page.evaluate(() => { window.samePage = true; });
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Talk to us' }).click();
    await page.waitForFunction(() => !window.samePage);
    await expect(question(page)).toHaveValue(text);
    expect(await page.evaluate(() => [...Object.values(sessionStorage), ...Object.values(localStorage)])).toEqual([text]);

    // Something written while the message was sending hasn't been sent.
    const inbox = Promise.withResolvers();
    await page.route(INBOX, async (route) => { await inbox.promise; await answer(200)(route); });
    await connect(page);
    await fillIn(page);
    await send(page);
    await question(page).fill(edited);
    inbox.resolve();
    await expect(status(page)).toContainText('Your later edits are still here');
    await page.reload();
    await expect(question(page)).toHaveValue(edited);

    await connect(page);
    await fillIn(page);
    await send(page);
    await expect(status(page)).toHaveText('Sent. Thank you for writing to us.');
    await page.reload();
    await expect(question(page)).toHaveValue('');
  });

  test('works in a browser that blocks storage', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } }));
    await page.reload();
    await fillIn(page);
    await send(page);
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks/);
    expect(errors).toEqual([]);
  });

  test('without an answer from the inbox, it offers the message back and doesn’t say it wasn’t sent', async ({ page }) => {
    await page.clock.install();
    await page.reload();
    await connect(page);
    await fillIn(page);
    // An inbox that never answers, and then a connection that drops.
    for (const failure of [() => {}, (route) => route.abort('connectionreset')]) {
      await page.route(INBOX, failure);
      await send(page);
      await page.clock.runFor(15_000);
      await expect(status(page)).toHaveText(/^We couldn’t confirm that your message was sent\. You can email it to /);
      await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks/);
      await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();
      await page.unroute(INBOX);
    }
  });

  test('turning the phone keeps the whole unsent message showing', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await fillIn(page);
    await question(page).fill('Safety talks for new crew leads. '.repeat(12));
    await send(page);
    const cutOff = () => page.getByLabel('Your message').evaluate((copy) => copy.scrollHeight - copy.clientHeight);
    expect(await cutOff()).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(cutOff).toBe(0);
    // Resizing without crossing portrait and landscape rewraps it too.
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.setViewportSize({ width: 995, height: 600 });
    await expect.poll(cutOff).toBe(0);
  });

  test('a missing role is marked like every other missing answer', async ({ page }) => {
    const border = (field) => field.evaluate((el) => getComputedStyle(el).borderTopColor);
    await send(page);
    const missing = await border(page.getByLabel('Email'));
    for (const choice of await page.locator('.choices label').all()) expect(await border(choice)).toBe(missing);
    await page.getByLabel('an employer').check();
    for (const choice of await page.locator('.choices label').all()) expect(await border(choice)).not.toBe(missing);
  });

  test('sending with something missing shows that question with its label and its error', async ({ page }) => {
    // About what's left of a phone's screen once its keyboard is open.
    await page.setViewportSize({ width: 390, height: 420 });
    const answers = [
      ['#message', (field) => field.fill('Safety talks')],
      ['[name=role]', (field) => field.first().check()],
      ['#name', (field) => field.fill('Avery Stone')],
      ['#email', (field) => field.fill('avery@example.com')],
    ];
    for (const [selector, answer] of answers) {
      await send(page);
      const field = page.locator(selector);
      await expect(field.first()).toBeFocused();
      await expect(page.locator('.field').filter({ has: field })).toBeInViewport({ ratio: 1 });
      await answer(field);
    }
  });

  test('tabbing to a field shows its label and its error too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 420 });
    await send(page);
    for (const id of ['message', 'name', 'email']) {
      for (const edge of ['top', 'bottom']) {
        const field = page.locator(`#${id}`);
        await field.evaluate((el, at) => {
          // Start on the control after the field, with a sliver of the field showing at one edge of the screen.
          const controls = [...el.form.querySelectorAll('input:not([type=radio]), textarea, button')].filter((control) => control.checkVisibility({ visibilityProperty: true }));
          controls[controls.indexOf(el) + 1].focus({ preventScroll: true });
          const box = el.getBoundingClientRect();
          scrollBy({ top: at === 'top' ? box.bottom - 8 : box.top - innerHeight + 8, behavior: 'instant' });
        }, edge);
        await page.keyboard.press('Shift+Tab');
        await expect(field).toBeFocused();
        const visible = () => field.evaluate((el) => {
          const inView = (part) => part.getBoundingClientRect().top >= 0 && part.getBoundingClientRect().bottom <= innerHeight;
          return { label: inView(el.labels[0]), error: inView(document.getElementById(`${el.id}-error`)) };
        });
        await expect.poll(visible, `${id}, from the ${edge}`).toEqual({ label: true, error: true });
      }
    }
  });

  test('the message box grows with a long message, up to a point', async ({ page }) => {
    const message = page.getByLabel('What would you like to use plato for?');
    const box = () => message.evaluate((el) => ({ height: el.offsetHeight, hidden: el.scrollHeight - el.clientHeight }));
    const empty = await box();
    await message.fill('One line.');
    expect(await box()).toEqual(empty);
    await message.fill('A line.\n'.repeat(7));
    const longer = await box();
    expect(longer.height).toBeGreaterThan(empty.height);
    expect(longer.hidden).toBe(0);
    await message.fill('A line.\n'.repeat(60));
    expect((await box()).height).toBeLessThan(420);
  });

  test('its buttons fill the width on a phone', async ({ page }) => {
    await fillIn(page);
    await send(page);
    for (const [width, fills] of [[390, true], [1280, false]]) {
      await page.setViewportSize({ width, height: 844 });
      const form = await page.locator('.contact-form').boundingBox();
      for (const button of await page.locator('.contact-form .button').all()) {
        expect((await button.boundingBox()).width === form.width, `${await button.textContent()}, ${width}`).toBe(fills);
      }
    }
  });

  test('Back restores meeting times with the checkbox, and opting out excludes them', async ({ page }) => {
    await fillIn(page);
    const meeting = page.getByLabel('I’d like a meeting');
    const times = page.getByLabel('Days and times that suit you');
    await meeting.check();
    await times.fill('Monday at 11');
    await page.getByRole('link', { name: 'Research' }).click();
    await page.goBack();
    await expect(meeting).toBeChecked();
    await expect(times).toBeVisible();
    await expect(times).toHaveValue('Monday at 11');
    await meeting.uncheck();
    await expect(times).toBeHidden();
    const keys = await page.locator('form').evaluate((form) => [...new FormData(form).keys()]);
    for (const key of ['meeting', 'times', 'time_zone']) expect(keys).not.toContain(key);
    await send(page);
    await expect(page.getByLabel('Your message')).toBeVisible();
    await expect(page.getByLabel('Your message')).not.toHaveValue(/Monday|meeting/);
  });

  test('says nothing was sent while it has no inbox, and hands the message back', async ({ page }) => {
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await page.getByLabel('Days and times that suit you').fill('Tuesday after 2');
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('Nothing has been sent');
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks[\s\S]+Avery Stone, avery@example\.com[\s\S]+an educator[\s\S]+Tuesday after 2/);
    await expect(page.getByRole('link', { name: 'Open in your email app' })).toHaveAttribute('href', /^mailto:.+Safety%20talks/);
    await page.getByLabel('I’d like a meeting').uncheck();
    await page.getByLabel('an employer').check();
    await expect(page.getByLabel('Your message')).toHaveValue(/an employer/);
    await expect(page.getByLabel('Your message')).not.toHaveValue(/Tuesday|meeting/);
    await expect(page.locator('[data-mail]')).not.toHaveAttribute('href', /Tuesday|meeting/);
  });

  test('the recovery panel confirms copying only when the clipboard accepts the message', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async () => { if (!window.allowCopy) throw new Error('Blocked'); },
      } });
    });
    await fillIn(page);
    await send(page);
    await expect(page.locator('.unsent')).toHaveCSS('opacity', '1');
    const button = page.getByRole('button', { name: 'Copy message' });
    const status = page.getByRole('status');
    await button.click();
    await expect(status).toContainText('blocked copying');
    await expect(page.getByLabel('Your message')).toBeFocused();
    await expect(button.locator('.t-copy-check')).toHaveCSS('opacity', '0');
    await page.evaluate(() => { window.allowCopy = true; });
    await button.click();
    await expect(status).toContainText('Copied. Nothing has been sent');
    await expect(button).toBeFocused();
    await expect(button.locator('.t-copy-check')).toHaveCSS('opacity', '1');
    // Stretch the return transition so the preference changes while it's active.
    await button.evaluate((el) => el.style.setProperty('--copy-dur', '10000ms'));
    await page.getByLabel('Organization').fill('Example School');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(button.locator('.t-copy-icon')).toHaveCSS('opacity', '1');
    await expect(status).not.toContainText('Copied.');
  });

  test('a slow send keeps its width, confirms success and preserves edits made while waiting', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const response = Promise.withResolvers();
    await page.route(INBOX, async (route) => {
      await response.promise;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: {} });
    });
    await page.locator('form').evaluate((form, inbox) => { form.action = inbox; }, INBOX);
    await fillIn(page);
    const button = page.getByRole('button', { name: 'Send message' });
    const width = () => button.evaluate((el) => el.offsetWidth);
    const idle = await width();
    await button.click();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expect(button.locator('.t-loading-btn-spin')).toHaveCSS('opacity', '1');
    expect(await width()).toBe(idle);
    await page.locator('#message').fill('An edit after clicking Send.');
    response.resolve();
    await expect(button.locator('.t-loading-btn-done')).toHaveCSS('opacity', '1');
    await expect(button).toBeEnabled();
    await expect(page.locator('#message')).toHaveValue('An edit after clicking Send.');
    await expect(page.getByRole('status')).toContainText('Your later edits are still here and haven’t been sent.');
    expect(await width()).toBe(idle);
    await expect(button).toHaveAttribute('data-state', 'idle');
  });

  test('after sending a long message on a phone, the notice and both recovery buttons are in view', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await fillIn(page);
    await page.getByLabel('What would you like to use plato for?').fill('Safety talks for new crew leads. '.repeat(12));
    await send(page);
    const status = page.locator('.contact-form').getByRole('status');
    const mail = page.getByRole('link', { name: 'Open in your email app' });
    const copyButton = page.getByRole('button', { name: 'Copy message' });
    await expect(status).toContainText('Nothing has been sent');
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(mail).toBeInViewport({ ratio: 1 });
    await expect(copyButton).toBeInViewport({ ratio: 1 });

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
    });
    await copyButton.click();
    await expect(status).toContainText('Copied.');
    await expect(status).toContainText('Nothing has been sent');
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(mail).toBeInViewport({ ratio: 1 });
    await expect(copyButton).toBeInViewport({ ratio: 1 });
  });

  test('a sent message is in view even when the button sat near the bottom of a phone screen', async ({ page }) => {
    await page.route(INBOX, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: {} }));
    await page.locator('.contact-form').evaluate((form, inbox) => { form.setAttribute('action', inbox); }, INBOX);
    await page.setViewportSize({ width: 390, height: 664 });
    await fillIn(page);
    await page.getByRole('button', { name: 'Send message' }).evaluate((button) => {
      const box = button.getBoundingClientRect();
      scrollBy(0, box.bottom - innerHeight + 60);
    });
    await send(page);
    const status = page.locator('.contact-form').getByRole('status');
    await expect(status).toHaveText('Sent. Thank you for writing to us.');
    await expect(status).toBeInViewport({ ratio: 1 });
  });

  test('a pasted long link doesn’t widen the page on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const message = page.getByLabel('What would you like to use plato for?');
    const before = await message.evaluate((el) => el.offsetHeight);
    await message.fill(`https://docs.google.com/document/d/${'a'.repeat(120)}/edit`);
    expect(await message.evaluate((el) => el.offsetHeight)).toBeGreaterThan(before);
    for (const width of [320, 390, 430, 750, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
    }
  });

  test('sends to the address in its action, and keeps the message if that fails', async ({ page }) => {
    const sent = [];
    let status = 500;
    await page.route(INBOX, (route) => {
      sent.push(route.request().postData());
      return route.fulfill({ status, headers: { 'access-control-allow-origin': '*' }, json: {} });
    });
    await page.locator('.contact-form').evaluate((form, inbox) => { form.setAttribute('action', inbox); }, INBOX);
    await page.locator('#contact-email').evaluate((link) => {
      link.href = 'mailto:team@example.org';
      link.textContent = 'team@example.org';
    });
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('didn’t send');
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('team@example.org');
    await expect(page.locator('[data-mail]')).toHaveAttribute('href', /^mailto:team@example\.org\?/);
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks/);

    const revised = 'A workshop for teachers & crew leads?';
    const message = page.getByLabel('What would you like to use plato for?');
    await message.fill(revised);
    await expect(message).toBeFocused();
    await expect(page.getByLabel('Your message')).toHaveValue(/^A workshop/);
    const mail = new URL(await page.locator('[data-mail]').getAttribute('href'));
    expect(mail.searchParams.get('body')).toEqual(await page.getByLabel('Your message').inputValue());
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => { window.copied = text; } },
      });
    });
    await page.getByRole('button', { name: 'Copy message' }).click();
    expect(await page.evaluate(() => window.copied)).toEqual(mail.searchParams.get('body'));
    await expect(page.locator('.contact-form').getByRole('status')).toHaveText(/^Copied\. Your message didn’t send\./);
    await page.getByLabel('Organization').fill('Example School');
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('didn’t send');
    await expect(page.getByLabel('Your message')).toHaveValue(/Example School/);
    expect(sent).toHaveLength(1);

    status = 200;
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toHaveText('Sent, with your request for a meeting. Thank you for writing to us.');
    await expect(page.getByLabel('Name')).toHaveValue('');
    await fillIn(page);
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toHaveText('Sent. Thank you for writing to us.');
    expect(sent).toHaveLength(3);
    expect(sent[1]).toContain('time_zone');
    expect(sent[2]).not.toContain('time_zone');
    for (const value of [revised, 'an educator', 'Avery Stone', 'avery@example.com']) expect(sent[1]).toContain(value);
  });
});
