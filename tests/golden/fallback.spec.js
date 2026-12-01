import { test, expect } from '@playwright/test';

test('golden fallback — no WebGL2 renders the full catalog as a plain list', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.addInitScript(() => {
    const canvasProto = /** @type {any} */ (HTMLCanvasElement.prototype);
    const original = canvasProto.getContext.bind(canvasProto);
    canvasProto.getContext = (/** @type {string} */ type, /** @type {any} */ options) => {
      if (type === 'webgl2') return null;
      return original(type, options);
    };
  });

  await page.goto('/');
  await expect(page.locator('#webgl-fallback')).toBeVisible();
  await expect(page.locator('.fallback-card h1')).toContainText('सगरमाथा');
  await expect(page.locator('.fallback-zone')).toHaveCount(4);
  await expect(page.locator('.fallback-row')).toHaveCount(17);
  await expect(page.locator('.fallback-row').first()).toContainText('रू');
  await expect(page.locator('.landing')).toHaveCount(0);
  await expect(page.locator('#scene')).toBeVisible();

  await page.locator('#webgl-fallback').screenshot({ path: 'test-results/golden-fallback.png' });
  expect(errors).toEqual([]);
});
