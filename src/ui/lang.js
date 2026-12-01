/**
 * Language display modes — the shopper-side preference for how much of the
 * bilingual (Devanagari-first) UI to show. `both` is the authored default;
 * `ne`/`en` collapse split name pairs to a single language via
 * `body[data-lang]` CSS. Combined labels already carry both scripts, so every
 * mode stays readable (fail-soft by construction).
 */

export const LANG_MODES = /** @type {const} */ ({ BOTH: 'both', NE: 'ne', EN: 'en' });

/** @type {Array<'both' | 'ne' | 'en'>} display order of the toggle cycle */
export const LANG_CYCLE = ['both', 'ne', 'en'];

export const DEFAULT_LANG = /** @type {'both' | 'ne' | 'en'} */ ('both');

/**
 * @param {unknown} raw persisted or incoming value
 * @returns {'both' | 'ne' | 'en'}
 */
export function normalizeLang(raw) {
  return raw === LANG_MODES.NE || raw === LANG_MODES.EN ? raw : DEFAULT_LANG;
}

/** @param {'both' | 'ne' | 'en'} mode @returns {'both' | 'ne' | 'en'} */
export function nextLangMode(mode) {
  const index = LANG_CYCLE.indexOf(normalizeLang(mode));
  return LANG_CYCLE[(index + 1) % LANG_CYCLE.length];
}

/** @param {'both' | 'ne' | 'en'} mode @returns {string} HUD toggle label */
export function langButtonLabel(mode) {
  const current = normalizeLang(mode);
  if (current === LANG_MODES.NE) return 'ने';
  if (current === LANG_MODES.EN) return 'EN';
  return 'ने·EN';
}
