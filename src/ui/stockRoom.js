/**
 * Pasale Dai's stock room \u2014 the shopkeeper-side drawer: per-SKU shelf counts
 * with low-stock highlights, restock entry, the movement ledger history and
 * the archived-order shelf. Mirrors the catalog drawer structure so the two
 * sides of the counter read as one shop. Never mutates commerce state
 * itself \u2014 restock dispatches through main.js store actions under the stock
 * lock.
 */

import { CATALOG } from '../commerce/catalog.js';
import { isLowStock } from '../commerce/ledger.js';

const ZONE_ORDER = ['Counter', 'Back Rack', 'Front Pedi', 'Corner'];

/** @type {Record<string, string>} */
const ZONE_LABELS = {
  Counter: 'काउन्टर · Counter',
  'Back Rack': 'पछाडिको ताक · Back Rack',
  'Front Pedi': 'अगाडिको पेडी · Front Pedi',
  Corner: 'कुनो · Corner',
};

export const STOCK_ROOM = {
  restockMax: 99,
  historyLimit: 50,
  billLimit: 20,
};

/** @type {Record<string, string>} */
export const MOVEMENT_KIND_LABELS = {
  initial: 'सुरु · Initial',
  restock: 'पुनःभरण · Restock',
  sale: 'बिक्री · Sale',
};

/** @param {string} kind @returns {string} */
export function movementLabel(kind) {
  return MOVEMENT_KIND_LABELS[kind] ?? kind;
}

/**
 * @param {HTMLElement} host
 * @param {object} handlers
 * @param {(id: string) => number} handlers.stockOf
 * @param {(id: string, qty: number) => Promise<boolean>} handlers.onRestock
 * @param {() => import('../commerce/ledger.js').Movement[]} handlers.getMovements
 * @param {() => import('../commerce/bill.js').Bill[]} handlers.getBills
 * @param {(bill: import('../commerce/bill.js').Bill) => void} handlers.onOpenBill
 * @returns {{ open: () => void, close: () => void, isOpen: () => boolean, refresh: () => void, dispose: () => void }}
 */
