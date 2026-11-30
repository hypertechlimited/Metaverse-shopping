export const BOTTOM_SHEET = {
  closeMinPx: 56,
  closeLabel: 'बन्द गर्नुहोस् · Close',
  sheetLabel: 'उत्पादन विवरण · Product details',
};

/**
 * Meta line shared with `hoverTip` so sheet and tooltip never disagree.
 * @param {{ price: string, stock: string }} lines
 * @returns {string}
 */
export function sheetMeta(lines) {
  return [lines.price, lines.stock].filter(Boolean).join(' · ');
}

/**
 * Bottom sheet for coarse pointers — the touch replacement for the
 * pointer-following hover tooltip. A native non-modal `<dialog>`: the 3D scene
 * stays live (the sheet is a preview, not a modal), while the browser supplies
 * top layer, backdrop, and semantics. Explicit close button + Esc + tap
 * outside; no hand-rolled focus trap.
 *
 * @param {HTMLElement} host
 * @param {{ onClose?: () => void }} [handlers]
 * @returns {{ show: (lines: { titleNp: string, titleEn: string, price: string, stock: string }) => void, hide: () => void, isOpen: () => boolean, dispose: () => void }}
 */
export function createBottomSheet(host, handlers = {}) {
  const sheet = document.createElement('dialog');
  sheet.className = 'bottom-sheet';
  sheet.setAttribute('aria-label', BOTTOM_SHEET.sheetLabel);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'bottom-sheet-close';
  closeButton.setAttribute('aria-label', BOTTOM_SHEET.closeLabel);
  closeButton.textContent = '×';

  const titleNp = document.createElement('p');
  titleNp.className = 'bottom-sheet-np';
  titleNp.setAttribute('lang', 'ne');
  const titleEn = document.createElement('p');
  titleEn.className = 'bottom-sheet-en';
  const meta = document.createElement('p');
  meta.className = 'bottom-sheet-meta';

  sheet.append(closeButton, titleNp, titleEn, meta);
  host.appendChild(sheet);

  const close = () => {
    if (!sheet.open) return;
    sheet.close();
    if (handlers.onClose) handlers.onClose();
  };

  const onCloseClick = () => close();
  const onKeydown = (/** @type {KeyboardEvent} */ event) => {
    if (event.key === 'Escape') close();
  };
  closeButton.addEventListener('click', onCloseClick);
  document.addEventListener('keydown', onKeydown);

  return {
    show(lines) {
      titleNp.textContent = lines.titleNp;
      titleEn.textContent = lines.titleEn;
      meta.textContent = sheetMeta(lines);
      if (!sheet.open) sheet.show();
      closeButton.focus();
    },
    hide() {
      if (sheet.open) sheet.close();
    },
    isOpen() {
      return sheet.open;
    },
    dispose() {
      closeButton.removeEventListener('click', onCloseClick);
      document.removeEventListener('keydown', onKeydown);
      if (sheet.open) sheet.close();
      sheet.remove();
    },
  };
}
