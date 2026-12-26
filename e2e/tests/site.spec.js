import { expect } from '@playwright/test';
import { BRAND_RE } from '../../client/src/lib/brand.js';
import { test, sitePages, INBOX } from '../website.js';
import { expectAccessible } from '../helpers.js';

const question = (page) => page.getByLabel('How can we help?');
const submit = (page) => page.locator('.contact-form button[type=submit]');
const send = (page) => submit(page).click();
const feedbackLink = (page) => page.getByRole('link', { name: 'See the coach’s feedback', exact: true });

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
  await question(page).fill('Safety talks for new crew leads.');
  await page.getByLabel('an educator').check();
  await page.getByLabel('Name').fill('Avery Stone');
  await page.getByLabel('Email').fill('avery@example.com');
}

// a11y.spec.js covers every page on first load. Also check the content a
// visitor uncovers by using the lesson page and the form.
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`the homepage draft leads to its feedback on a ${name}`, async ({ page, siteUrl }) => {
    await page.setViewportSize(viewport);
    await page.goto(siteUrl);
    const proof = page.locator('.proof');
    const draft = proof.getByRole('img');
    await expect(draft).toHaveAttribute('src', 'assets/replay/first-draft.png');
    await expect(proof).toContainText('Asking a designer for advice');
    await expect(proof).toContainText('1 / 5');
    await expect(page.locator('.hero a')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Talk to us' })).toHaveAttribute('href', 'contact.html');
    const src = await draft.getAttribute('src');
    await feedbackLink(page).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html#feedback');
    const lesson = page.locator('#lesson');
    await expect(lesson.locator('h1')).toHaveText('Asking a designer for advice');
    await expect(lesson.locator('.counter')).toHaveText('2 / 5');
    await expect(lesson.locator('#feedback h2')).toBeInViewport();
    await expect(lesson.locator('.controls')).toBeInViewport({ ratio: 1 });
    await lesson.getByRole('button', { name: 'Previous slide' }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html#draft');
    await expect(lesson.locator('.counter')).toHaveText('1 / 5');
    await expect(lesson.getByRole('img')).toHaveAttribute('src', src);
    await page.goBack();
    await expect(page).toHaveURL(siteUrl);
  });

  test(`lesson details open by keyboard and are accessible on a ${name}`, async ({ page, siteUrl }) => {
    await page.setViewportSize(viewport);
    await page.goto(siteUrl);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'How it works' }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html');
    const lesson = page.locator('#lesson');
    await expect(lesson.locator('.counter')).toHaveText('1 / 5');
    await expect(lesson.getByRole('heading', { level: 2 })).toHaveText('Would you know how to reply?');
    await lesson.getByRole('button', { name: 'Next slide' }).press('End');
    await expect(lesson.getByRole('heading', { level: 2 })).toHaveText('Two goals met.');
    for (const id of ['quote', 'profile', 'builder']) {
      const details = page.locator(`#${id}`);
      const summary = details.locator('summary');
      await expect(summary.getByRole('heading', { level: 2 })).toBeVisible();
      await expect(details).not.toHaveAttribute('open');
      await summary.press('Enter');
      await expect(details).toHaveAttribute('open', '');
    }
    await expect(page.locator('#builder img')).toBeVisible();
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

test('the lesson lets visitors step through, jump, and use arrow keys only inside the replay', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(siteUrl + 'how-it-works.html');
  await page.evaluate(() => document.fonts.ready);
  const lesson = page.locator('#lesson');
  const steps = lesson.locator('.steps button');
  const next = lesson.getByRole('button', { name: 'Next slide' });
  const previous = lesson.getByRole('button', { name: 'Previous slide' });
  const at = async (index) => {
    await expect(lesson.locator('.slide:visible')).toHaveCount(1);
    await expect(lesson.locator('.slide').nth(index)).toBeVisible();
    await expect(steps.nth(index)).toHaveAttribute('aria-current', 'step');
    await expect(lesson.locator('.steps [aria-current=step]')).toHaveCount(1);
    await expect(lesson.locator('.counter')).toHaveText(`${index + 1} / 5`);
  };
  await expect(steps).toHaveCount(5);
  await at(0);
  const controlTop = () => next.evaluate((button) => button.getBoundingClientRect().top + window.scrollY);
  const firstTop = await controlTop();
  await expect(previous).toBeDisabled();
  await next.click();
  await at(1);
  await steps.nth(3).click();
  await at(3);
  await previous.click();
  await at(2);
  await next.press('ArrowLeft');
  await at(1);
  await page.keyboard.press('ArrowRight');
  await at(2);
  await page.keyboard.press('End');
  await at(4);
  expect(Math.abs(await controlTop() - firstTop)).toBeLessThanOrEqual(1);
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await expect(lesson.getByRole('status')).toHaveText('Slide 5 of 5. Two goals met.');
  await page.keyboard.press('ArrowRight');
  await at(4);
  await page.locator('#quote summary').press('Home');
  await at(4);
  await previous.press('Home');
  await at(0);
  await expect(lesson.getByRole('heading', { level: 2 })).toHaveText('Would you know how to reply?');
  await page.emulateMedia({ media: 'print' });
  await expect(lesson.locator('.slide:visible')).toHaveCount(5);
  await expect(lesson.locator('button:visible')).toHaveCount(0);
});

test('swiping moves between slides without taking over vertical scrolling', async ({ page, siteUrl, browserName }) => {
  test.skip(browserName !== 'chromium', 'Use native touch events through CDP.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(siteUrl + 'how-it-works.html');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const sendTouch = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  const swipe = async (dx, dy) => {
    const image = page.locator('#lesson .slide:visible img');
    await image.evaluate((img) => img.scrollIntoView({ block: 'center' }));
    const before = await page.evaluate(() => scrollY);
    const { x, y, width, height } = await image.boundingBox();
    const start = { x: x + width / 2, y: y + height / 2 };
    await sendTouch('touchStart', [start]);
    await sendTouch('touchMove', [{ x: start.x + dx, y: start.y + dy }]);
    await sendTouch('touchEnd', []);
    return before;
  };
  const slides = page.locator('#lesson .slide');
  await swipe(-120, 10);
  await expect(slides.nth(1)).toBeVisible();
  await swipe(120, 0);
  await expect(slides.first()).toBeVisible();
  const before = await swipe(20, -150);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
  await expect(slides.first()).toBeVisible();
});

test('every slide fits narrow displays and phone screenshots stay readable in either orientation', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'how-it-works.html');
  await page.locator('#builder summary').press('Enter');
  const steps = page.locator('#lesson .steps button');
  const image = page.locator('#lesson .slide:visible img');
  await expect(steps).toHaveCount(5);
  for (const width of [195, 320, 360, 390, 440, 568, 667, 780, 844, 956]) {
    await page.setViewportSize({ width, height: 800 });
    for (const step of await steps.all()) {
      await step.click();
      await image.evaluate((img) => img.decode());
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width < 360) continue;
      // The captures have 2 image pixels per CSS pixel, and at least 14 px type.
      const size = await image.evaluate((img) => 14 * img.getBoundingClientRect().width / (img.naturalWidth / 2));
      expect(size, `at ${width} px`).toBeGreaterThanOrEqual(11);
    }
    if (width < 360) continue;
    const editor = page.locator('#builder img');
    await editor.evaluate((img) => img.decode());
    // The editor was captured at a CSS width of 382 px.
    expect(14 * (await editor.boundingBox()).width / 382, `at ${width} px`).toBeGreaterThanOrEqual(11);
  }
});

