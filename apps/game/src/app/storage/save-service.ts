import { inject, Injectable } from '@angular/core';
import { PHASE_0_RULESET, replay } from '@powerplay/engine';
import type { ActionLog, GameState, Ruleset } from '@powerplay/engine';
import { CLOCK } from '../state/clock';
import { SAVE_STORAGE } from './save-storage';

export const SAVE_KEY = 'powerplay.save';

/**
 * The envelope's own version, separate from the ruleset version it carries.
 * Bump this when the *shape* of a save changes; the ruleset version moves when
 * the *rules* do, and the two are not the same event (ADR-0003).
 */
export const SAVE_SCHEMA_VERSION = 1;

export interface SaveFile {
  readonly schemaVersion: number;
  readonly savedAt: number;
  readonly log: ActionLog;
}

/**
 * What came back from storage.
 *
 * A refusal is an outcome, not an exception: a save that cannot be read must
 * never take the application down with it, and must never be quietly discarded
 * either — the Architect is owed the chance to export it.
 */
export type LoadOutcome =
  | { readonly status: 'loaded'; readonly log: ActionLog; readonly state: GameState }
  | { readonly status: 'empty' }
  | { readonly status: 'refused'; readonly reason: string };

/**
 * Reads and writes the save.
 *
 * What is persisted is the **ActionLog**, never a state snapshot: game state is
 * a pure function of the log and nothing else (ADR-0001), so replaying it on
 * load is what keeps a save honest and is the same operation a phase 2 server
 * performs to verify a player rather than trust them.
 */
@Injectable({ providedIn: 'root' })
export class SaveService {
  private readonly storage = inject(SAVE_STORAGE);
  private readonly clock = inject(CLOCK);
  private readonly ruleset: Ruleset = PHASE_0_RULESET;

  /** Rejects if the write could not be performed — never reports a save that did not happen. */
  async save(log: ActionLog): Promise<void> {
    await this.storage.write(SAVE_KEY, this.serialize(log));
  }

  /**
   * The save file as text — what `save` writes, and what an export hands to the
   * Architect. One formatter for both, so an exported save is byte-for-byte a
   * save rather than a second format that only looks like one.
   */
  serialize(log: ActionLog): string {
    const file: SaveFile = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: this.clock.now(),
      log,
    };
    return JSON.stringify(file);
  }

  /**
   * Whatever is in storage, uninterpreted.
   *
   * Exists for the refusal path: a save this build cannot read is precisely the
   * one worth handing back intact, and parsing it is what failed.
   */
  async readRaw(): Promise<string | null> {
    return this.storage.read(SAVE_KEY);
  }

  async load(): Promise<LoadOutcome> {
    const raw = await this.storage.read(SAVE_KEY);
    if (raw === null) return { status: 'empty' };

    const file = parse(raw);
    if (!file) return refused('The save could not be read — it is not valid save data.');

    if (file.schemaVersion > SAVE_SCHEMA_VERSION) {
      return refused(
        `This save was written by a newer version of the game (save format ${file.schemaVersion}, this build reads ${SAVE_SCHEMA_VERSION}).`,
      );
    }

    // Replay enforces the ruleset boundary itself, and refusing is the right
    // failure while there is exactly one ruleset and no checkpoint to migrate
    // across (ADR-0003, docs/phase-0-findings.md).
    try {
      return { status: 'loaded', log: file.log, state: replay(file.log, this.ruleset) };
    } catch (cause) {
      return refused(cause instanceof Error ? cause.message : String(cause));
    }
  }

  /** Whether a save is present, without paying to replay it. */
  async hasSave(): Promise<boolean> {
    return (await this.storage.read(SAVE_KEY)) !== null;
  }

  async clear(): Promise<void> {
    await this.storage.remove(SAVE_KEY);
  }
}

function refused(reason: string): LoadOutcome {
  return { status: 'refused', reason };
}

/** Parses far enough to know the envelope is an envelope; `replay` judges the log. */
function parse(raw: string): SaveFile | null {
  try {
    const candidate: unknown = JSON.parse(raw);
    if (typeof candidate !== 'object' || candidate === null) return null;

    const file = candidate as Partial<SaveFile>;
    if (typeof file.schemaVersion !== 'number') return null;
    if (typeof file.log !== 'object' || file.log === null) return null;
    if (!Array.isArray((file.log as ActionLog).entries)) return null;

    return file as SaveFile;
  } catch {
    return null;
  }
}
