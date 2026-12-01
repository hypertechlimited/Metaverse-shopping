import { test, expect } from '@playwright/test';

test.setTimeout(180_000);
test.use({ viewport: { width: 800, height: 560 } });

test('golden cross-tab — locked checkout lets exactly one tab win the last unit', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 800, height: 560 } });
  await context.addInitScript(() => {
    window.localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({
        visitorName: 'Aarav',
        stockMap: { 'gungdi-ghee': 1 },
        cartArr: [{ id: 'gungdi-ghee', vIdx: 0, qty: 1 }],
      }),
    );
  });

  /** @type {string[][]} */
  const errorLogs = [[], []];
  const pages = [await context.newPage(), await context.newPage()];
  pages.forEach((page, index) => {
    page.on('console', (message) => {
      if (message.type() === 'error') errorLogs[index].push(message.text());
    });
    page.on('pageerror', (error) => errorLogs[index].push(String(error)));
  });

  for (const page of pages) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
  }
  for (const page of pages) {
    await page.click('.landing-enter');
    await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  }
  for (const page of pages) {
    await page.click('.hud-cart');
    await expect(page.locator('.catalog-drawer')).toBeVisible();
    await expect(page.locator('.catalog-row[data-sku="gungdi-ghee"] .catalog-qty')).toHaveText('1');
  }

  await Promise.all([
    pages[0].click('.catalog-checkout'),
    pages[1].click('.catalog-checkout'),
  ]);

  for (const page of pages) {
    await page.waitForFunction(
      () => Boolean(document.querySelector('.bill-paper')) || Boolean(document.querySelector('.toast')),
      null,
      { timeout: 15000 },
    );
  }

  /** @type {import('@playwright/test').Page[]} */
  const winners = [];
  /** @type {import('@playwright/test').Page[]} */
  const losers = [];
  for (const page of pages) {
    const hasBill = await page.locator('.bill-paper').isVisible().catch(() => false);
    if (hasBill) winners.push(page);
    else losers.push(page);
  }
  expect(winners).toHaveLength(1);
  expect(losers).toHaveLength(1);

  await expect(winners[0].locator('.bill-line').first()).toContainText('गुँदी घिउ');
  await expect(losers[0].locator('.toast')).toContainText('स्टक सकियो');
  await losers[0].screenshot({ path: 'test-results/golden-cross-tab-loser.png', fullPage: false });
  await expect(losers[0].locator('.bill-paper')).toHaveCount(0);

  const shelfCount = await winners[0].evaluate(() => {
    const raw = JSON.parse(/** @type {string} */ (window.localStorage.getItem('sagarmatha_metaverse_v3')));
    return raw.stockMap['gungdi-ghee'];
  });
  expect(shelfCount).toBe(0);

  await winners[0].screenshot({ path: 'test-results/golden-cross-tab-winner.png', fullPage: false });
  expect(errorLogs[0]).toEqual([]);
  expect(errorLogs[1]).toEqual([]);

  await context.close();
});
