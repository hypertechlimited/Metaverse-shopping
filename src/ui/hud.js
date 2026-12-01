/**
 * HUD commerce strip: jhola (cart) button with count badge and live subtotal,
 * plus the pasale-side stock-room entry. Hidden on the landing screen via
 * `body[data-mode]`; pointers are enabled only on the buttons themselves (the
 * #hud host is pointer-events: none).
 */

import { formatRupees } from '../commerce/pricing.js';
import { langButtonLabel } from './lang.js';

export const HUD = {
  badgeMax: 99,
};

/**
 * @param {HTMLElement} host
 * @param {{ onCartClick: () => void, onStockClick: () => void, onLangClick: () => void }} handlers
 * @returns {{ setCart: (count: number, subtotal: number) => void, setLang: (mode: 'both' | 'ne' | 'en') => void, dispose: () => void }}
 */
export function createHud(host, { onCartClick, onStockClick, onLangClick }) {
  if (typeof onCartClick !== 'function') throw new Error('hud requires onCartClick');
  if (typeof onStockClick !== 'function') throw new Error('hud requires onStockClick');
  if (typeof onLangClick !== 'function') throw new Error('hud requires onLangClick');

  const strip = document.createElement('div');
  strip.className = 'hud-commerce';

  const langButton = document.createElement('button');
  langButton.type = 'button';
  langButton.className = 'hud-lang';
  langButton.setAttribute('aria-label', 'भाषा · Language display');
  const langLabel = document.createElement('span');
  langLabel.className = 'hud-lang-label';
  langButton.appendChild(langLabel);
  const handleLangClick = () => onLangClick();
  langButton.addEventListener('click', handleLangClick);
  strip.appendChild(langButton);

  const stockButton = document.createElement('button');
  stockButton.type = 'button';
  stockButton.className = 'hud-stock';
  stockButton.setAttribute('aria-label', 'स्टक रुम खोल्नुहोस् · Open the stock room');

  const stockIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  stockIcon.setAttribute('viewBox', '0 0 24 24');
  stockIcon.setAttribute('aria-hidden', 'true');
  stockIcon.classList.add('hud-stock-icon');
  const stockPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  stockPath.setAttribute('d', 'M12 2 3 6.2v11.6L12 22l9-4.2V6.2L12 2Zm0 2.2 6.2 2.9L12 10 5.8 7.1 12 4.2ZM5 8.9l6 2.8v7.7l-6-2.8V8.9Zm8 10.5v-7.7l6-2.8v7.7l-6 2.8Z');
  stockIcon.appendChild(stockPath);
  stockButton.appendChild(stockIcon);

  const stockLabel = document.createElement('span');
  stockLabel.className = 'hud-stock-label';
  stockLabel.textContent = 'स्टक';
  stockButton.appendChild(stockLabel);

  const handleStockClick = () => onStockClick();
  stockButton.addEventListener('click', handleStockClick);
  strip.appendChild(stockButton);

  const cartButton = document.createElement('button');
  cartButton.type = 'button';
  cartButton.className = 'hud-cart';
  cartButton.setAttribute('aria-label', 'झोला खोल्नुहोस् · Open the jhola');

  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.classList.add('hud-cart-icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M7 9V7a5 5 0 0 1 10 0v2h2.2a1 1 0 0 1 1 .88l1 8A2 2 0 0 1 19.21 20H4.79a2 2 0 0 1-1.99-2.12l1-8A1 1 0 0 1 4.8 9Zm2 0h6V7a3 3 0 0 0-6 0Z');
  icon.appendChild(path);
  cartButton.appendChild(icon);

  const badge = document.createElement('span');
  badge.className = 'hud-cart-badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = '0';
  cartButton.appendChild(badge);

  const subtotalEl = document.createElement('span');
  subtotalEl.className = 'hud-cart-subtotal';
  subtotalEl.textContent = formatRupees(0);
  cartButton.appendChild(subtotalEl);

  const label = document.createElement('span');
  label.className = 'hud-cart-label';
  label.textContent = 'झोला';
  cartButton.appendChild(label);

  const handleClick = () => onCartClick();
  cartButton.addEventListener('click', handleClick);
  strip.appendChild(cartButton);
  host.appendChild(strip);

  return {
    /** @param {number} count @param {number} subtotal */
    setCart(count, subtotal) {
      badge.textContent = count > HUD.badgeMax ? `${HUD.badgeMax}+` : String(count);
      badge.classList.toggle('is-empty', count === 0);
      subtotalEl.textContent = formatRupees(subtotal);
    },
    /** @param {'both' | 'ne' | 'en'} mode */
    setLang(mode) {
      langLabel.textContent = langButtonLabel(mode);
    },
    dispose() {
      langButton.removeEventListener('click', handleLangClick);
      stockButton.removeEventListener('click', handleStockClick);
      cartButton.removeEventListener('click', handleClick);
      strip.remove();
    },
  };
}
