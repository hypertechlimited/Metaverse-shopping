import { describe, it, expect } from 'vitest';
import { filterCatalog, CATALOG_ZONES, ZONE_LABELS } from '../../src/ui/catalogDrawer.js';
import { CATALOG } from '../../src/commerce/catalog.js';

describe('catalog filter', () => {
  it('returns everything in catalog order for an empty query on all zones', () => {
    expect(filterCatalog(CATALOG, '', 'all')).toHaveLength(17);
    expect(filterCatalog(CATALOG, '   ', 'all')).toHaveLength(17);
  });

  it('matches English names case-insensitively', () => {
    const hits = filterCatalog(CATALOG, 'wai wai', 'all');
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe('waiwai-5pack');
    expect(filterCatalog(CATALOG, 'RICE', 'all')[0].id).toBe('marsyangdi-rice-5kg');
  });

  it('matches Devanagari names by exact substring', () => {
    const hits = filterCatalog(CATALOG, 'चिया', 'all');
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe('ilam-tea-250g');
  });

  it('pins a zone before matching', () => {
    const backRack = filterCatalog(CATALOG, '', 'Back Rack');
    expect(backRack).toHaveLength(7);
    expect(backRack.every((sku) => sku.zone === 'Back Rack')).toBe(true);
    expect(filterCatalog(CATALOG, 'rice', 'Back Rack')).toHaveLength(0);
  });

  it('returns an empty result for gibberish', () => {
    expect(filterCatalog(CATALOG, 'zzzz', 'all')).toHaveLength(0);
  });
});

describe('zone chips', () => {
  it('exposes the four merchandising zones with bilingual labels', () => {
    expect(CATALOG_ZONES).toEqual(['Counter', 'Back Rack', 'Front Pedi', 'Corner']);
    for (const zone of CATALOG_ZONES) {
      expect(ZONE_LABELS[zone]).toMatch(/\S+ · \S+/);
    }
  });
});