export function createStockRoom(host, { stockOf, onRestock, getMovements, getBills, onOpenBill }) {
  const aside = document.createElement('aside');
  aside.className = 'stock-room';
  aside.setAttribute('role', 'dialog');
  aside.setAttribute('aria-label', 'स्टक रुम · Stock room');
  aside.hidden = true;

  const header = document.createElement('header');
  header.className = 'stock-header';
  const title = document.createElement('h2');
  title.setAttribute('lang', 'ne');
  title.textContent = 'स्टक रुम';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'stock-close';
  closeBtn.setAttribute('aria-label', 'बन्द · Close stock room');
  closeBtn.textContent = '×';
  header.append(title, closeBtn);
  aside.appendChild(header);

  const scroll = document.createElement('div');
  scroll.className = 'stock-scroll';
  aside.appendChild(scroll);

  const list = document.createElement('div');
  list.className = 'stock-list';
  scroll.appendChild(list);

  const historyTitle = document.createElement('h3');
  historyTitle.className = 'stock-section-title';
  historyTitle.setAttribute('lang', 'ne');
  historyTitle.textContent = 'खाता · Movement history';
  scroll.appendChild(historyTitle);

  const history = document.createElement('ul');
  history.className = 'stock-movements';
  scroll.appendChild(history);

  const ordersTitle = document.createElement('h3');
  ordersTitle.className = 'stock-section-title';
  ordersTitle.setAttribute('lang', 'ne');
  ordersTitle.textContent = 'पुराना बिल · Archived orders';
  scroll.appendChild(ordersTitle);

  const orders = document.createElement('ul');
  orders.className = 'stock-orders';
  scroll.appendChild(orders);

  host.appendChild(aside);

  const handleKeydown = (/** @type {KeyboardEvent} */ event) => {
    if (event.key === 'Escape') close();
  };
  const handleClose = () => close();
  closeBtn.addEventListener('click', handleClose);

  /** @param {string} skuId @returns {HTMLElement} */
  function buildRow(skuId) {
    const sku = CATALOG.find((entry) => entry.id === skuId);
    if (!sku) throw new Error(`unknown sku id: ${skuId}`);
    const row = document.createElement('div');
    row.className = 'stock-row';
    row.dataset.sku = sku.id;

    const names = document.createElement('span');
    names.className = 'stock-names';
    const nameNp = document.createElement('span');
    nameNp.className = 'stock-name-np';
    nameNp.setAttribute('lang', 'ne');
    nameNp.textContent = sku.nameNp;
    const nameEn = document.createElement('span');
    nameEn.className = 'stock-name-en';
    nameEn.textContent = sku.nameEn;
    names.append(nameNp, nameEn);

    const badge = document.createElement('span');
    badge.className = 'stock-badge';

    const controls = document.createElement('div');
    controls.className = 'stock-restock';
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'stock-qty';
    input.min = '1';
    input.max = String(STOCK_ROOM.restockMax);
    input.value = '10';
    input.setAttribute('aria-label', `${sku.nameEn} restock qty`);
    const restockBtn = document.createElement('button');
    restockBtn.type = 'button';
    restockBtn.className = 'stock-restock-btn';
    restockBtn.textContent = '+ राख्नुहोस्';
    restockBtn.addEventListener('click', async () => {
      const qty = Number(input.value);
      const ok = await onRestock(sku.id, qty);
      row.classList.toggle('is-blocked', !ok);
      renderAll();
    });
    controls.append(input, restockBtn);

    row.append(names, badge, controls);
    return row;
  }

  function renderList() {
    list.textContent = '';
    for (const zone of ZONE_ORDER) {
      const heading = document.createElement('h3');
      heading.className = 'stock-zone';
      heading.setAttribute('lang', 'ne');
      heading.textContent = ZONE_LABELS[zone];
      list.appendChild(heading);
      for (const sku of CATALOG.filter((entry) => entry.zone === zone)) {
        const row = buildRow(sku.id);
        const badge = /** @type {HTMLElement} */ (row.querySelector('.stock-badge'));
        const current = stockOf(sku.id);
        badge.textContent = `${current} / ${sku.stock}`;
        if (isLowStock(sku.id, current)) row.classList.add('is-low');
        list.appendChild(row);
      }
    }
  }

  function renderHistory() {
    history.textContent = '';
    const movements = getMovements().slice(0, STOCK_ROOM.historyLimit);
    if (movements.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'stock-empty';
      empty.textContent = 'खाता खाली छ · No movements yet';
      history.appendChild(empty);
      return;
    }
    for (const movement of movements) {
      const row = document.createElement('li');
      row.className = 'stock-movement';
      row.dataset.kind = movement.kind;
      const name = document.createElement('span');
      name.className = 'stock-movement-name';
      name.setAttribute('lang', 'ne');
      const sku = CATALOG.find((entry) => entry.id === movement.skuId);
      name.textContent = sku ? sku.nameNp : movement.skuId;
      const detail = document.createElement('span');
      detail.className = 'stock-movement-detail';
      detail.textContent = `${movement.delta > 0 ? '+' : ''}${movement.delta} · ${movementLabel(movement.kind)}`;
      row.append(name, detail);
      history.appendChild(row);
    }
  }

  function renderOrders() {
    orders.textContent = '';
    const bills = getBills().slice(0, STOCK_ROOM.billLimit);
    if (bills.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'stock-empty';
      empty.textContent = 'अझै बिल छैन · No archived orders yet';
      orders.appendChild(empty);
      return;
    }
    for (const bill of bills) {
      const row = document.createElement('li');
      row.className = 'stock-order';
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'stock-order-open';
      const date = new Date(bill.dateIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
      open.textContent = `${bill.orderId} · ${date}`;
      open.addEventListener('click', () => onOpenBill(bill));
      row.appendChild(open);
      orders.appendChild(row);
    }
  }

  function renderAll() {
    renderList();
    renderHistory();
    renderOrders();
  }

  function open() {
    if (!aside.hidden) return;
    renderAll();
    aside.hidden = false;
    document.addEventListener('keydown', handleKeydown);
    closeBtn.focus();
  }

  function close() {
    if (aside.hidden) return;
    aside.hidden = true;
    document.removeEventListener('keydown', handleKeydown);
  }

  return {
    open,
    close,
    isOpen: () => !aside.hidden,
    refresh() {
      if (aside.hidden) return;
      renderAll();
    },
    dispose() {
      document.removeEventListener('keydown', handleKeydown);
      closeBtn.removeEventListener('click', handleClose);
      aside.remove();
    },
  };
}
