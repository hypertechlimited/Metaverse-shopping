import { test, expect } from '@playwright/test';

/** @param {import('@playwright/test').Page} page */
async function enterExplore(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.waitForSelector('.landing');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 30000 });
}

/** @param {import('@playwright/test').Page} page @param {string} preset */
async function flyToPreset(page, preset) {
  await page.click(`.preset-btn[data-preset="${preset}"]`);
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 30000 });
  await page.waitForTimeout(1200);
}

test.describe('night galli', () => {
  test('golden night — lit neighbor windows, string lights, budget, screenshot', async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await enterExplore(page);
    await flyToPreset(page, 'Night');

    const state = await page.evaluate(() => {
      const s = /** @type {any} */ (window).__sagarmatha;
      /** @type {string[]} */
      const names = [];
      s.scene.traverse((/** @type {any} */ node) => {
        if (node.isMesh && node.name) names.push(node.name);
      });
      return {
        drawCalls: s.stats().drawCalls,
        names,
        camX: s.camera.position.x,
        camY: s.camera.position.y,
        camZ: s.camera.position.z,
      };
    });

    expect(state.names).toContain('facade-lit-windows');
    expect(state.names).toContain('facade-tv-window');
    expect(state.names).toContain('eave-string-bulbs');
    expect(state.names).toContain('eave-string-glow');
    expect(state.drawCalls).toBeGreaterThan(0);
    expect(state.drawCalls).toBeLessThanOrEqual(90);
    expect(state.camX).toBeCloseTo(10.5, 1);
    expect(state.camZ).toBeCloseTo(10.5, 1);

    await page.screenshot({ path: 'test-results/golden-night.png', fullPage: false });
    expect(errors).toEqual([]);
  });

  test('golden night revert — returning to a day preset is lossless', async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await enterExplore(page);
    await flyToPreset(page, 'Night');
    await flyToPreset(page, 'Overview');

    const state = await page.evaluate(() => {
      const s = /** @type {any} */ (window).__sagarmatha;
      return { drawCalls: s.stats().drawCalls };
    });
    expect(state.drawCalls).toBeGreaterThan(0);
    expect(state.drawCalls).toBeLessThanOrEqual(90);
    expect(errors).toEqual([]);
  });
});
