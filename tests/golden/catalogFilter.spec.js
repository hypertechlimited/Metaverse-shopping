import { test, expect } from '@playwright/test';

test.setTimeout(180_000);

test('golden catalog filter — search narrows, zone chips pin, empty state reports', async ({ page }) => {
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

  await page.click('.hud-cart');
  await expect(page.locator('.catalog-drawer')).toBeVisible();
  await expect(page.locator('.catalog-row')).toHaveCount(17);
  await expect(page.locator('.catalog-zone-chip')).toHaveCount(5);

  await page.fill('.catalog-search', 'चिया');
  await expect(page.locator('.catalog-row')).toHaveCount(1);
  await expect(page.locator('.catalog-row[data-sku="ilam-tea-250g"]')).toBeVisible();

  await page.fill('.catalog-search', 'marsyangdi');
  await expect(page.locator('.catalog-row')).toHaveCount(1);
  await expect(page.locator('.catalog-row[data-sku="marsyangdi-rice-5kg"]')).toBeVisible();

  await page.fill('.catalog-search', 'rice');
  await expect(page.locator('.catalog-row')).toHaveCount(2);
  await expect(page.locator('.catalog-row[data-sku="marsyangdi-rice-5kg"]')).toBeVisible();
  await expect(page.locator('.catalog-row[data-sku="chiura-1kg"]')).toBeVisible();

  await page.fill('.catalog-search', 'zzzz');
  await expect(page.locator('.catalog-empty')).toBeVisible();
  await expect(page.locator('.catalog-row')).toHaveCount(0);

  await page.fill('.catalog-search', '');
  await page.click('.catalog-zone-chip[data-zone="Back Rack"]');
  await expect(page.locator('.catalog-row')).toHaveCount(7);
  await page.screenshot({ path: 'test-results/golden-catalog-filter.png', fullPage: false });

  await page.click('.catalog-zone-chip[data-zone="all"]');
  await expect(page.locator('.catalog-row')).toHaveCount(17);
  expect(errors).toEqual([]);
});