test('the educator link opens the lesson builder on arrival', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  await page.getByRole('link', { name: /lesson builder/i }).click();
  await expect(page).toHaveURL(siteUrl + 'how-it-works.html#builder');
  await expect(page.locator('#builder')).toHaveAttribute('open', '');
  await expect(page.locator('#builder img')).toBeInViewport();
});

test('research is accessible with every study expanded', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(siteUrl + 'research.html');
  for (const summary of await page.locator('#research summary').all()) await summary.press('Enter');
  await expect(page.locator('a[href^="https://doi.org/"]:visible')).toHaveCount(6);
  await expectAccessible(page, { label: 'research with studies expanded' });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the homepage still leads to the coach’s feedback within the full lesson', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(siteUrl);
    await feedbackLink(page).press('Enter');
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html#feedback');
    const slides = page.locator('#lesson .slide:visible');
    await expect(slides).toHaveCount(5);
    await expect(slides.nth(1)).toHaveAttribute('id', 'feedback');
    await expect(slides.nth(1).locator('h2')).toBeInViewport();
  });

  test('the replay reads in order and the builder link reaches its disclosure', async ({ page, siteUrl }) => {
    await page.goto(siteUrl);
    await page.getByRole('link', { name: /lesson builder/i }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html#builder');
    const slides = page.locator('#lesson .slide:visible');
    await expect(slides).toHaveCount(5);
    await expect(slides.first().locator('h2')).toHaveText('Would you know how to reply?');
    await expect(slides.last().locator('h2')).toHaveText('Two goals met.');
    await expect(slides.locator('img:visible')).toHaveCount(5);
    await expect(page.locator('#lesson button:visible')).toHaveCount(0);
    const builder = page.locator('#builder summary');
    await expect(builder).toBeInViewport();
    await builder.press('Enter');
    await expect(page.locator('#builder img')).toBeVisible();
    await expect(builder.locator('[data-icon="b"]')).toHaveCSS('opacity', '1');
    await builder.press('Space');
    await expect(builder.locator('[data-icon="b"]')).toHaveCSS('opacity', '0');
    await expect(builder.locator('[data-icon="a"]')).toHaveCSS('opacity', '1');
    await builder.press('Enter');
    await expect(page.locator('#builder img')).toBeVisible();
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
    await page.getByRole('button', { name: 'Prepare email' }).click({ noWaitAfter: true });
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

  test('research keeps the scope visible and the six studies available by keyboard', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(siteUrl + 'research.html');
    await expect(page.getByText(/None of them tested plato itself/)).toBeVisible();
    const studies = page.locator('a[href^="https://doi.org/"]:visible');
    await expect(studies).toHaveCount(0);
    const sections = page.locator('#research details');
    await expect(sections).toHaveCount(4);
    for (const section of await sections.all()) {
      await section.locator('summary').press('Enter');
      await expect(section.locator('a').first()).toBeVisible();
    }
    await expect(studies).toHaveCount(6);
  });

  for (const [file, ids] of Object.entries({
    'open-source.html': ['source', 'data', 'trace'],
    'ai-leaders-privacy.html': ['collection', 'ai', 'access', 'choices'],
  })) {
    test(`${file} jump links put keyboard focus at the relevant disclosure`, async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(siteUrl + file);
      const jumps = page.getByRole('navigation', { name: 'On this page' });
      for (const id of ids) {
        const link = jumps.locator(`a[href="#${id}"]`);
        const name = await link.innerText();
        await link.press('Enter');
        await expect(page).toHaveURL(siteUrl + `${file}#${id}`);
        const disclosure = page.locator(`#${id}`);
        await expect(disclosure).toBeFocused();
        await expect(disclosure.getByRole('heading', { name, exact: true })).toBeInViewport();
      }
    });
  }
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

test('keyboard focus follows the visible rows of the shared header', async ({ page, siteUrl }) => {
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(siteUrl + 'open-source.html');
    await page.evaluate(() => document.fonts.ready);
    const visualOrder = await nav.getByRole('link').evaluateAll((links) => links.map((link) => {
      const { x, y, height } = link.getBoundingClientRect();
      return { href: link.getAttribute('href'), x, center: y + height / 2 };
    }).sort((a, b) => Math.abs(a.center - b.center) < 4 ? a.x - b.x : a.center - b.center)
      .map(({ href }) => href));
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    for (const href of visualOrder) {
      await page.keyboard.press('Tab');
      await expect(nav.locator(`a[href="${href}"]`), `at ${width} px`).toBeFocused();
    }
  }
});

