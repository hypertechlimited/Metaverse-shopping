import { test, expect } from '@playwright/test';

test.setTimeout(180_000);
test.use({ viewport: { width: 960, height: 600 } });

test('golden archive — checkout bill is archived and re-openable', async ({ page }) => {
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
  await page.click('.catalog-row[data-sku="waiwai-5pack"] .catalog-add');
  await page.click('.catalog-checkout');
  await expect(page.locator('.bill-paper')).toBeVisible();
  const orderId = await page.locator('.bill-order-id').textContent();
  expect(orderId).toMatch(/^SM-[A-Z0-9]+$/);

  await page.click('.bill-close');
  await expect(page.locator('.bill-paper')).toBeHidden();

  await page.click('.catalog-close');
  await expect(page.locator('.catalog-drawer')).toBeHidden();
  await page.click('.hud-stock');
  await expect(page.locator('.stock-room')).toBeVisible();
  await expect(page.locator('.stock-order')).toHaveCount(1);
  await expect(page.locator('.stock-order-open').first()).toContainText(/** @type {string} */ (orderId));
  await expect(page.locator('.stock-movement[data-kind="sale"]').first()).toContainText('वाइ वाइ चाउचाउ');

  await page.locator('.stock-order-open').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/golden-archive-orders.png', fullPage: false });
  await page.click('.stock-order-open');
  await expect(page.locator('.bill-paper')).toBeVisible();
  await expect(page.locator('.bill-order-id')).toHaveText(/** @type {string} */ (orderId));
  await expect(page.locator('.bill-line').first()).toContainText('वाइ वाइ चाउचाउ');

  await page.screenshot({ path: 'test-results/golden-archive-reopen.png', fullPage: false });
  expect(errors).toEqual([]);
});
