import { InjectionToken } from '@angular/core';
import { LocalStorageSaveStorage } from './local-storage-save-storage';

/**
 * Where a save is kept — the seam the phone migration swaps.
 *
 * The Demo uses `localStorage` by necessity; there is no Capacitor in a browser.
 * v1 replaces it with the Capacitor Preferences API, because iOS evicts
 * WKWebView web storage under disk pressure and would silently destroy a
 * player's save (ROADMAP, Phase 1).
 *
 * **Every method is async even though `localStorage` is synchronous.** The
 * Preferences API is promise-based, so a synchronous seam would force every
 * caller to change on the day of the swap — and that swap touches the one
 * component whose failure destroys a save. Paying the `await` now costs nothing
 * and keeps the migration to a single provider line.
 *
 * A write that cannot be performed must reject. Silently dropping a save is the
 * exact failure this seam exists to prevent.
 */
export interface SaveStorage {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Swap this provider — and nothing else — to move off `localStorage`. */
export const SAVE_STORAGE = new InjectionToken<SaveStorage>('SAVE_STORAGE', {
  providedIn: 'root',
  factory: () => new LocalStorageSaveStorage(),
});
