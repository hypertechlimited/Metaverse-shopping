import { CATALOG } from '../commerce/catalog.js';
import { formatRupees } from '../commerce/pricing.js';

export const FALLBACK = {
  title: 'सगरमाथा कर्नर पसल',
  intro: 'Your browser cannot display the 3D shop because WebGL2 is unavailable. The full catalog remains below.',
  catalogLabel: 'पसलको सूची · Shop catalog',
  stockLabel: (/** @type {number} */ stock) => (stock > 0 ? `स्टकमा · ${stock} in stock` : 'स्टक सकियो · Sold out'),
};

/**
 * The no-WebGL2 degradation path: the same catalog truth the 3D scene reads,
 * rendered as a plain zone-grouped DOM list. Read-only — checkout requires the
 * interactive scene, so the list presents prices and stock without cart
 * machinery that could strand a stale jhola.
 *
 * @param {HTMLElement} host
 * @param {{ stockMap: Record<string, number> }} spec
 * @returns {() => void} dispose
 */
export function renderFallbackCatalog(host, { stockMap }) {
  if (typeof stockMap !== 'object' || stockMap === null) {
    throw new Error('fallback catalog requires a stockMap');
  }

  const card = document.createElement('div');
  card.className = 'fallback-card';

  const title = document.createElement('h1');
  title.setAttribute('lang', 'ne');
  title.textContent = FALLBACK.title;

  const intro = document.createElement('p');
  intro.textContent = FALLBACK.intro;

  const catalogHeading = document.createElement('h2');
  catalogHeading.setAttribute('lang', 'ne');
  catalogHeading.textContent = FALLBACK.catalogLabel;

  card.append(title, intro, catalogHeading);

  /** @type {string[]} */
  const zoneOrder = [];
  for (const sku of CATALOG) {
    if (!zoneOrder.includes(sku.zone)) zoneOrder.push(sku.zone);
  }
  for (const zone of zoneOrder) {
    const section = document.createElement('section');
    section.className = 'fallback-zone';

    const zoneName = document.createElement('h3');
    zoneName.textContent = zone;

    const list = document.createElement('ul');
    for (const sku of CATALOG.filter((entry) => entry.zone === zone)) {
      const stock = stockMap[sku.id] ?? 0;
      const row = document.createElement('li');
      row.className = 'fallback-row';
      if (stock === 0) row.classList.add('is-sold-out');

      const nameNp = document.createElement('span');
      nameNp.className = 'fallback-name-np';
      nameNp.setAttribute('lang', 'ne');
      nameNp.textContent = sku.nameNp;

      const nameEn = document.createElement('span');
      nameEn.className = 'fallback-name-en';
      nameEn.textContent = sku.nameEn;

      const variants = document.createElement('span');
      variants.className = 'fallback-variants';
      variants.textContent = sku.variants
        .map((variant) => `${variant.label} ${formatRupees(variant.price)}`)
        .join(' · ');

      const stockBadge = document.createElement('span');
      stockBadge.className = 'fallback-stock';
      stockBadge.textContent = FALLBACK.stockLabel(stock);

      row.append(nameNp, nameEn, variants, stockBadge);
      list.appendChild(row);
    }

    section.append(zoneName, list);
    card.appendChild(section);
  }

  host.appendChild(card);

  return () => {
    card.remove();
  };
}
