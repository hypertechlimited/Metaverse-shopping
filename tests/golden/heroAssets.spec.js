import { test, expect } from '@playwright/test';

const HERO_SKUS = [
  'waiwai-5pack',
  'ilam-tea-250g',
  'gungdi-ghee',
  'marsyangdi-rice-5kg',
  'toriko-tel-1l',
];

/** @param {import('@playwright/test').Page} page */
async function enterExplore(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await page.waitForFunction(
    () => {
      const mesh = /** @type {any} */ (window).__sagarmatha?.scene?.getObjectByName('products-hero-assets');
      return Boolean(mesh && mesh.visible && mesh.geometry.attributes.position.count > 0);
    },
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(1200);
}

/** @param {import('@playwright/test').Page} page @param {[number, number, number]} position @param {[number, number, number]} lookAt flies the debug camera to a vantage and waits for the rig to settle */
async function flyAndShoot(page, position, lookAt) {
  await page.evaluate(([flyPosition, flyLookAt]) => {
    const handle = /** @type {any} */ (window).__sagarmatha;
    if (!handle?.flyTo) throw new Error('debug probe flyTo missing — run with ?debug=1');
    handle.flyTo(flyPosition, flyLookAt);
  }, [position, lookAt]);
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 20000 });
  await page.waitForTimeout(800);
}

/** @param {import('@playwright/test').Page} page @returns {Promise<{ heroVisible: boolean, heroVertices: number, zoneVertexCounts: Record<string, number> }>} */
async function readHeroState(page) {
  return page.evaluate(() => {
    const scene = /** @type {any} */ (window).__sagarmatha?.scene;
    if (!scene) throw new Error('debug probe scene missing — run with ?debug=1');
    const mesh = scene.getObjectByName('products-hero-assets');
    /** @type {Record<string, number>} */
    const zoneVertexCounts = {};
    scene.traverse((/** @type {any} */ node) => {
      const position = node.geometry?.attributes?.position;
      if (typeof node.name === 'string' && node.name.startsWith('products-') && position) {
        zoneVertexCounts[node.name] = position.count;
      }
    });
    const heroPosition = mesh?.geometry?.attributes?.position;
    return {
      heroVisible: Boolean(mesh && mesh.visible && heroPosition),
      heroVertices: heroPosition ? heroPosition.count : 0,
      zoneVertexCounts,
    };
  });
}

test.use({ serviceWorkers: 'block' });

test('golden hero assets — authored glTF replaces the procedural hero facings', async ({ page }) => {
  test.setTimeout(180_000);
  /** @type {string[]} */
  const assetResponses = [];
  page.on('response', (response) => {
    if (response.url().includes('/assets/products/')) assetResponses.push(`${response.status()} ${response.url()}`);
  });
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await enterExplore(page);

  for (const skuId of HERO_SKUS) {
    expect(assetResponses.some((entry) => entry.startsWith('200') && entry.includes(`${skuId}.glb`))).toBe(true);
  }

  const stocked = await readHeroState(page);
  expect(stocked.heroVisible).toBe(true);
  expect(stocked.heroVertices).toBeGreaterThan(400);
  for (const zone of ['products-Front Pedi', 'products-Counter', 'products-Back Rack', 'products-Corner']) {
    expect(stocked.zoneVertexCounts[zone]).toBeGreaterThanOrEqual(0);
  }

  await flyAndShoot(page, [2.75, 0.95, -0.55], [1.975, 0.3, -1.6]);
  await page.screenshot({ path: 'test-results/golden-hero-waiwai.png', fullPage: false });
  await flyAndShoot(page, [-1.35, 1.5, 1.3], [-2.35, 1.2, 0.28]);
  await page.screenshot({ path: 'test-results/golden-hero-counter.png', fullPage: false });
  await flyAndShoot(page, [3.6, 1.15, 3.4], [2.35, 0.25, 1.95]);
  await page.screenshot({ path: 'test-results/golden-hero-corner.png', fullPage: false });
  await flyAndShoot(page, [-3.0, 1.1, -2.4], [-4.0, 0.7, -3.75]);
  await page.screenshot({ path: 'test-results/golden-hero-ghee.png', fullPage: false });

  await page.evaluate(() => {
    localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({ visitorName: 'Aarav', stockMap: { 'waiwai-5pack': 0, 'ilam-tea-250g': 0 }, cartArr: [] }),
    );
  });
  await page.reload();
  await enterExplore(page);
  const soldOut = await readHeroState(page);
  expect(soldOut.heroVisible).toBe(true);
  expect(soldOut.heroVertices).toBeLessThan(stocked.heroVertices);

  expect(errors).toEqual([]);
});

test('golden hero assets — blocked glb fetches fall back to the procedural shelf', async ({ page }) => {
  test.setTimeout(180_000);
  await page.route('**/assets/products/*.glb', (route) => route.abort());
  let failedAssetRequests = 0;
  page.on('requestfailed', (request) => {
    if (request.url().includes('/assets/products/')) failedAssetRequests += 1;
  });
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await page.waitForTimeout(2500);

  const state = await readHeroState(page);
  expect(state.heroVisible).toBe(false);
  expect(state.heroVertices).toBe(0);
  expect(state.zoneVertexCounts['products-Front Pedi']).toBeGreaterThan(0);
  expect(state.zoneVertexCounts['products-Back Rack']).toBeGreaterThan(0);
  expect(state.zoneVertexCounts['products-Corner']).toBeGreaterThan(0);

  await page.evaluate(() => {
    localStorage.setItem(
      'sagarmatha_metaverse_v3',
      JSON.stringify({ visitorName: 'Aarav', stockMap: { 'gungdi-ghee': 0 }, cartArr: [] }),
    );
  });
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  const soldOut = await readHeroState(page);
  expect(soldOut.heroVisible).toBe(false);
  expect(soldOut.zoneVertexCounts['products-Back Rack']).toBeGreaterThan(0);

  expect(failedAssetRequests).toBeGreaterThanOrEqual(5);
  const pageErrors = errors.filter((message) => !message.includes('Failed to load resource'));
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: 'test-results/golden-hero-fallback.png', fullPage: false });
});
