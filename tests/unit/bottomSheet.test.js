import { describe, it, expect } from 'vitest';
import { BOTTOM_SHEET, sheetMeta } from '../../src/ui/bottomSheet.js';
import { HOVER_TIP, tipLines } from '../../src/ui/hoverTip.js';
import { getSku } from '../../src/commerce/catalog.js';
import { formatRupees } from '../../src/commerce/pricing.js';

describe('bottom sheet constants', () => {
  it('close target meets the 56 px money-path rule', () => {
    expect(BOTTOM_SHEET.closeMinPx).toBeGreaterThanOrEqual(56);
  });

  it('labels are bilingual Devanagari-first', () => {
    expect(BOTTOM_SHEET.closeLabel).toContain('बन्द');
    expect(BOTTOM_SHEET.sheetLabel).toContain('उत्पादन');
  });
});

describe('sheet meta parity with the hover tooltip', () => {
  it('assembles the identical meta line from the same tipLines payload', () => {
    const sku = getSku('waiwai-5pack');
    const lines = tipLines(sku, 12, formatRupees(getSku('waiwai-5pack').variants[0].price));
    expect(sheetMeta(lines)).toBe(`${formatRupees(sku.variants[0].price)} · ${HOVER_TIP.stockLabel(12)}`);
  });

  it('drops empty segments (sold-out stock label always renders)', () => {
    expect(sheetMeta({ price: '', stock: 'स्टक सकियो' })).toBe('स्टक सकियो');
    expect(sheetMeta({ price: 'रू 55', stock: '' })).toBe('रू 55');
  });
});
