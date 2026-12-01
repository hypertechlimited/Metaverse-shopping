/**
 * Multi-tab truth \u2014 the browser-context contract that keeps two tabs from
 * overselling the same shelf unit. Checkouts and restocks run inside a Web
 * Locks critical section that re-reads fresh stock from shared localStorage;
 * committed changes are broadcast so sibling tabs re-sync within a frame.
 * Every API degrades fail-soft: no LockManager runs the task unlocked, no
 * BroadcastChannel falls back to `storage` events, and malformed payloads
 * are ignored. Only actions mutate the store; this module never touches it.
 */

const STOCK_LOCK = 'sagarmatha-stock-v1';
export const STOCK_CHANNEL = 'sagarmatha-stock-v1';
const STORAGE_KEY = 'sagarmatha_metaverse_v3';

/** @returns {LockManager | null} */
function detectLocks() {
  if (typeof navigator === 'undefined') return null;
  const locks = /** @type {{ locks?: LockManager }} */ (navigator).locks;
  return locks ?? null;
}

/**
 * @template T
 * @param {() => T | Promise<T>} task critical section \u2014 re-read stock, validate, commit
 * @param {LockManager | null} [locks] injectable lock manager for tests
 * @returns {Promise<T>}
 */
export function withStockLock(task, locks = detectLocks()) {
  if (!locks || typeof locks.request !== 'function') {
    return Promise.resolve().then(task);
  }
  try {
    return /** @type {Promise<T>} */ (locks.request(STOCK_LOCK, /** @type {LockGrantedCallback<T>} */ (task)));
  } catch {
    return Promise.resolve().then(task);
  }
}

/**
 * Structural equality for stock maps \u2014 guards the remote-apply path so a
 * re-persisted identical map can never ping-pong between tabs.
 *
 * @param {Record<string, number>} a
 * @param {Record<string, number>} b
 * @returns {boolean}
 */
export function sameStockMap(a, b) {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => a[key] === b[key]);
}

/**
 * @param {{ onRemoteStock?: (stockMap: Record<string, number>) => void, channelFactory?: typeof BroadcastChannel | null, win?: Window | null }} [options]
 * @returns {{ publish: (stockMap: Record<string, number>) => boolean, dispose: () => void }}
 */
export function createStockSync(options = {}) {
  const { onRemoteStock, channelFactory, win } = options;
  if (typeof onRemoteStock !== 'function') throw new Error('stock sync requires onRemoteStock');
  let closed = false;
  const targetWindow = win ?? (typeof window !== 'undefined' ? window : null);
  const BroadcastCtor = channelFactory !== undefined
    ? channelFactory
    : /** @type {typeof BroadcastChannel | null} */ (typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null);

  /** @type {BroadcastChannel | null} */
  let channel = null;
  if (BroadcastCtor) {
    try {
      channel = new BroadcastCtor(STOCK_CHANNEL);
      channel.onmessage = (event) => {
        if (closed) return;
        const data = /** @type {Record<string, unknown>} */ (event.data);
        if (data && data.type === 'stock' && data.stockMap && typeof data.stockMap === 'object') {
          onRemoteStock(/** @type {Record<string, number>} */ (data.stockMap));
        }
      };
    } catch {
      channel = null;
    }
  }

  const handleStorage = (/** @type {StorageEvent} */ event) => {
    if (closed || event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = /** @type {Record<string, unknown>} */ (JSON.parse(event.newValue));
      if (parsed && parsed.stockMap && typeof parsed.stockMap === 'object') {
        onRemoteStock(/** @type {Record<string, number>} */ (parsed.stockMap));
      }
    } catch {
      /* malformed payload ignored */
    }
  };
  if (!channel && targetWindow) {
    targetWindow.addEventListener('storage', handleStorage);
  }

  return {
    /** @param {Record<string, number>} stockMap @returns {boolean} false when no channel is available */
    publish(stockMap) {
      if (closed || !channel || stockMap === null || typeof stockMap !== 'object') return false;
      try {
        channel.postMessage({ type: 'stock', stockMap });
        return true;
      } catch {
        return false;
      }
    },
    dispose() {
      closed = true;
      if (channel) {
        channel.onmessage = null;
        try {
          channel.close();
        } catch {
          /* already closed */
        }
        channel = null;
      } else if (targetWindow) {
        targetWindow.removeEventListener('storage', handleStorage);
      }
    },
  };
}
