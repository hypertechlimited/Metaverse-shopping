import { test, expect } from '@playwright/test';

test.setTimeout(180_000);

test('golden shelf locator — inspector "where is it?" toasts the walk and drops a beacon', async ({ page }) => {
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
  await page.click('.catalog-row[data-sku="gungdi-ghee"]');
  await expect(page.locator('.inspector')).toBeVisible();
  await expect(page.locator('.inspector-locate')).toBeVisible();

  await page.click('.inspector-locate');
  await expect(page.locator('.inspector')).toBeHidden();
  await expect(page.locator('.toast')).toContainText('गुँदी घिउ');
  await expect(page.locator('.toast')).toContainText('पछाडिको ताक');
  await expect(page.locator('.toast')).toContainText('m ·');

  await page.click('.catalog-close');
  await page.screenshot({ path: 'test-results/golden-locator-beacon.png', fullPage: false });
  expect(errors).toEqual([]);
});
