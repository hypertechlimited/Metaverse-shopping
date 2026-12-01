import { test, expect } from '@playwright/test';
import { fovForViewport } from '../../src/engine/device.js';

/** @type {Record<string, { deviceClass: 'phone' | 'tablet' | 'desktop', width: number, height: number }>} */
const DEVICE_SPECS = {
  'phone-portrait': { deviceClass: 'phone', width: 390, height: 844 },
  'phone-landscape': { deviceClass: 'phone', width: 844, height: 390 },
  'tablet-portrait': { deviceClass: 'tablet', width: 820, height: 1180 },
  'tablet-landscape': { deviceClass: 'tablet', width: 1180, height: 820 },
};

const HUD_SELECTORS = ['.joystick', '.dpad', '.preset-bar', '.hud-commerce'];

test('golden device matrix — touch explore adapts to the viewport', async ({ page }, testInfo) => {
  const spec = DEVICE_SPECS[testInfo.project.name];
  if (!spec) throw new Error(`no device spec for project: ${testInfo.project.name}`);
  const expectedFov = fovForViewport(spec.deviceClass, spec.width / spec.height);

  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await expect(page.locator('.landing')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-device', spec.deviceClass);
  await expect(page.locator('body')).toHaveAttribute('data-pointer', 'coarse');
  await expect(page.locator('.dpad')).toBeVisible();

  await page.fill('.landing-input', 'Aarav');
  await page.click('.landing-enter');
  await page.waitForFunction(() => document.body.dataset.mode === 'explore', null, { timeout: 20000 });
  await page.waitForTimeout(1200);

  await expect(page.locator('.joystick')).toBeVisible();
  await expect(page.locator('.preset-bar')).toBeVisible();

  const fov = await page.evaluate(() => {
    const handle = /** @type {any} */ (window).__sagarmatha;
    return handle ? handle.camera.fov : Number.NaN;
  });
  expect(fov).toBeCloseTo(expectedFov, 5);

  const layout = await page.evaluate((selectors) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    /** @type {Record<string, { x: number, y: number, w: number, h: number } | null>} */
    const rects = {};
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (!element) {
        rects[selector] = null;
        continue;
      }
      const rect = element.getBoundingClientRect();
      rects[selector] = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    }
    return { vw, vh, rects };
  }, HUD_SELECTORS);

  for (const [selector, rect] of Object.entries(layout.rects)) {
    expect(rect, `${selector} present`).not.toBeNull();
    const r = /** @type {{ x: number, y: number, w: number, h: number }} */ (rect);
    expect(r.x, `${selector} left edge`).toBeGreaterThanOrEqual(-1);
    expect(r.y, `${selector} top edge`).toBeGreaterThanOrEqual(-1);
    expect(r.x + r.w, `${selector} right edge`).toBeLessThanOrEqual(layout.vw + 1);
    expect(r.y + r.h, `${selector} bottom edge`).toBeLessThanOrEqual(layout.vh + 1);
  }

  const keys = Object.keys(layout.rects);
  for (let a = 0; a < keys.length; a++) {
    for (let b = a + 1; b < keys.length; b++) {
      const ra = layout.rects[keys[a]];
      const rb = layout.rects[keys[b]];
      if (!ra || !rb) continue;
      const overlapX = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
      const overlapY = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
      const overlaps = overlapX > 1 && overlapY > 1;
      expect(overlaps, `${keys[a]} overlaps ${keys[b]}`).toBe(false);
    }
  }

  await page.screenshot({ path: `test-results/golden-device-${testInfo.project.name}.png`, fullPage: false });
  expect(errors).toEqual([]);
});