test('Open source links receive visible focus in a short desktop window', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 1440, height: 480 });
  await page.goto(siteUrl + 'open-source.html');
  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  for (const link of await page.getByRole('main').getByRole('link').all()) {
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
});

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

test('the AI Leaders addresses and stacked table fit at 200% text', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'ai-leaders-privacy.html');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('columnheader')).toHaveCount(3);
    const addresses = page.locator('main a[href^="mailto:"]');
    await expect(addresses.first()).toBeVisible();
    expect(await addresses.evaluateAll((links) => links.every(({ parentElement }) =>
      parentElement.scrollWidth <= parentElement.clientWidth + 1))).toBe(true);
    // The visually hidden table header can still widen the document.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('the AI Leaders services table fits its column as text and screen width change', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'ai-leaders-privacy.html');
  const table = page.getByRole('table');
  const address = table.getByRole('link', { name: 'help@ai-leaders.org' });
  for (const scale of ['100%', '200%']) {
    await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, scale);
    for (const width of [767, 768, 820, 1024, 1280, 1440, 1600, 1920, 2560]) {
      await page.setViewportSize({ width, height: 860 });
      await page.evaluate(() => document.fonts.ready);
      const layout = await table.evaluate((el) => ({
        spill: el.getBoundingClientRect().right - el.parentElement.getBoundingClientRect().right,
        pageWidth: document.documentElement.scrollWidth,
        stacked: getComputedStyle(el).display === 'block',
        labels: [...el.querySelectorAll('tbody tr:first-child td')].map((cell) => getComputedStyle(cell, '::before').content),
      }));
      const state = `${width}px at ${scale}`;
      expect(layout.spill, state).toBeLessThanOrEqual(1);
      expect(layout.pageWidth, state).toBe(width);
      if (width === 767) expect(layout.stacked).toBe(true);
      if (width === 2560 || (width === 1280 && scale === '100%')) expect(layout.stacked).toBe(false);
      expect(layout.labels[0].includes('What it does'), state).toBe(layout.stacked);
      expect(layout.labels[1].includes('What it receives'), state).toBe(layout.stacked);
      await expect(table.getByRole('columnheader')).toHaveCount(3);
      await address.focus();
      await expect(address).toBeInViewport({ ratio: 1 });
      await address.blur();
    }
  }
});

