import { test, expect } from '@playwright/test';

test('golden stock room — open, restock, shelf and ledger update', async ({ page }) => {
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

  await expect(page.locator('.hud-stock')).toBeVisible();
  await page.click('.hud-stock');
  await expect(page.locator('.stock-room')).toBeVisible();
  await expect(page.locator('.stock-row')).toHaveCount(17);
  await expect(page.locator('.stock-zone')).toHaveCount(4);
  await expect(page.locator('.stock-row[data-sku="waiwai-5pack"] .stock-badge')).toHaveText('48 / 48');
  await expect(page.locator('.stock-empty').first()).toBeVisible();

  const row = page.locator('.stock-row[data-sku="waiwai-5pack"]');
  await row.locator('.stock-qty').fill('2');
  await row.locator('.stock-restock-btn').click();
  await expect(row.locator('.stock-badge')).toHaveText('50 / 48');

  await expect(page.locator('.stock-movement').first()).toContainText('वाइ वाइ चाउचाउ');
  await expect(page.locator('.stock-movement').first()).toContainText('+2');
  await expect(page.locator('.stock-movement').first()).toContainText('पुनःभरण');

  await page.screenshot({ path: 'test-results/golden-stock-room.png', fullPage: false });
  await page.click('.stock-close');
  await expect(page.locator('.stock-room')).toBeHidden();

  await page.click('.hud-cart');
  await expect(page.locator('.catalog-drawer')).toBeVisible();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-stock')).toHaveText('स्टक 50');
  expect(errors).toEqual([]);
});

test('golden stock room — low-stock shelf is highlighted under 20%', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({ visitorName: 'Aarav', stockMap: { 'gungdi-ghee': 1 }, cartArr: [] }),
    );
  });
  await page.reload();
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });

  await page.click('.hud-stock');
  const row = page.locator('.stock-row[data-sku="gungdi-ghee"]');
  await expect(row).toHaveClass(/is-low/);
  await expect(row.locator('.stock-badge')).toHaveText('1 / 9');

  await page.screenshot({ path: 'test-results/golden-stock-room-low.png', fullPage: false });
  expect(errors).toEqual([]);
});
