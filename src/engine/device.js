export const DEVICE_POLICY = {
  phoneMaxShortSidePx: 600,
  portraitAspect: 0.9,
  fov: { base: 60, portraitBoost: 12, max: 78 },
  lowEnd: { memoryGb: 4, cores: 4, dprCap: 1.25 },
  standardDprCap: 2,
  shadowSizes: [2048, 1536, 1024, 1024],
};

/**
 * Device class from the primary pointer and the viewport short side.
 * Fine-pointer machines are desktops at any window size; coarse pointers
 * split into phone vs tablet at 600 CSS px on the short side.
 *
 * @param {{ pointer: 'coarse' | 'fine', shortSidePx: number }} spec
 * @returns {'phone' | 'tablet' | 'desktop'}
 */
export function classifyDevice({ pointer, shortSidePx }) {
  if (pointer !== 'coarse' && pointer !== 'fine') {
    throw new Error(`unknown pointer kind: ${pointer}`);
  }
  if (!Number.isFinite(shortSidePx) || shortSidePx <= 0) {
    throw new Error('classifyDevice requires a positive short side');
  }
  if (pointer === 'fine') return 'desktop';
  return shortSidePx < DEVICE_POLICY.phoneMaxShortSidePx ? 'phone' : 'tablet';
}

/**
 * Vertical FOV policy per device class and aspect: portrait aspects widen the
 * view by a fixed boost so the store never becomes a keyhole on tall screens.
 *
 * @param {'phone' | 'tablet' | 'desktop'} deviceClass
 * @param {number} aspect
 * @returns {number}
 */
export function fovForViewport(deviceClass, aspect) {
  if (!Number.isFinite(aspect) || aspect <= 0) {
    throw new Error('fovForViewport requires a positive aspect');
  }
  const { base, portraitBoost, max } = DEVICE_POLICY.fov;
  if (deviceClass === 'desktop') return base;
  if (deviceClass !== 'phone' && deviceClass !== 'tablet') {
    throw new Error(`unknown device class: ${deviceClass}`);
  }
  const portrait = aspect < DEVICE_POLICY.portraitAspect;
  return Math.min(max, base + (portrait ? portraitBoost : 0));
}

/**
 * @param {{ memoryGb: number | null, cores: number | null }} spec
 * @returns {boolean}
 */
export function isLowEnd({ memoryGb, cores }) {
  const memoryLow = typeof memoryGb === 'number' && Number.isFinite(memoryGb) && memoryGb > 0
    && memoryGb <= DEVICE_POLICY.lowEnd.memoryGb;
  const coresLow = typeof cores === 'number' && Number.isInteger(cores) && cores > 0
    && cores <= DEVICE_POLICY.lowEnd.cores;
  return memoryLow || coresLow;
}

/**
 * @param {number} devicePixelRatio
 * @param {boolean} lowEnd
 * @returns {number}
 */
export function basePixelRatioFor(devicePixelRatio, lowEnd) {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) {
    throw new Error('basePixelRatioFor requires a positive devicePixelRatio');
  }
  const cap = lowEnd ? DEVICE_POLICY.lowEnd.dprCap : DEVICE_POLICY.standardDprCap;
  return Math.min(devicePixelRatio, cap);
}

/**
 * Shadow map resolution for a perf-governor tier index (0 = full quality).
 * Out-of-range indices clamp to the nearest end.
 *
 * @param {number} tierIndex
 * @param {number[]} [sizes]
 * @returns {number}
 */
export function shadowSizeForTier(tierIndex, sizes = DEVICE_POLICY.shadowSizes) {
  if (!Array.isArray(sizes) || sizes.length === 0) {
    throw new Error('shadowSizeForTier requires a non-empty size ladder');
  }
  if (!Number.isFinite(tierIndex)) throw new Error('shadowSizeForTier requires a finite tier index');
  const index = Math.min(Math.max(Math.trunc(tierIndex), 0), sizes.length - 1);
  return sizes[index];
}

/**
 * One boot-time snapshot of the execution environment. Reads only
 * capability surfaces that never change during a session; orientation and
 * window size stay live through the resize path instead.
 *
 * @param {Navigator | { deviceMemory?: number | null, hardwareConcurrency?: number | null }} navigatorLike
 * @param {(query: string) => { matches: boolean }} matchMedia
 * @param {{ width: number, height: number }} viewport
 * @returns {{
 *   pointer: 'coarse' | 'fine',
 *   deviceClass: 'phone' | 'tablet' | 'desktop',
 *   shortSidePx: number,
 *   dpr: number,
 *   memoryGb: number | null,
 *   cores: number | null,
 *   lowEnd: boolean,
 * }}
 */
export function detectDeviceProfile(navigatorLike, matchMedia, viewport) {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const pointer = coarse ? 'coarse' : 'fine';
  const width = Number(viewport?.width);
  const height = Number(viewport?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('detectDeviceProfile requires a positive viewport');
  }
  const shortSidePx = Math.min(width, height);
  const deviceMemory = /** @type {{ deviceMemory?: number | null }} */ (navigatorLike)?.deviceMemory;
  const memoryGb = typeof deviceMemory === 'number' && Number.isFinite(deviceMemory) && deviceMemory > 0
    ? deviceMemory
    : null;
  const cores = typeof navigatorLike?.hardwareConcurrency === 'number'
    && Number.isInteger(navigatorLike.hardwareConcurrency)
    && navigatorLike.hardwareConcurrency > 0
    ? navigatorLike.hardwareConcurrency
    : null;
  const dpr = typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
    ? window.devicePixelRatio
    : 1;
  return Object.freeze({
    pointer,
    deviceClass: classifyDevice({ pointer, shortSidePx }),
    shortSidePx,
    dpr,
    memoryGb,
    cores,
    lowEnd: isLowEnd({ memoryGb, cores }),
  });
}