test('resizing keeps the focused policy link and its outline in view without refocusing', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 767, height: 860 });
  await page.goto(siteUrl + 'ai-leaders-privacy.html');
  await page.evaluate(() => document.fonts.ready);
  const link = page.getByRole('table').getByRole('link');
  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  const links = page.getByRole('main').getByRole('link');
  const tableLinkIndex = await links.evaluateAll((all) => all.findIndex((el) => el.closest('table')));
  for (let i = 0; i <= tableLinkIndex; i++) await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const outlineFits = () => link.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    return el.matches(':focus-visible') && ring > 0 && rect.top >= ring && rect.bottom + ring <= innerHeight;
  });
  await expect.poll(outlineFits).toBe(true);
  await link.evaluate((el) => el.addEventListener('blur', () => { el.dataset.blurred = 'yes'; }));
  for (const [width, height] of [[768, 860], [768, 380], [767, 860]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(outlineFits).toBe(true);
  }
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await expect.poll(outlineFits).toBe(true);
  for (const width of [768, 1024, 768]) {
    await page.setViewportSize({ width, height: 860 });
    await expect.poll(outlineFits).toBe(true);
  }
  await expect(link).not.toHaveAttribute('data-blurred');
  await page.keyboard.press('Tab');
  await expect(links.nth(tableLinkIndex + 1)).toBeFocused();
});

test('resizing leaves a keyboard user who scrolled away from a focused link in place', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 767, height: 860 });
  await page.goto(siteUrl + 'ai-leaders-privacy.html');
  const link = page.getByRole('table').getByRole('link');
  await link.focus();
  await expect(link).toBeInViewport();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(link).not.toBeInViewport();
  await page.setViewportSize({ width: 768, height: 860 });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(link).toBeFocused();
  await expect(link).not.toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the teaching link stays clear of the lesson images when resized at 200% text', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 430, height: 740 });
  await page.goto(siteUrl + 'how-it-works.html');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#builder summary').press('Enter');
  await page.locator('#builder summary').press('Tab');
  const link = page.getByRole('link', { name: 'Talk to us about teaching' });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport({ ratio: 1 });
  for (const width of [768, 991, 1024]) {
    await page.setViewportSize({ width, height: 860 });
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const box = await link.boundingBox();
    const image = await page.locator('#builder img').boundingBox();
    expect(box.x + box.width + 6).toBeLessThanOrEqual(image.x);
  }
});

test('the homepage draft and its feedback link fit the smallest phones', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  await page.evaluate(() => document.fonts.ready);
  const image = page.locator('.proof img');
  const link = feedbackLink(page);
  await image.evaluate((img) => img.decode());
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 });
    await expect(link.locator('svg')).toBeVisible();
    const shot = await image.boundingBox();
    const button = await link.boundingBox();
    expect(shot.y + shot.height).toBeLessThanOrEqual(button.y);
    for (const box of [shot, button]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
});

