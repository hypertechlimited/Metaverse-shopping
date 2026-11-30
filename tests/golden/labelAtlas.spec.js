import { test, expect } from '@playwright/test';

/** @param {import('@playwright/test').Page} page */
async function enterExplore(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
}

/** @param {import('@playwright/test').Page} page */
async function flyToBackRack(page) {
  await page.click('.preset-btn[data-preset="Back Rack"]');
  await page.waitForFunction(
    () => {
      const x = parseFloat(document.body.dataset.camX ?? '');
      const y = parseFloat(document.body.dataset.camY ?? '');
      const z = parseFloat(document.body.dataset.camZ ?? '');
      return Math.hypot(x + 1.6, y - 1.6, z + 1.6) < 0.5;
    },
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(1200);
}

/** @param {import('@playwright/test').Page} page @returns {Promise<{ decalQuads: number, decalVisible: boolean }>} */
function readDecalState(page) {
  return page.evaluate(() => {
    const scene = /** @type {any} */ (window).__sagarmatha?.scene;
    if (!scene) throw new Error('debug probe scene missing — run with ?debug=1');
    /** @type {any} */
    let decal = null;
    scene.traverse((/** @type {any} */ node) => {
      if (node.name === 'product-labels') decal = node;
    });
    if (!decal) throw new Error('label decal mesh missing — M9 label decals not in scene');
    const attrs = decal.geometry.attributes;
    return {
      decalQuads: attrs.position ? attrs.position.count / 4 : 0,
      decalVisible: decal.visible,
    };
  });
}

test('golden label atlas — decal quads on hero facings and a legible close-up', async ({ page }) => {
  test.setTimeout(180_000);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await enterExplore(page);

  const stocked = await readDecalState(page);
  expect(stocked.decalVisible).toBe(true);
  expect(stocked.decalQuads).toBe(17);

  await flyToBackRack(page);
  await page.screenshot({ path: 'test-results/golden-label-atlas-rack.png', fullPage: false });

  await page.evaluate(() => {
    localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({ visitorName: 'Aarav', stockMap: { 'sakkhar-1kg': 0 }, cartArr: [] }),
    );
  });
  await page.reload();
  await enterExplore(page);

  const soldOut = await readDecalState(page);
  expect(soldOut.decalVisible).toBe(true);
  expect(soldOut.decalQuads).toBe(16);

  await flyToBackRack(page);
  await page.screenshot({ path: 'test-results/golden-label-atlas-soldout.png', fullPage: false });
  expect(errors).toEqual([]);
});
