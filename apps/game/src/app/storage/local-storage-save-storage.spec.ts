import { afterEach, vi } from 'vitest';
import { LocalStorageSaveStorage } from './local-storage-save-storage';

const KEY = 'powerplay.test';

describe('LocalStorageSaveStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('round-trips a value through real browser storage', async () => {
    const storage = new LocalStorageSaveStorage();

    await storage.write(KEY, 'saved');

    expect(localStorage.getItem(KEY)).toBe('saved');
    await expect(storage.read(KEY)).resolves.toBe('saved');
  });

  it('reads a missing key as absent rather than as an error', async () => {
    await expect(new LocalStorageSaveStorage().read('never.written')).resolves.toBeNull();
  });

  it('removes a value', async () => {
    const storage = new LocalStorageSaveStorage();
    await storage.write(KEY, 'saved');

    await storage.remove(KEY);

    await expect(storage.read(KEY)).resolves.toBeNull();
  });

  it('surfaces a refused write instead of losing the save quietly', async () => {
    // What Safari private browsing and an exceeded quota both look like.
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('exceeded the quota', 'QuotaExceededError');
    });

    await expect(new LocalStorageSaveStorage().write(KEY, 'saved')).rejects.toThrow('quota');
  });

  it('reports plainly when the browser has no storage at all', async () => {
    vi.stubGlobal('localStorage', undefined);
    const storage = new LocalStorageSaveStorage();

    await expect(storage.read(KEY)).rejects.toThrow('no localStorage');
    await expect(storage.write(KEY, 'saved')).rejects.toThrow('no localStorage');
  });

  it('survives a browser that throws merely on touching localStorage', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('access denied', 'SecurityError');
      },
    });

    try {
      // Guard against this test passing vacuously: the getter must really throw,
      // otherwise it would be exercising the plain "undefined" path instead.
      expect(() => globalThis.localStorage).toThrow('access denied');

      // Constructing must not throw — the probe is caught.
      const storage = new LocalStorageSaveStorage();
      await expect(storage.read(KEY)).rejects.toThrow('no localStorage');
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });
});