test('the lesson controls and the full reply appear together on a short phone', async ({ page, siteUrl }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(siteUrl);
  await feedbackLink(page).click();
  await expect(page.locator('#lesson .controls')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#feedback img')).toBeInViewport({ ratio: 1 });
});

test('the homepage keeps enrollment details and the story behind the lessons available by keyboard', async ({ page, siteUrl }) => {
  await page.goto(siteUrl);
  const waitlist = page.locator('#ai-leaders details');
  await expect(waitlist.locator('p')).toBeHidden();
  await waitlist.locator('summary').press('Enter');
  await expect(waitlist.locator('p')).toBeVisible();
  await expect(waitlist.locator('p')).toContainText('phone number, employment status and learning goals');
  await expect(page.locator('.who').getByRole('link', { name: 'Apply to AI Leaders' })).toHaveAttribute('href', 'https://ai-leaders.org/#apply');
  const why = page.locator('#why');
  await expect(why.locator('blockquote')).toBeHidden();
  await why.locator('summary').press('Enter');
  await expect(why.locator('blockquote')).toBeVisible();
  await expectAccessible(page, { label: 'homepage with both answers open' });
  await why.locator('summary').press('Space');
  await expect(why.locator('blockquote')).toBeHidden();
});

test('the lines that close a list start where its text starts', async ({ page, siteUrl }) => {
  for (const file of ['research.html', 'open-source.html', 'privacy.html']) {
    for (const width of [390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(siteUrl + file);
      const [text, ...closing] = await page.locator('main :is(.reasons li:last-child > p, .reasons li:last-child details, .open .policy section:last-child > div, .actions)')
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

test('the highlighted example keeps its last word with the preceding one', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'how-it-works.html');
  await page.locator('#quote summary').press('Enter');
  await expect(page.locator('#quote mark')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [344, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const alone = await page.locator('#quote mark').evaluateAll((marks) => marks.filter(({ firstChild: text }) => {
      const top = (from, to) => {
        const range = document.createRange();
        range.setStart(text, from);
        range.setEnd(text, to);
        return range.getBoundingClientRect().top;
      };
      const last = text.data.lastIndexOf(' ') + 1;
      return Math.abs(top(last, text.length) - top(last - 2, last - 1)) > 4;
    }).map((mark) => mark.textContent));
    expect(alone, `at ${width} px`).toEqual([]);
  }
});

test('the text pages offer a sample lesson', async ({ page, siteUrl }) => {
  for (const file of ['research.html', 'open-source.html']) {
    await page.goto(siteUrl + file);
    await page.getByRole('main').locator('.actions').getByRole('link', { name: 'See a lesson' }).click();
    await expect(page).toHaveURL(siteUrl + 'how-it-works.html');
  }
});

test('the lesson and research pages end with a way to contact the team', async ({ page, siteUrl }) => {
  for (const file of ['how-it-works.html', 'research.html']) {
    await page.goto(siteUrl + file);
    const actions = page.getByRole('main').locator('.actions').last();
    await actions.getByRole('link', { name: 'Talk to us', exact: true }).click();
    await expect(page).toHaveURL(siteUrl + 'contact.html');
  }
});

test.describe('the highlighter', () => {
  const openAnswer = async (page, siteUrl, height = 667) => {
    await page.setViewportSize({ width: 390, height });
    await page.goto(siteUrl + 'how-it-works.html');
    await page.locator('#quote summary').press('Enter');
    // Measure the example after the disclosure has finished scaling into place.
    await page.locator('#quote > div').evaluate((answer) => Promise.all(answer.getAnimations().map((animation) => animation.finished)));
    return page.locator('#quote .case').filter({ has: page.locator('mark') });
  };
  /** The highlight and stroke for each objective. Drawn strokes keep their final frame. */
  const unfinished = (sample) => sample.evaluate((el) => el.getAnimations({ subtree: true })
    .filter((part) => part.playState !== 'finished' && part.effect.target.matches('mark, path'))
    .map((part) => part.playState));
  /** Whether the highlight is full and the tick is visible and completely drawn. */
  const marked = (sample) => sample.evaluate((el) => {
    const check = el.querySelector('.t-success-check');
    return getComputedStyle(el.querySelector('mark')).backgroundSize === '100% 100%'
      && getComputedStyle(check).opacity === '1'
      && parseFloat(getComputedStyle(check.querySelector('path')).strokeDashoffset) === 0;
  });

  test.describe('with motion', () => {
    // The rest of the suite asks for reduced motion.
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));

    test('waits until the marked reply and its verdict are both visible', async ({ page, siteUrl }) => {
      const sample = await openAnswer(page, siteUrl, 420);
      await expect.poll(() => unfinished(sample)).toEqual(['paused', 'paused']);
      await sample.locator('.bubble').evaluate((el) => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await expect(sample.locator('mark')).toBeInViewport({ ratio: 1 });
      await expect(sample.locator('.verdict')).not.toBeInViewport();
      expect(await unfinished(sample)).toEqual(['paused', 'paused']);
      await sample.scrollIntoViewIfNeeded();
      await expect.poll(() => unfinished(sample)).toEqual([]);
      expect(await marked(sample)).toBe(true);
    });

    test('the check can start even if the example is taller than the screen', async ({ page, siteUrl }) => {
      const sample = await openAnswer(page, siteUrl, 80);
      await sample.locator('.verdict').evaluate((el) => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await expect.poll(() => marked(sample)).toBe(true);
    });

    test('the check draws after the highlight starts', async ({ page, siteUrl }) => {
      const sample = await openAnswer(page, siteUrl);
      const stroke = await sample.evaluate((item) => {
        const path = item.querySelector('.t-success-check path');
        const [draw] = path.getAnimations();
        const { delay, duration } = draw.effect.getTiming();
        const [highlight] = item.querySelector('mark').getAnimations();
        const start = highlight.effect.getTiming().delay;
        const offset = () => parseFloat(getComputedStyle(path).strokeDashoffset);
        const before = offset();
        // Inspect the paused stroke without relying on real-time frame sampling.
        draw.currentTime = delay + duration / 4;
        return { start, delay, before, during: offset(), length: Math.ceil(path.getTotalLength()) };
      });
      expect(stroke.delay - stroke.start).toBeCloseTo(480);
      expect(stroke.before).toBe(stroke.length);
      expect(stroke.during).toBeGreaterThan(0);
      expect(stroke.during).toBeLessThan(stroke.before);
    });

    test('prints with the words marked before they have scrolled into view', async ({ page, siteUrl }) => {
      const sample = await openAnswer(page, siteUrl);
      await expect.poll(() => unfinished(sample)).toEqual(['paused', 'paused']);
      await page.emulateMedia({ media: 'print', reducedMotion: 'no-preference' });
      expect(await marked(sample)).toBe(true);
    });
  });

  test('is already done when someone asks for reduced motion', async ({ page, siteUrl }) => {
    const sample = await openAnswer(page, siteUrl);
    expect(await unfinished(sample)).toEqual([]);
    expect(await marked(sample)).toBe(true);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('still marks the words', async ({ page, siteUrl }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const sample = await openAnswer(page, siteUrl);
      await expect.poll(() => marked(sample)).toBe(true);
    });
  });
});

test('opening the builder through its link does not animate again when the motion script arrives', async ({ page, siteUrl }) => {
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
  await page.goto(siteUrl + 'how-it-works.html#builder', { waitUntil: 'commit' });
  await expect(page.locator('#builder img')).toBeVisible();
  deliver();
  await page.waitForLoadState();
  // A transition announces itself on the next frame.
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  expect(await page.evaluate(() => document.documentElement.dataset.builderMoved ?? null)).toBeNull();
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
      await feedbackLink(page).click();
      await expect(page).toHaveURL(siteUrl + 'how-it-works.html#feedback');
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
        });
        form.addEventListener('animationstart', ({ target }) => { target.dataset.shook = 'yes'; });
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
      await expect(page.locator('#message-error')).toHaveCSS('opacity', '1');
      await expect(page.locator('#when[data-moved], .t-check path[data-moved], .t-radio-dot[data-moved]')).toHaveCount(moves ? 3 : 0);
      await expect(page.locator('form [data-shook]')).toHaveCount(moves ? 1 : 0);
    });
  });
}

