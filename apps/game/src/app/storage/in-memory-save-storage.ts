import type { SaveStorage } from './save-storage';

/**
 * A save store held in memory.
 *
 * Its first job is testing, but it is also the honest fallback for a browser
 * that refuses storage — the session still works, and the caller can say the
 * save will not survive rather than pretending it was written.
 */
export class InMemorySaveStorage implements SaveStorage {
  private readonly entries = new Map<string, string>();
  private failure: string | null = null;

  async read(key: string): Promise<string | null> {
    return this.entries.get(key) ?? null;
  }

  async write(key: string, value: string): Promise<void> {
    if (this.failure !== null) {
      const message = this.failure;
      this.failure = null;
      throw new Error(message);
    }
    this.entries.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.entries.delete(key);
  }

  /** Make the next write reject, standing in for a quota or a private-mode refusal. */
  failNextWrite(message: string): void {
    this.failure = message;
  }
}
