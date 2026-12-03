/**
 * Product inspector — DOM modal fed by catalog data (the 3D raycast path
 * attaches to it in M4). Esc closes; focus returns to the drawer. M13 adds
 * checkout depth: a qty stepper clamped to what the shelf minus the jhola
 * still allows, available (not shelf) stock, and a jhola-committed note.
 */

import { formatRupees } from '../commerce/pricing.js';

/**
 * @param {HTMLElement} host
 * @param {object} spec
 * @param {import('../commerce/catalog.js').Sku} spec.sku
 * @param {number} spec.vIdx
 * @param {number} spec.available units still addable (shelf stock − jhola committed, all variants)
 * @param {number} spec.inJhola units of this SKU already committed across all variant lines
 * @param {string} spec.image
 * @param {() => void} spec.onClose
 * @param {(sku: import('../commerce/catalog.js').Sku, vIdx: number, qty: number) => boolean} spec.onAdd
 * @param {(sku: import('../commerce/catalog.js').Sku) => void} spec.onLocate
 * @returns {{ dispose: () => void }}
 */
export function createInspector(host, { sku, vIdx, available, inJhola, image, onClose, onAdd, onLocate }) {
  const overlay = document.createElement('div');
  overlay.className = 'inspector';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', sku.nameEn);

  const card = document.createElement('article');
  card.className = 'inspector-card';

  const picture = document.createElement('img');
  picture.className = 'inspector-thumb';
  picture.src = image;
  picture.alt = '';
  picture.width = 96;
  picture.height = 96;
  picture.decoding = 'async';
  card.appendChild(picture);

  const nameNp = document.createElement('h2');
  nameNp.className = 'inspector-name-np';
  nameNp.setAttribute('lang', 'ne');
  nameNp.textContent = sku.nameNp;
  card.appendChild(nameNp);

  const nameEn = document.createElement('p');
  nameEn.className = 'inspector-name-en';
  nameEn.textContent = sku.nameEn;
  card.appendChild(nameEn);

  const zone = document.createElement('p');
  zone.className = 'inspector-zone';
  zone.textContent = `ताक · ${sku.zone}`;
  card.appendChild(zone);

  const variantRow = document.createElement('div');
  variantRow.className = 'inspector-variants';
  let selected = vIdx;
  const priceEl = document.createElement('p');
  priceEl.className = 'inspector-price';
  sku.variants.forEach((variant, idx) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'inspector-variant';
    option.setAttribute('aria-pressed', String(idx === selected));
    option.textContent = `${variant.label} · ${formatRupees(variant.price)}`;
    option.addEventListener('click', () => {
      selected = idx;
      for (const button of variantRow.querySelectorAll('.inspector-variant')) {
        button.setAttribute('aria-pressed', String(button === option));
      }
      priceEl.textContent = formatRupees(sku.variants[selected].price);
    });
    variantRow.appendChild(option);
  });
  card.appendChild(variantRow);
  priceEl.textContent = formatRupees(sku.variants[selected].price);
  card.appendChild(priceEl);

  let stock = available;
  let committed = inJhola;
  const stockEl = document.createElement('p');
  stockEl.className = 'inspector-stock';
  const jholaEl = document.createElement('p');
  jholaEl.className = 'inspector-jhola';
  const renderStock = () => {
    stockEl.textContent = stock > 0 ? `स्टक ${stock}` : 'सकियो · Sold out';
    jholaEl.textContent = committed > 0 ? `झोलामा ${committed}` : '';
  };
  renderStock();
  card.append(stockEl, jholaEl);

  const qtyRow = document.createElement('div');
  qtyRow.className = 'inspector-qty-row';
  const qtyLabel = document.createElement('span');
  qtyLabel.className = 'inspector-qty-label';
  qtyLabel.textContent = 'परिमाण · Qty';
  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'inspector-qty-step';
  minusBtn.setAttribute('aria-label', `कम गर्नुहोस् · Less ${sku.nameEn}`);
  minusBtn.textContent = '−';
  const qtyEl = document.createElement('span');
  qtyEl.className = 'inspector-qty';
  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'inspector-qty-step';
  plusBtn.setAttribute('aria-label', `बढी गर्नुहोस् · More ${sku.nameEn}`);
  plusBtn.textContent = '+';
  let qty = 1;
  const renderQty = () => {
    qtyEl.textContent = String(qty);
    minusBtn.disabled = qty <= 1;
    plusBtn.disabled = qty >= stock;
  };
  const stepQty = (/** @type {number} */ delta) => {
    const next = Math.min(Math.max(qty + delta, 1), Math.max(stock, 1));
    if (next === qty) return;
    qty = next;
    renderQty();
  };
  const handleMinus = () => stepQty(-1);
  const handlePlus = () => stepQty(1);
  minusBtn.addEventListener('click', handleMinus);
  plusBtn.addEventListener('click', handlePlus);
  qtyRow.append(qtyLabel, minusBtn, qtyEl, plusBtn);
  renderQty();
  card.appendChild(qtyRow);

  const actions = document.createElement('div');
  actions.className = 'inspector-actions';
  const locateBtn = document.createElement('button');
  locateBtn.type = 'button';
  locateBtn.className = 'inspector-locate';
  locateBtn.textContent = 'कहाँ छ? · Where is it?';
  const locate = () => onLocate(sku);
  locateBtn.addEventListener('click', locate);
  actions.appendChild(locateBtn);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'inspector-add';
  addBtn.textContent = 'झोलामा थप्नुहोस् · Add to jhola';
  addBtn.disabled = stock <= 0;
  const add = () => {
    const ok = onAdd(sku, selected, qty);
    addBtn.classList.toggle('is-blocked', !ok);
    if (ok) {
      stock = Math.max(0, stock - qty);
      committed += qty;
      qty = Math.min(qty, Math.max(stock, 1));
      renderStock();
      renderQty();
      addBtn.disabled = stock <= 0;
    }
  };
  addBtn.addEventListener('click', add);
  actions.appendChild(addBtn);
  card.appendChild(actions);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'inspector-close';
  closeBtn.setAttribute('aria-label', 'बन्द · Close');
  closeBtn.textContent = '×';
  card.appendChild(closeBtn);

  overlay.appendChild(card);
  host.appendChild(overlay);

  const handleKeydown = (/** @type {KeyboardEvent} */ event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  };
  const handleClose = () => onClose();
  document.addEventListener('keydown', handleKeydown, true);
  closeBtn.addEventListener('click', handleClose);
  closeBtn.focus();

  return {
    dispose() {
      document.removeEventListener('keydown', handleKeydown, true);
      closeBtn.removeEventListener('click', handleClose);
      addBtn.removeEventListener('click', add);
      locateBtn.removeEventListener('click', locate);
      minusBtn.removeEventListener('click', handleMinus);
      plusBtn.removeEventListener('click', handlePlus);
      overlay.remove();
    },
  };
}
