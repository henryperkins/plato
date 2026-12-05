// The learner's own profile notes (#451 testing): listed under Settings →
// Learner Profile, kept through later updates, and removable.
import { test, expect } from '@playwright/test';
import { login, expectAccessible } from '../helpers.js';
import { LEARNER } from '../fixtures.js';

test('a learner sees the notes they gave plato and can remove one by keyboard', async ({ page, request }) => {
  const { accessToken } = await (await request.post('/v1/auth/login', { data: { email: LEARNER.email, password: LEARNER.password } })).json();
  const auth = { Authorization: `Bearer ${accessToken}` };
  const current = await (await request.get('/v1/sync/profile', { headers: auth })).json();
  const profile = { ...(current.data || {}), learnerNotes: [{ text: 'This is a QA test account.', at: 1 }] };
  expect((await request.put('/v1/sync/profile', { headers: auth, data: { data: profile, version: current.version || 0 } })).ok()).toBe(true);

  await login(page, LEARNER);
  await page.goto('/settings');
  const notes = page.getByRole('list', { name: 'Your notes' });
  await expect(notes.getByRole('listitem')).toHaveText(/This is a QA test account\./, { timeout: 15_000 });
  await expectAccessible(page, { label: 'settings learner notes' });

  const remove = notes.getByRole('button', { name: 'Remove note: This is a QA test account.' });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Your notes' })).toHaveCount(0);

  const after = await (await request.get('/v1/sync/profile', { headers: auth })).json();
  expect(after.data.learnerNotes).toEqual([]);
});

test('Add Feedback accepts another note before the first profile update finishes', async ({ page }) => {
  await login(page, LEARNER);
  await page.goto('/settings');
  const add = page.getByRole('button', { name: 'Add Feedback' });
  const dialog = page.getByRole('dialog', { name: 'Add Profile Feedback' });
  const input = dialog.getByRole('textbox', { name: 'Profile feedback' });
  const notes = page.getByRole('list', { name: 'Your notes' });
  const first = 'I use a tablet for lessons.';
  const second = 'I use a keyboard with my tablet.';
  const shortcut = process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter';
  const releaseWrite = Promise.withResolvers();
  const releaseModel = Promise.withResolvers();
  const modelInputs = [];
  await page.route('**/v1/sync/profile', async route => {
    if (route.request().method() === 'PUT') await releaseWrite.promise;
    await route.continue();
  });
  await page.route('**/v1/ai/messages', async route => {
    const input = JSON.parse(route.request().postDataJSON().messages[0].content);
    modelInputs.push(input.learnerFeedback);
    if (input.learnerFeedback === first) {
      await releaseModel.promise;
      await route.fulfill({ status: 400, json: { error: 'test profile update failure', code: 'bad_request' } });
    } else {
      await route.continue();
    }
  });
  try {
    await add.click();
    await input.fill(first);
    await input.press(shortcut);
    await expect(dialog.getByRole('button', { name: 'Saving...' })).toBeDisabled();
    await input.press(shortcut);
    releaseWrite.resolve();
    await expect(notes.getByText(first, { exact: true })).toHaveCount(1);
    await expect.poll(() => modelInputs).toEqual([first]);

    await add.click();
    await input.fill(second);
    await dialog.getByRole('button', { name: 'Submit' }).click();
    await expect(notes.getByText(second, { exact: true })).toHaveCount(1);
    expect(modelInputs).toEqual([first]);

    await add.click();
    await input.fill('An unfinished note');
    releaseModel.resolve();
    await expect(page.getByText('Your note was saved. Its profile update failed.')).toBeAttached();
    await expect.poll(() => modelInputs).toEqual([first, second]);
    await expect(input).toHaveValue('An unfinished note');
    await expect(dialog.getByRole('button', { name: 'Submit' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Mock learner profile summary.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(notes.getByText(first, { exact: true })).toHaveCount(1);
    await expect(notes.getByText(second, { exact: true })).toHaveCount(1);
    for (const note of [first, second]) {
      await notes.getByRole('button', { name: 'Remove note: ' + note }).click();
      await expect(notes.getByText(note, { exact: true })).toHaveCount(0);
    }
  } finally {
    releaseWrite.resolve();
    releaseModel.resolve();
  }
});
