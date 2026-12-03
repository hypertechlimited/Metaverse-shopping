import { test, expect } from '@playwright/test';

test.setTimeout(180_000);

test('golden checkout depth — multi-variant jhola rows, in-place variant switch, bill labels', async ({ page }) => {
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
  await expect(page.locator('.jhola-row')).toHaveCount(0);

  await page.click('.catalog-row[data-sku="waiwai-5pack"] .catalog-add');
  await expect(page.locator('.jhola-row[data-sku="waiwai-5pack"]')).toHaveCount(1);
  await expect(page.locator('.jhola-row[data-sku="waiwai-5pack"] .jhola-variant')).toHaveValue('0');
  await expect(page.locator('.jhola-total').first()).toHaveText('रू 95');

  const jholaSelect = page.locator('.jhola-row[data-sku="waiwai-5pack"] .jhola-variant');
  await jholaSelect.selectOption('1');
  await expect(page.locator('.jhola-row[data-sku="waiwai-5pack"]')).toHaveCount(1);
  await expect(page.locator('.jhola-row[data-sku="waiwai-5pack"] .jhola-variant')).toHaveValue('1');
  await expect(page.locator('.jhola-total').first()).toHaveText('रू 220');
  await expect(page.locator('.catalog-subtotal')).toHaveText('रू 220');

  await page.selectOption('.catalog-row[data-sku="waiwai-5pack"] .catalog-variant', '0');
  await page.click('.catalog-row[data-sku="waiwai-5pack"] .catalog-add');
  await expect(page.locator('.jhola-row[data-sku="waiwai-5pack"]')).toHaveCount(2);
  await expect(page.locator('.jhola-row[data-v="0"] .jhola-variant')).toHaveValue('0');
  await expect(page.locator('.jhola-row[data-v="1"] .jhola-variant')).toHaveValue('1');
  await expect(page.locator('.hud-cart-badge')).toHaveText('2');

  await page.click('.catalog-row[data-sku="ilam-tea-250g"] .catalog-add');
  const teaSelect = page.locator('.jhola-row[data-sku="ilam-tea-250g"] .jhola-variant');
  await teaSelect.selectOption('1');
  await expect(teaSelect).toHaveValue('1');
  await expect(page.locator('.catalog-subtotal')).toHaveText('रू 655');

  await page.screenshot({ path: 'test-results/golden-checkout-depth-jhola.png', fullPage: false });

  await page.click('.catalog-checkout');
  await expect(page.locator('.bill-paper')).toBeVisible();
  await expect(page.locator('.bill-line')).toHaveCount(3);
  await expect(page.locator('.bill-line').nth(0)).toContainText('12-pack');
  await expect(page.locator('.bill-line').nth(1)).toContainText('5-pack');
  await expect(page.locator('.bill-line').nth(2)).toContainText('500g');

  await page.screenshot({ path: 'test-results/golden-checkout-depth-bill.png', fullPage: false });

  const stockMap = await page.evaluate(() => JSON.parse(localStorage.getItem('sagarmatha_metaverse_v3') || '{}').stockMap);
  expect(stockMap['waiwai-5pack']).toBe(46);
  expect(stockMap['ilam-tea-250g']).toBe(19);
  expect(errors).toEqual([]);
});

test('golden checkout depth — inspector qty stepper caps at available stock', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({ visitorName: 'Aarav', stockMap: { 'waiwai-5pack': 2 }, cartArr: [] }),
    );
  });
  await page.reload();
  await expect(page.locator('.landing')).toBeVisible();
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });

  await page.click('.hud-cart');
  await expect(page.locator('.catalog-drawer')).toBeVisible();
  await expect(page.locator('.catalog-row[data-sku="waiwai-5pack"] .catalog-stock')).toHaveText('स्टक 2');
  await page.click('.catalog-row[data-sku="waiwai-5pack"] .catalog-open');
  await expect(page.locator('.inspector')).toBeVisible();
  await expect(page.locator('.inspector-stock')).toHaveText('स्टक 2');
  await expect(page.locator('.inspector-qty')).toHaveText('1');
  await expect(page.locator('.inspector-qty-step').first()).toBeDisabled();

  const plus = page.locator('.inspector-qty-step').last();
  await plus.click();
  await expect(page.locator('.inspector-qty')).toHaveText('2');
  await expect(plus).toBeDisabled();

  await page.click('.inspector-add');
  await expect(page.locator('.hud-cart-badge')).toHaveText('2');
  await expect(page.locator('.inspector-stock')).toHaveText('सकियो · Sold out');
  await expect(page.locator('.inspector-jhola')).toHaveText('झोलामा 2');
  await expect(page.locator('.inspector-add')).toBeDisabled();

  await page.screenshot({ path: 'test-results/golden-checkout-depth-inspector.png', fullPage: false });

  await page.click('.inspector-close');
  await page.click('.catalog-row[data-sku="waiwai-5pack"] .catalog-add');
  await expect(page.locator('.toast').last()).toContainText('स्टक सकियो');
  await expect(page.locator('.hud-cart-badge')).toHaveText('2');
  expect(errors).toEqual([]);
});
