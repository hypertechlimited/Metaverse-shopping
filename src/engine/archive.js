/**
 * Durable archive — IndexedDB persistence for the movement ledger and
 * archived bills, behind a fail-soft contract: every operation resolves
 * instead of throwing, and when IndexedDB is unavailable (private mode,
 * quota, corrupt upgrade) the archive degrades to in-memory arrays so the
 * pasal keeps working for the session. Phase S swaps the driver, not the
 * call sites.
 */

/** @typedef {import('../commerce/ledger.js').Movement} Movement */
/** @typedef {import('../commerce/bill.js').Bill} Bill */

const DB_NAME = 'sagarmatha_archive_v1';
const DB_VERSION = 1;
const MOVEMENTS_STORE = 'movements';
const BILLS_STORE = 'bills';

/** @typedef {{ appendMovements: (movements: Movement[]) => Promise<boolean>, listMovements: (limit?: number) => Promise<Movement[]>, archiveBill: (bill: Bill) => Promise<boolean>, listBills: (limit?: number) => Promise<Bill[]>, dispose: () => void }} Archive */

/**
 * @param {IDBFactory} factory
 * @returns {Promise<IDBDatabase>}
 */
function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MOVEMENTS_STORE)) {
        db.createObjectStore(MOVEMENTS_STORE, { autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(BILLS_STORE)) {
        db.createObjectStore(BILLS_STORE, { keyPath: 'orderId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('archive open failed'));
    request.onblocked = () => reject(new Error('archive open blocked'));
  });
}

/**
 * @param {IDBDatabase} db
 * @param {string} storeName
 * @param {IDBTransactionMode} mode
 * @param {(store: IDBObjectStore) => IDBRequest | null} action
 * @returns {Promise<IDBRequest | null>}
 */
function runTransaction(db, storeName, mode, action) {
  return new Promise((resolve, reject) => {
    let request = /** @type {IDBRequest | null} */ (null);
    try {
      const tx = db.transaction(storeName, mode);
      request = action(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request);
      tx.onabort = () => reject(tx.error ?? new Error('archive transaction aborted'));
      tx.onerror = () => reject(tx.error ?? new Error('archive transaction failed'));
    } catch (error) {
      reject(error instanceof Error ? error : new Error('archive transaction threw'));
    }
  });
}

/** @param {IDBRequest | null} request @returns {unknown[]} */
function requestResult(request) {
  const raw = request ? /** @type {unknown[]} */ (request.result) : [];
  return Array.isArray(raw) ? raw : [];
}

/**
 * @param {IDBFactory | null} [database] injectable factory for tests
 * @returns {Archive}
 */
export function createArchive(database = null) {
  const factory = database ?? (typeof indexedDB !== 'undefined' ? indexedDB : null);

  /** @type {IDBDatabase | null} */
  let db = null;
  /** @type {Promise<IDBDatabase | null> | null} */
  let opening = null;
  let disposed = false;

  /** @type {Movement[]} */
  const memoryMovements = [];
  /** @type {Map<string, Bill>} */
  const memoryBills = new Map();

  /** @returns {Promise<IDBDatabase | null>} null when persistence is unavailable */
  function ensureDb() {
    if (db) return Promise.resolve(db);
    if (opening) return opening;
    if (!factory || disposed) return Promise.resolve(null);
    opening = openDatabase(factory)
      .then((opened) => {
        db = opened;
        return db;
      })
      .catch(() => {
        opening = null;
        return null;
      });
    return opening;
  }

  /**
   * @param {Movement[]} movements
   * @returns {Promise<boolean>} false when only held in memory
   */
  async function appendMovements(movements) {
    if (!Array.isArray(movements) || movements.length === 0) return false;
    memoryMovements.push(...movements);
    const handle = await ensureDb();
    if (!handle) return false;
    try {
      await runTransaction(handle, MOVEMENTS_STORE, 'readwrite', (store) => {
        for (const movement of movements) store.put(movement);
        return null;
      });
      return true;
    } catch {
      return false;
    }
  }

  /** @param {number} [limit] @returns {Promise<Movement[]>} latest first */
  async function listMovements(limit = 50) {
    const handle = await ensureDb();
    if (!handle) {
      return memoryMovements.slice(-limit).reverse();
    }
    try {
      const request = await runTransaction(handle, MOVEMENTS_STORE, 'readonly', (store) => store.getAll());
      const rows = /** @type {Movement[]} */ (requestResult(request).filter((row) => row !== null && typeof row === 'object'));
      rows.sort((a, b) => b.ts - a.ts);
      return rows.slice(0, Math.max(0, limit));
    } catch {
      return memoryMovements.slice(-limit).reverse();
    }
  }

  /** @param {Bill} bill @returns {Promise<boolean>} false when only held in memory */
  async function archiveBill(bill) {
    if (bill === null || typeof bill !== 'object' || typeof bill.orderId !== 'string') return false;
    memoryBills.set(bill.orderId, bill);
    const handle = await ensureDb();
    if (!handle) return false;
    try {
      await runTransaction(handle, BILLS_STORE, 'readwrite', (store) => store.put(bill));
      return true;
    } catch {
      return false;
    }
  }

  /** @param {number} [limit] @returns {Promise<Bill[]>} latest first */
  async function listBills(limit = 20) {
    const handle = await ensureDb();
    if (!handle) {
      return Array.from(memoryBills.values())
        .sort((a, b) => (a.dateIso < b.dateIso ? 1 : -1))
        .slice(0, Math.max(0, limit));
    }
    try {
      const request = await runTransaction(handle, BILLS_STORE, 'readonly', (store) => store.getAll());
      const rows = /** @type {Bill[]} */ (requestResult(request).filter((row) => row !== null && typeof row === 'object'));
      rows.sort((a, b) => (a.dateIso < b.dateIso ? 1 : -1));
      return rows.slice(0, Math.max(0, limit));
    } catch {
      return Array.from(memoryBills.values())
        .sort((a, b) => (a.dateIso < b.dateIso ? 1 : -1))
        .slice(0, Math.max(0, limit));
    }
  }

  function dispose() {
    disposed = true;
    memoryMovements.length = 0;
    memoryBills.clear();
    if (db) {
      try {
        db.close();
      } catch {
        /* already closed */
      }
      db = null;
    }
    opening = null;
  }

  return { appendMovements, listMovements, archiveBill, listBills, dispose };
}
