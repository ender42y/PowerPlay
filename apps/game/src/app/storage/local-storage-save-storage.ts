import type { SaveStorage } from './save-storage';

/**
 * The browser driver for the Demo.
 *
 * Deliberately thin, and deliberately loud on failure: `localStorage.setItem`
 * throws under Safari's private browsing and when a quota is exceeded, and a
 * caller told nothing would believe a save had been written when it had not.
 */
export class LocalStorageSaveStorage implements SaveStorage {
  private readonly backing: Storage | null = readBackingStore();

  async read(key: string): Promise<string | null> {
    return this.require().getItem(key);
  }

  async write(key: string, value: string): Promise<void> {
    this.require().setItem(key, value);
  }

  async remove(key: string): Promise<void> {
    this.require().removeItem(key);
  }

  private require(): Storage {
    if (!this.backing) throw new Error('This browser has no localStorage available');
    return this.backing;
  }
}

/**
 * Reading `window.localStorage` can itself throw where storage is blocked
 * outright, so the probe happens once, here, rather than at every call site.
 */
function readBackingStore(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
