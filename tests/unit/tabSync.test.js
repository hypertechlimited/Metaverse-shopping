import { describe, it, expect, vi } from 'vitest';
import { withStockLock, createStockSync, sameStockMap, STOCK_CHANNEL } from '../../src/engine/tabSync.js';

describe('withStockLock', () => {
  it('runs the task under the named lock and returns its value', async () => {
    const request = vi.fn((/** @type {string} */ _name, /** @type {() => any} */ callback) => callback());
    const result = await withStockLock(() => 42, /** @type {any} */ ({ request }));
    expect(result).toBe(42);
    expect(request).toHaveBeenCalledWith('sagarmatha-stock-v1', expect.any(Function));
  });

  it('serializes competing critical sections', async () => {
    let active = 0;
    let peak = 0;
    let tail = Promise.resolve();
    const request = (/** @type {string} */ _name, /** @type {() => Promise<any>} */ callback) => {
      const run = tail.then(async () => {
        active += 1;
        peak = Math.max(peak, active);
        try {
          await callback();
        } finally {
          active -= 1;
        }
      });
      tail = run.catch(() => {});
      return run;
    };
    const task = () => new Promise((resolve) => { setTimeout(resolve, 5); });
    await Promise.all([
      withStockLock(task, /** @type {any} */ ({ request })),
      withStockLock(task, /** @type {any} */ ({ request })),
    ]);
    expect(peak).toBe(1);
  });

  it('propagates task failures without retrying', async () => {
    const request = vi.fn((/** @type {string} */ _name, /** @type {() => any} */ callback) => Promise.resolve(callback()));
    await expect(
      withStockLock(() => { throw new Error('oversell'); }, /** @type {any} */ ({ request })),
    ).rejects.toThrow('oversell');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('runs unlocked and fail-soft when no lock manager exists', async () => {
    await expect(withStockLock(() => 'done', null)).resolves.toBe('done');
    const throwing = /** @type {any} */ ({ request: () => { throw new Error('unsupported'); } });
    await expect(withStockLock(() => 'fallback', throwing)).resolves.toBe('fallback');
  });
});

describe('sameStockMap', () => {
  it('detects structural equality and differences', () => {
    expect(sameStockMap({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(sameStockMap({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameStockMap({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameStockMap({}, {})).toBe(true);
  });
});

describe('createStockSync', () => {
  it('requires an onRemoteStock handler', () => {
    expect(() => createStockSync({ channelFactory: null, win: null })).toThrow(/onRemoteStock/);
  });

  it('delivers published stock maps to sibling handlers, not to self', () => {
    /** @type {any[]} */
    const channels = [];
    class FakeChannel {
      /** @param {string} name */
      constructor(name) {
        this.name = name;
        this.onmessage = null;
        channels.push(this);
      }
      /** @param {unknown} data */
      postMessage(data) {
        for (const channel of channels) {
          if (channel === this) continue;
          channel.onmessage?.(/** @type {any} */ ({ data }));
        }
      }
      close() { this.closed = true; }
    }
    const remoteA = vi.fn();
    const remoteB = vi.fn();
    const syncA = createStockSync({ onRemoteStock: remoteA, channelFactory: /** @type {any} */ (FakeChannel), win: null });
    const syncB = createStockSync({ onRemoteStock: remoteB, channelFactory: /** @type {any} */ (FakeChannel), win: null });
    expect(channels.every((channel) => channel.name === STOCK_CHANNEL)).toBe(true);

    expect(syncA.publish({ 'waiwai-5pack': 47 })).toBe(true);
    expect(remoteA).not.toHaveBeenCalled();
    expect(remoteB).toHaveBeenCalledWith({ 'waiwai-5pack': 47 });

    syncA.dispose();
    syncB.dispose();
  });

  it('ignores malformed and non-stock payloads', () => {
    /** @type {any} */
    let sibling = null;
    class FakeChannel {
      constructor() { /** @type {any} */ (this).onmessage = null; sibling = this; }
    }
    const onRemoteStock = vi.fn();
    const sync = createStockSync({ onRemoteStock, channelFactory: /** @type {any} */ (FakeChannel), win: null });
    sibling.onmessage({ data: { type: 'stock' } });
    sibling.onmessage({ data: { type: 'other', stockMap: { a: 1 } } });
    sibling.onmessage({ data: 'junk' });
    expect(onRemoteStock).not.toHaveBeenCalled();
    sync.dispose();
  });

  it('stops delivering after dispose', () => {
    /** @type {any[]} */
    const channels = [];
    class FakeChannel {
      constructor() { /** @type {any} */ (this).onmessage = null; channels.push(this); }
      /** @param {unknown} data */
      postMessage(data) {
        for (const channel of channels) {
          if (channel === this) continue;
          channel.onmessage?.({ data });
        }
      }
      close() {}
    }
    const onRemoteStock = vi.fn();
    const syncA = createStockSync({ onRemoteStock, channelFactory: /** @type {any} */ (FakeChannel), win: null });
    const syncB = createStockSync({ onRemoteStock: vi.fn(), channelFactory: /** @type {any} */ (FakeChannel), win: null });
    syncB.dispose();
    expect(syncA.publish({ a: 1 })).toBe(true);
    expect(onRemoteStock).not.toHaveBeenCalled();
    syncA.dispose();
    expect(syncA.publish({ a: 2 })).toBe(false);
  });

  it('falls back to storage events when BroadcastChannel is unavailable', () => {
    /** @type {Map<string, Set<(event: any) => void>>} */
    const listeners = new Map();
    const fakeWindow = /** @type {any} */ ({
      addEventListener: (/** @type {string} */ type, /** @type {(event: any) => void} */ handler) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        /** @type {Set<(event: any) => void>} */ (listeners.get(type)).add(handler);
      },
      removeEventListener: (/** @type {string} */ type, /** @type {(event: any) => void} */ handler) => {
        /** @type {Set<(event: any) => void>} */ (listeners.get(type))?.delete(handler);
      },
    });
    const onRemoteStock = vi.fn();
    const sync = createStockSync({ onRemoteStock, channelFactory: null, win: fakeWindow });
    expect(listeners.get('storage')?.size).toBe(1);

    const handlers = Array.from(/** @type {Set<(event: any) => void>} */ (listeners.get('storage')));
    handlers[0]({ key: 'other_key', newValue: null });
    handlers[0]({ key: 'sagarmatha_metaverse_v3', newValue: '{not json' });
    handlers[0]({ key: 'sagarmatha_metaverse_v3', newValue: JSON.stringify({ stockMap: { a: 5 } }) });
    expect(onRemoteStock).toHaveBeenCalledTimes(1);
    expect(onRemoteStock).toHaveBeenCalledWith({ a: 5 });

    sync.dispose();
    expect(listeners.get('storage')?.size).toBe(0);
  });

  it('reports publish as unavailable without a channel', () => {
    const sync = createStockSync({ onRemoteStock: vi.fn(), channelFactory: null, win: null });
    expect(sync.publish({ a: 1 })).toBe(false);
    sync.dispose();
  });
});
