import { expect } from '@playwright/test';
import { test, sitePages } from '../website.js';
import { expectAccessible } from '../helpers.js';

const INBOX = 'https://inbox.example/plato';
const send = (page) => page.getByRole('button', { name: 'Send message' }).click();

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
    const screens = page.locator('#lesson .screen img:visible');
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

  test(`${file}: the keyboard reaches everything, and focus always shows`, async ({ page, siteUrl }) => {
    await page.goto(siteUrl + file);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    // Each radio group is one tab stop.
    const stops = await page.locator('a:visible, input:visible:not([type=radio]), fieldset:visible, textarea:visible, button:visible, summary:visible').count();
    for (let i = 1; i < stops; i += 1) {
      await page.keyboard.press('Tab');
      const { label, outline } = await page.evaluate(() => {
        const el = document.activeElement;
        const { outlineStyle, outlineWidth } = getComputedStyle(el);
        return { label: el.outerHTML.slice(0, 80), outline: outlineStyle === 'none' ? 0 : parseFloat(outlineWidth) };
      });
      expect(outline, label).toBeGreaterThanOrEqual(2);
    }
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'GitHub' })).toBeFocused();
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

test('each information page ends with a way to contact the team', async ({ page, siteUrl }) => {
  for (const file of ['how-it-works.html', 'research.html', 'open-source.html']) {
    await page.goto(siteUrl + file);
    const actions = page.getByRole('main').locator('.actions').last();
    await actions.getByRole('link', { name: 'Talk to us', exact: true }).click();
    await expect(page).toHaveURL(siteUrl + 'contact.html');
  }
});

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
