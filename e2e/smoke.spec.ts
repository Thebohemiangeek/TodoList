import { expect, test, type Page } from '@playwright/test';

const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const seen: string[] = [];
  errors.set(page, seen);
  page.on('pageerror', (e) => seen.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') seen.push(m.text());
  });
  await page.goto('/');
});

test.afterEach(async ({ page }) => {
  expect(errors.get(page), 'console errors').toEqual([]);
});

test('add, complete, filter, delete + undo, persist', async ({ page }) => {
  const list = page.getByRole('list', { name: 'Tasks' });

  // Seeded with the original 2019 starter tasks.
  await expect(list.getByRole('listitem')).toHaveCount(3);

  await page.getByLabel('New task').fill('Write the README');
  await page.keyboard.press('Enter');
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(page.locator('#live')).toHaveText('Added “Write the README”');

  await page.getByRole('checkbox', { name: 'Write the README' }).check();
  await expect(page.getByText('2 tasks left')).toBeVisible();

  await page.getByRole('button', { name: 'Active' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(page).toHaveURL(/#\/active$/);
  await page.getByRole('button', { name: 'All' }).click();

  await page.getByRole('button', { name: 'Delete “Go to the dentist”' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(list.getByRole('listitem').first()).toContainText('Go to the dentist');

  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(page.getByRole('checkbox', { name: 'Write the README' })).toBeChecked();
});

test('keyboard reorder and inline edit', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard flow');
  const items = page.getByRole('list', { name: 'Tasks' }).getByRole('listitem');

  await page.getByRole('button', { name: /^Move “Go to the dentist”/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toContainText('Go to the dentist');
  await expect(page.locator('#live')).toHaveText('Moved “Go to the dentist” to position 2 of 3');
  await expect(page.getByRole('button', { name: /^Move “Go to the dentist”/ })).toBeFocused();

  await page.getByRole('button', { name: 'Edit “Renew library account”' }).click();
  const field = page.getByRole('textbox', { name: /^Edit task/ });
  await expect(field).toBeFocused();
  await field.fill('Renew passport');
  await page.keyboard.press('Enter');
  await expect(items.nth(2)).toContainText('Renew passport');
});
