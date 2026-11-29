import { test, expect } from '@playwright/test';
import { OBSTACLES, SHELL } from '../../src/world/layout.js';

const debugQuery = '/?debug=1';

/** @param {import('@playwright/test').Page} page */
async function enterExplore(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(debugQuery);
  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
}

/** @param {import('@playwright/test').Page} page */
async function flyToBackRack(page) {
  await page.click('.preset-btn[data-preset="Back Rack"]');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await waitForCameraStill(page);
}

/**
 * The engine clamps per-frame delta at 100 ms (engine/loop.js), so on a slow
 * runner simulation time lags wall time; wait until the debug camera dataset
 * stops changing instead of guessing a fixed delay.
 * @param {import('@playwright/test').Page} page
 */
async function waitForCameraStill(page) {
  await page.waitForFunction(() => {
    const body = document.body;
    const sample = `${body.dataset.camX}|${body.dataset.camY}|${body.dataset.camZ}`;
    const w = /** @type {any} */ (window);
    if (w.__camSample === sample) w.__camStableCount = (w.__camStableCount ?? 0) + 1;
    else {
      w.__camSample = sample;
      w.__camStableCount = 0;
    }
    return (w.__camStableCount ?? 0) >= 5;
  }, null, { timeout: 20000, polling: 100 });
}

/**
 * Projects every product pick-proxy via the debug probe and returns the in-bounds
 * one closest to screen center with an unobstructed sightline (segment-vs-AABB
 * slab test mirroring the app's extended-tap occlusion), so the helper survives
 * any preset camera pose. Throws when no proxy qualifies.
 * @param {import('@playwright/test').Page} page
 * @param {{ minDist?: number }} [options] prefer proxies farther than minDist (walk trigger)
 * @returns {Promise<{ x: number, y: number, dist: number }>}
 */
async function productScreenPoint(page, { minDist = 0 } = {}) {
  const boxes = OBSTACLES.map((box) => ({
    minX: box.minX,
    maxX: box.maxX,
    minZ: box.minZ,
    maxZ: box.maxZ,
    h: box.name.includes('Wall') ? SHELL.wallHeight : SHELL.propHeight,
  }));
  const point = await page.evaluate(({ minDist, boxes }) => {
    const handle = /** @type {any} */ (window).__sagarmatha;
    if (!handle) return null;
    const cam = handle.camera.position;
    /** @type {any[]} */
    const proxies = [];
    handle.scene.traverse((/** @type {any} */ obj) => {
      if (obj.userData && obj.userData.product) proxies.push(obj);
    });
    /** @type {{ x: number, y: number, dist: number, centerBias: number, blocked: boolean } | null} */
    let best = null;
    for (const obj of proxies) {
      const dist = handle.camera.position.distanceTo(obj.position);
      if (dist <= minDist) continue;
      const projected = obj.position.clone().setY(1.2).project(handle.camera);
      if (projected.z > 1 || projected.x < -1 || projected.x > 1 || projected.y < -1 || projected.y > 1) continue;
      const centerBias = Math.hypot(projected.x, projected.y);
      const from = { x: cam.x, y: cam.y, z: cam.z };
      const target = { x: obj.position.x, y: 1.2, z: obj.position.z };
      const blocked = boxes.some((box) => {
        let t0 = 0.005;
        let t1 = 0.995;
        let hit = true;
        for (const [origin, delta, min, max] of [
          [from.x, target.x - from.x, box.minX, box.maxX],
          [from.y, target.y - from.y, 0, box.h],
          [from.z, target.z - from.z, box.minZ, box.maxZ],
        ]) {
          if (Math.abs(delta) < 1e-6) {
            if (origin < min || origin > max) { hit = false; break; }
            continue;
          }
          let near = (min - origin) / delta;
          let far = (max - origin) / delta;
          if (near > far) { const swap = near; near = far; far = swap; }
          t0 = Math.max(t0, near);
          t1 = Math.min(t1, far);
          if (t0 > t1) { hit = false; break; }
        }
        return hit;
      });
      const better = best
        ? (best.blocked && !blocked)
          || (best.blocked === blocked && centerBias < best.centerBias)
        : true;
      if (!better) continue;
      best = {
        x: (projected.x * 0.5 + 0.5) * window.innerWidth,
        y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
        dist,
        centerBias,
        blocked,
      };
    }
    return best && !best.blocked ? { x: best.x, y: best.y, dist: best.dist } : null;
  }, { minDist, boxes });
  if (!point) throw new Error('no tappable product proxy projects in-bounds from the current pose');
  return point;
}

test('golden reticle — desktop shows the aim dot only on look-drag with ring on product hit', async ({ page }) => {
  test.setTimeout(120_000);
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await enterExplore(page);
  await expect(page.locator('#reticle')).toBeHidden();

  await productScreenPoint(page);

  await flyToBackRack(page);
  const aimed = await productScreenPoint(page);

  await page.mouse.move(aimed.x, aimed.y);
  await page.waitForTimeout(200);
  await expect(page.locator('.hover-tip')).toBeVisible();
  await expect(page.locator('#reticle')).toBeHidden();

  await page.mouse.down();
  await page.waitForTimeout(300);
  await expect(page.locator('#reticle')).toBeVisible();
  await page.screenshot({ path: 'test-results/golden-reticle-drag.png', fullPage: false });
  await page.mouse.up();
  await page.waitForTimeout(200);
  await expect(page.locator('#reticle')).toBeHidden();

  expect(errors).toEqual([]);
});

test('golden touch tap-inspect — tap shelf walks the player and opens the inspector on arrival', async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await enterExplore(page);
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  expect(coarse).toBe(true);

  await page.click('.preset-btn[data-preset="Entrance"]');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 15000 });
  await waitForCameraStill(page);
  const aimed = await productScreenPoint(page, { minDist: 2.4 });
  expect(aimed.dist).toBeGreaterThan(2.2);

  const camBefore = await page.evaluate(() => ({
    x: parseFloat(document.body.dataset.camX ?? '0'),
    z: parseFloat(document.body.dataset.camZ ?? '0'),
  }));

  await page.touchscreen.tap(aimed.x, aimed.y);
  await expect(page.locator('.inspector')).toBeVisible({ timeout: 60000 });

  const camAfter = await page.evaluate(() => ({
    x: parseFloat(document.body.dataset.camX ?? '0'),
    z: parseFloat(document.body.dataset.camZ ?? '0'),
  }));
  const travel = Math.hypot(camAfter.x - camBefore.x, camAfter.z - camBefore.z);
  expect(travel).toBeGreaterThan(0.3);

  await page.screenshot({ path: 'test-results/golden-touch-inspect.png', fullPage: false });
  expect(errors).toEqual([]);
  await context.close();
});

test('golden pinch — two-pointer spread zooms the landing orbit inside the d-pad clamps', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(debugQuery);
  await page.waitForTimeout(600);

  const radiusAt = () => page.evaluate(() => {
    const handle = /** @type {any} */ (window).__sagarmatha;
    const p = handle.camera.position;
    return Math.hypot(p.x, p.z);
  });

  const before = await radiusAt();
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 200, y: 360 },
      { x: 320, y: 360 },
    ],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 120, y: 360 },
      { x: 400, y: 360 },
    ],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await page.waitForTimeout(300);

  const after = await radiusAt();
  expect(after).toBeLessThan(before - 0.5);
  expect(after).toBeGreaterThanOrEqual(6.2 - 0.01);
  expect(after).toBeLessThanOrEqual(12.5 + 0.01);
  await page.screenshot({ path: 'test-results/golden-pinch-zoom.png', fullPage: false });
});
