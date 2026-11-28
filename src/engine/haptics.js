export const HAPTICS = {
  tick: 10,
  confirm: [15, 30, 15],
};

/**
 * Fire a haptic pattern behind a full capability + failure check. Vibration is
 * a progressive enhancement: Chromium on Android only, needs a prior user
 * gesture, and must never be the only feedback channel.
 *
 * @param {{ vibrate?: (pattern: number | number[]) => boolean } | null | undefined} navigatorLike
 * @param {number | number[]} pattern
 * @returns {boolean} true when the pattern reached a vibrating implementation
 */
export function haptic(navigatorLike, pattern) {
  if (!navigatorLike || typeof navigatorLike.vibrate !== 'function') return false;
  try {
    return navigatorLike.vibrate(pattern) === true;
  } catch {
    return false;
  }
}
