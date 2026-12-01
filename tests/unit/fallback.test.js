import { describe, it, expect } from 'vitest';
import { FALLBACK, renderFallbackCatalog } from '../../src/ui/fallback.js';

describe('fallback catalog constants', () => {
  it('is Devanagari-first with an honest capability explanation', () => {
    expect(FALLBACK.title).toContain('सगरमाथा');
    expect(FALLBACK.catalogLabel).toContain('सूची');
    expect(FALLBACK.intro).toContain('WebGL2');
  });

  it('labels sold-out stock bilingually', () => {
    expect(FALLBACK.stockLabel(0)).toContain('सकियो');
    expect(FALLBACK.stockLabel(12)).toContain('12');
    expect(FALLBACK.stockLabel(12)).not.toContain('सकियो');
  });
});

describe('renderFallbackCatalog contract', () => {
  it('rejects a missing stockMap before touching the DOM', () => {
    expect(() => renderFallbackCatalog(/** @type {any} */ (null), { stockMap: /** @type {any} */ (null) })).toThrow();
    expect(() => renderFallbackCatalog(/** @type {any} */ ({}), { stockMap: /** @type {any} */ ('nope') })).toThrow();
  });
});
