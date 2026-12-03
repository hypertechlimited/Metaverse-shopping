import { test, expect } from '@playwright/test';

test.setTimeout(180_000);

test('golden language toggle — cycles both → ne → en and persists', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });

  await expect(page.locator('body')).toHaveAttribute('data-lang', 'both');
  await expect(page.locator('.hud-lang-label')).toHaveText('ने·EN');

  const openDrawer = async () => {
    await page.click('.hud-cart');
    await expect(page.locator('.catalog-drawer')).toBeVisible();
  };
  const closeDrawer = async () => {
    await page.click('.catalog-close');
    await expect(page.locator('.catalog-drawer')).toBeHidden();
  };

  await openDrawer();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-name-en')).toBeVisible();
  await closeDrawer();

  await page.click('.hud-lang');
  await expect(page.locator('body')).toHaveAttribute('data-lang', 'ne');
  await expect(page.locator('.hud-lang-label')).toHaveText('ने');
  await openDrawer();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-name-en')).toBeHidden();
  await page.screenshot({ path: 'test-results/golden-lang-ne.png', fullPage: false });
  await closeDrawer();

  await page.click('.hud-lang');
  await expect(page.locator('body')).toHaveAttribute('data-lang', 'en');
  await expect(page.locator('.hud-lang-label')).toHaveText('EN');
  await openDrawer();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-name-np')).toBeHidden();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-name-en')).toBeVisible();
  await page.screenshot({ path: 'test-results/golden-lang-en.png', fullPage: false });
  await closeDrawer();
  expect(errors).toEqual([]);

  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-lang', 'en');
  await expect(page.locator('.hud-lang-label')).toHaveText('EN');
});