test('forced colors keep the white logo, highlighted words and tick visible', async ({ page, siteUrl }) => {
  await page.goto(siteUrl + 'how-it-works.html');
  await page.locator('#quote summary').press('Enter');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    const pairs = await page.evaluate(() => {
      const style = (selector) => getComputedStyle(document.querySelector(selector));
      return [
        ['logo', 'rgb(255, 255, 255)', style('.logo img').backgroundColor],
        ['sample', style('#quote mark').color, style('#quote mark').backgroundColor],
        ['tick', style('#quote .t-success-check path').stroke, style('#lesson + .tint').backgroundColor],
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
  await expect(question(page)).toBeFocused();
  await expect(page.getByText('Write a message first.')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Email').fill('avery@example.com');
  await expect(page.getByLabel('Email')).not.toHaveAttribute('aria-invalid');
});

test.describe('the form', () => {
  const status = (page) => page.locator('.contact-form').getByRole('status');
  const connect = (page) => page.locator('.contact-form').evaluate((form, inbox) => { form.setAttribute('action', inbox); }, INBOX);
  const answer = (code) => (route) => route.fulfill({ status: code, headers: { 'access-control-allow-origin': '*' }, json: {} });

  test.beforeEach(({ page, siteUrl }) => page.goto(siteUrl + 'contact.html'));

  test('at 200% text, the focused email and its correction fit together', async ({ page }) => {
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await fillIn(page);
    const email = page.getByLabel('Email');
    await email.fill('invalid');
    const error = page.locator('#email-error');
    for (const [width, height] of [[320, 568], [360, 640], [667, 320], [992, 800]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await send(page);
      await expect(email).toBeFocused();
      await expect(email).toBeInViewport({ ratio: 1 });
      await expect(error).toBeInViewport({ ratio: 1 });
      expect(await error.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await email.fill('avery@example.org');
    await expect(error).toBeEmpty();
    await send(page);
    await expect(page.getByLabel('Your message')).toHaveValue(/avery@example.org/);
  });

  test('changing text spacing on an open draft keeps the full message readable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    await fillIn(page);
    await question(page).fill('Safety talks for new crew leads. '.repeat(12));
    await send(page);
    const draft = page.getByLabel('Your message');
    const original = await draft.inputValue();
    const extra = () => draft.evaluate((el) => el.scrollHeight - el.clientHeight);
    await expect.poll(extra).toBeLessThanOrEqual(1);
    await page.addStyleTag({ content: `
      * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
      p { margin-bottom: 2em !important; }
    ` });
    await expect.poll(extra).toBeLessThanOrEqual(1);
    await expect(draft).toHaveValue(original);
    expect(new URL(await page.locator('[data-mail]').getAttribute('href')).searchParams.get('body')).toBe(original);
  });

  test('explains the email handoff before entry and prepares a draft without a POST', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    const posts = [];
    page.on('request', (request) => { if (request.method() === 'POST') posts.push(request.url()); });
    await expect(submit(page)).toHaveAccessibleName('Prepare email');
    const explanation = page.getByText(/send it (from|in) your email app/i);
    await expect(explanation).toBeVisible();
    expect((await explanation.boundingBox()).y).toBeLessThan((await question(page).boundingBox()).y);
    await fillIn(page);
    await send(page);
    await expect(status(page)).toContainText('Nothing has been sent');
    await expect(page.locator('[data-mail]')).toHaveAttribute('href', /^mailto:/);
    expect(posts).toEqual([]);
  });

  test('an unspecified meeting time never offers unrestricted availability', async ({ page }) => {
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await send(page);
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    for (const times of ['', '   ', 'Monday 3–4 pm']) {
      await page.locator('#times').fill(times);
      const text = await page.getByLabel('Your message').inputValue();
      const line = times.trim() ? 'I’d like a meeting. Monday 3–4 pm' : 'I’d like a meeting.';
      expect(text.split('\n').at(-1)).toBe(`${line} (${zone})`);
      expect(new URL(await page.locator('[data-mail]').getAttribute('href')).searchParams.get('body')).toBe(text);
    }
  });

  test('an invalid edit immediately withdraws the email link until corrected', async ({ page }) => {
    await fillIn(page);
    await send(page);
    const mail = page.locator('[data-mail]');
    const email = page.getByLabel('Email');
    await email.fill('alex@');
    await expect(mail).not.toHaveAttribute('href');
    await expect(mail).toBeHidden();
    await expect(status(page)).not.toContainText('ready');
    await send(page);
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks/);
    await email.fill('alex@example.org');
    await expect(mail).toBeVisible();
    await expect(mail).toHaveAttribute('href', /alex%40example.org/);
    await question(page).fill('   ');
    await expect(mail).not.toHaveAttribute('href');
    await question(page).fill('New workshop');
    await expect(mail).toHaveAttribute('href', /New%20workshop/);
    // Simulate a field change without an input event. Never follow the mail link in this test.
    await email.evaluate((el) => { el.value = 'alex@'; });
    const cancelled = await mail.evaluate((el) => {
      const click = new MouseEvent('click', { cancelable: true });
      let prevented;
      el.addEventListener('click', (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      }, { once: true });
      el.dispatchEvent(click);
      return prevented;
    });
    expect(cancelled).toBe(true);
    await expect(email).toBeFocused();
    await expect(mail).not.toHaveAttribute('href');
  });

  test('privacy review leaves the prepared draft and meeting in the original tab', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + 'contact.html?role=educator');
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await page.locator('#times').fill('Tuesday after 2');
    await page.locator('#organization').fill('Example School');
    await send(page);
    const prepared = await page.getByLabel('Your message').inputValue();
    const link = page.getByRole('link', { name: /^Privacy policy/ });
    await expect(link).toHaveAccessibleName(/new tab/i);
    await link.focus();
    const place = await page.evaluate(() => scrollY);
    const [policy] = await Promise.all([page.waitForEvent('popup'), link.press('Enter')]);
    await expect(policy).toHaveURL(siteUrl + 'privacy.html');
    expect(await policy.evaluate(() => window.opener === null && !sessionStorage.length)).toBe(true);
    await policy.close();
    await expect(page).toHaveURL(siteUrl + 'contact.html?role=educator');
    await expect(link).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(place);
    await expect(page.getByLabel('an educator')).toBeChecked();
    await expect(page.getByLabel('I’d like a meeting')).toBeChecked();
    await expect(page.locator('#times')).toHaveValue('Tuesday after 2');
    await expect(page.locator('#organization')).toHaveValue('Example School');
    await expect(page.getByLabel('Your message')).toHaveValue(prepared);
    expect(await page.evaluate(() => Object.values(sessionStorage))).toEqual(['Safety talks for new crew leads.']);
  });

  test('keyboard preparation keeps focus in view with the email action next', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    await fillIn(page);
    await submit(page).press('Enter');
    await expect(submit(page)).toBeFocused();
    await expect(submit(page)).toBeInViewport({ ratio: 1 });
    await expect(status(page)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-mail]')).toBeFocused();
    await expect(page.locator('[data-mail]')).toBeInViewport({ ratio: 1 });
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await expect(page.locator('[data-mail]')).toBeFocused();
    await expect(page.locator('[data-mail]')).toBeInViewport({ ratio: 1 });
  });

  test('preparing with Enter from the email field leaves a visible keyboard focus', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    await fillIn(page);
    await page.getByLabel('Email').press('Enter');
    await expect(status(page)).toBeInViewport({ ratio: 1 });
    await expect(page.locator(':focus')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-mail]')).toBeFocused();
  });

  test('at 200% text, blocked copying shows the instruction and the selected text together', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 680 });
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async () => { throw new Error('Blocked'); },
    } }));
    await fillIn(page);
    await send(page);
    const button = page.getByRole('button', { name: 'Copy message' });
    await button.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await button.click();
    await expect(page.getByText(/blocked copying/i)).toBeInViewport({ ratio: 1 });
    const text = page.getByLabel('Your message');
    await expect(text).toBeFocused();
    expect(await text.evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length)).toBe(true);
    expect((await text.boundingBox()).y).toBeLessThan(580);
    await expect(status(page)).toContainText('Nothing has been sent');
  });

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
      await expect(submit(page)).toBeEnabled();
      await page.unroute(INBOX);
    }
  });

  test('turning the phone keeps the whole unsent message showing', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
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
    expect(errors).toEqual([]);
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
    const message = question(page);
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
    await expect(page.locator('.copy-result')).toContainText('blocked copying');
    await expect(page.getByLabel('Your message')).toBeFocused();
    await expect(button.locator('.t-copy-check')).toHaveCSS('opacity', '0');
    await page.evaluate(() => { window.allowCopy = true; });
    await button.click();
    await expect(page.locator('.copy-result')).toHaveText('Copied.');
    await expect(status).toContainText('Nothing has been sent');
    await expect(button).toBeFocused();
    await expect(button.locator('.t-copy-check')).toHaveCSS('opacity', '1');
    // Stretch the return transition so the preference changes while it's active.
    await button.evaluate((el) => el.style.setProperty('--copy-dur', '10000ms'));
    await page.getByLabel('Organization').fill('Example School');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(button.locator('.t-copy-icon')).toHaveCSS('opacity', '1');
    await expect(page.locator('.copy-result')).toBeEmpty();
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
    const button = submit(page);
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
    await question(page).fill('Safety talks for new crew leads. '.repeat(12));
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
    await expect(page.locator('.copy-result')).toHaveText('Copied.');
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
    await submit(page).evaluate((button) => {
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
    const message = question(page);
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
    const message = question(page);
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
    await expect(page.locator('.copy-result')).toHaveText('Copied.');
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('didn’t send');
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
