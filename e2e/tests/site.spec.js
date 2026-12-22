import { expect } from '@playwright/test';
import { test, sitePages } from '../website.js';
import { expectAccessible } from '../helpers.js';

const INBOX = 'https://inbox.example/plato';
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

// On a phone each note follows the screen it explains. On a desktop all four
// follow one screen. Both ways, the numbers on the screens match the notes.
const phoneOrder = ['screen 1', 'note 1', 'screen 2', 'screen 3', 'note 2', 'note 3', 'screen 4', 'note 4'];
const desktopOrder = ['screen 1', 'screen 2', 'screen 3', 'screen 4', 'note 1', 'note 2', 'note 3', 'note 4'];
for (const [width, order] of [[390, phoneOrder], [700, phoneOrder], [768, desktopOrder], [1280, desktopOrder]]) {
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
  });
}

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
  test(`${file}: reflows at 320 px, including expanded content`, async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(siteUrl + file);
    await page.locator('details').evaluateAll((panels) => panels.forEach((panel) => { panel.open = true; }));
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });

  test(`${file}: loads nothing from anywhere else, and nothing is missing`, async ({ page, siteUrl }) => {
    const elsewhere = [];
    const missing = [];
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
  });
}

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

test('the lines that close a list start where its text starts', async ({ page, siteUrl }) => {
  for (const file of ['research.html', 'open-source.html']) {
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
  /** The state of each highlight and tick that hasn't finished playing. */
  const unfinished = (sample) => sample.evaluate((el) => el.getAnimations({ subtree: true }).map((part) => part.playState));
  /** Whether every highlight is full and every tick shows. */
  const marked = (sample) => sample.evaluate((el) => [...el.querySelectorAll('mark')].every((mark) => getComputedStyle(mark).backgroundSize === '100% 100%')
    && [...el.querySelectorAll('svg')].every((tick) => getComputedStyle(tick).opacity === '1'));

  test.describe('with motion', () => {
    // The rest of the suite asks for reduced motion.
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));

    test('waits on a phone until the sample is on the screen', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      await expect.poll(() => unfinished(homepage(page))).toEqual(Array(6).fill('paused'));
      await page.mouse.wheel(0, 400);
      await expect.poll(() => unfinished(homepage(page))).toEqual([]);
      expect(await marked(homepage(page))).toBe(true);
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
      await expect.poll(() => unfinished(homepage(page))).toEqual([]);
    });

    test('prints with the words marked, however far down the reader got', async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(siteUrl);
      await expect.poll(() => unfinished(homepage(page))).toEqual(Array(6).fill('paused'));
      await page.emulateMedia({ media: 'print', reducedMotion: 'no-preference' });
      expect(await marked(homepage(page))).toBe(true);
    });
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

// The rest of the motion is feedback. Everything works the same without it.
for (const motion of ['no-preference', 'reduce']) {
  const moves = motion === 'no-preference';
  test.describe(moves ? 'with motion' : 'for people who ask for less motion', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: motion }));

    test(`a question opens and closes completely, ${moves ? 'easing between the two' : 'at once'}`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + 'how-it-works.html');
      const question = page.locator('#quote');
      const height = () => question.evaluate((el) => el.offsetHeight);
      const showsEverything = () => question.evaluate((el) => {
        const bottom = (part) => part.getBoundingClientRect().bottom;
        return getComputedStyle(el, '::details-content').opacity === '1' && bottom(el) > bottom(el.lastElementChild);
      });
      await question.evaluate((el) => el.addEventListener('transitionrun', () => { el.dataset.eased = 'yes'; }));
      const closed = await height();
      await question.locator('summary').press('Enter');
      await expect(question.locator('.fine')).toBeVisible();
      await expect.poll(showsEverything).toBe(true);
      await question.locator('summary').press('Enter');
      await expect(question.locator('.fine')).toBeHidden();
      await expect.poll(height).toBe(closed);
      expect(await question.getAttribute('data-eased')).toBe(moves ? 'yes' : null);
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
        ['tick', style('#tick path').stroke, style('.shows').color],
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
    const result = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const out = { total: 0, wrong: [] };
      while (walker.nextNode()) {
        const { textContent, parentElement } = walker.currentNode;
        if (!/\bplato\b/i.test(textContent) || parentElement.closest('script')) continue;
        out.total += 1;
        const weight = (el) => Number(getComputedStyle(el).fontWeight);
        const ok = textContent === 'plato' && weight(parentElement) >= 700 && weight(parentElement) > weight(parentElement.parentElement);
        if (!ok) out.wrong.push(parentElement.parentElement.textContent.trim().slice(0, 80));
      }
      return out;
    });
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
  test.beforeEach(({ page, siteUrl }) => page.goto(siteUrl + 'contact.html'));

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

  test('moving to a field shows its label and its error too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 420 });
    await send(page);
    for (const id of ['message', 'name', 'email']) {
      for (const edge of ['top', 'bottom']) {
        const { label, error } = await page.locator(`#${id}`).evaluate((field, at) => {
          // Start with a sliver of the field showing at one edge of the screen.
          document.activeElement.blur();
          const box = field.getBoundingClientRect();
          scrollBy(0, at === 'top' ? box.bottom - 8 : box.top - innerHeight + 8);
          field.focus();
          const place = (el) => [el.getBoundingClientRect().top >= 0, el.getBoundingClientRect().bottom <= innerHeight];
          return { label: place(field.labels[0]), error: place(document.getElementById(`${field.id}-error`)) };
        }, edge);
        expect({ label, error }, `${id}, from the ${edge}`).toEqual({ label: [true, true], error: [true, true] });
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
    await expect(page.locator('.contact-form').getByRole('status')).toHaveText('Copied.');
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
