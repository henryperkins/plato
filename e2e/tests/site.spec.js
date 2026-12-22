// The public site (site/): plain files with no build step, so this serves them
// itself, from a subfolder, because the page has to work at any address.
import { test, expect } from '@playwright/test';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectAccessible } from '../helpers.js';

const SITE = fileURLToPath(new URL('../../site', import.meta.url));
const TYPES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const INBOX = 'https://inbox.example/plato';
let server;
let url;

test.beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname.replace(/^\/about\//, '').replace(/^$/, 'index.html');
    try {
      const body = await readFile(join(SITE, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => { server.listen(0, done); });
  url = `http://localhost:${server.address().port}/about/`;
});
test.afterAll(() => { server.close(); });

const send = (page) => page.getByRole('button', { name: 'Send message' }).click();

async function fillIn(page) {
  await page.getByLabel('What would you like to use plato for?').fill('Safety talks for new crew leads.');
  await page.getByLabel('an educator').check();
  await page.getByLabel('Name').fill('Avery Stone');
  await page.getByLabel('Email').fill('avery@example.com');
}

for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`accessible on a ${name}, with errors and an unsent message showing`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(url);
    await expectAccessible(page, { label: `site, ${name}` });
    await send(page);
    await expectAccessible(page, { label: `site, ${name}, errors` });
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await send(page);
    await expect(page.getByLabel('Your message')).toBeVisible();
    await expectAccessible(page, { label: `site, ${name}, unsent` });
  });
}

test('reflows at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test('the keyboard reaches everything, and focus always shows', async ({ page }) => {
  await page.goto(url);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  // Radio buttons are one stop, so the count is of links, fields and buttons.
  const stops = await page.locator('a:visible, input:visible:not([type=radio]), textarea:visible, button:visible').count();
  for (let i = 1; i < stops + 1; i += 1) {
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

test('the name is always bold, lowercase, and bolder than the words around it', async ({ page }) => {
  await page.goto(url);
  const { total, wrong } = await page.evaluate(() => {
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
  expect(total).toBeGreaterThan(10);
  expect(wrong).toEqual([]);
});

test('loads nothing from anywhere else, and nothing is missing', async ({ page }) => {
  const elsewhere = [];
  const missing = [];
  page.on('request', (request) => { if (!request.url().startsWith(url) && !request.url().startsWith('data:')) elsewhere.push(request.url()); });
  page.on('response', (response) => { if (!response.ok()) missing.push(response.url()); });
  await page.goto(url);
  await page.evaluate(() => { for (const image of document.images) image.loading = 'eager'; });
  await page.waitForLoadState('networkidle');
  expect(elsewhere).toEqual([]);
  expect(missing).toEqual([]);
});

test.describe('the form', () => {
  test.beforeEach(({ page }) => page.goto(url));

  test('says what’s missing and goes to it', async ({ page }) => {
    await page.getByRole('link', { name: 'Talk to us about your team' }).click();
    await expect(page.getByLabel('an employer')).toBeChecked();
    await send(page);
    await expect(page.getByLabel('What would you like to use plato for?')).toBeFocused();
    await expect(page.getByText('Write a message first.')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel('Email').fill('avery@example.com');
    await expect(page.getByLabel('Email')).not.toHaveAttribute('aria-invalid');
  });

  test('says nothing was sent while it has no inbox, and hands the message back', async ({ page }) => {
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await page.getByLabel('Days and times that suit you').fill('Tuesday after 2');
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('Nothing has been sent');
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks[\s\S]+Avery Stone, avery@example\.com[\s\S]+an educator[\s\S]+Tuesday after 2/);
    await expect(page.getByRole('link', { name: 'Open in your email app' })).toHaveAttribute('href', /^mailto:.+Safety%20talks/);
  });

  test('sends to the address in its action, and keeps the message if that fails', async ({ page }) => {
    const sent = [];
    let status = 500;
    await page.route(INBOX, (route) => {
      sent.push(route.request().postData());
      return route.fulfill({ status, headers: { 'access-control-allow-origin': '*' }, json: {} });
    });
    await page.locator('.contact-form').evaluate((form, inbox) => { form.setAttribute('action', inbox); }, INBOX);
    await fillIn(page);
    await page.getByLabel('I’d like a meeting').check();
    await send(page);
    await expect(page.locator('.contact-form').getByRole('status')).toContainText('didn’t send');
    await expect(page.getByLabel('Your message')).toHaveValue(/Safety talks/);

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
    for (const value of ['Safety talks for new crew leads.', 'an educator', 'Avery Stone', 'avery@example.com']) expect(sent[1]).toContain(value);
  });
});
