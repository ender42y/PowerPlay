import { computed, inject, Injectable, signal } from '@angular/core';
import {
  append,
  commission as commissionAction,
  createLog,
  PHASE_0_RULESET,
  replay,
  resume,
} from '@powerplay/engine';
import type { ActionLog, CommissionRequest, ResumeSummary, Ruleset } from '@powerplay/engine';
import { SaveService } from '../storage/save-service';
import { CLOCK } from './clock';
import { GameStore } from './game-store';

/**
 * The seed every Phase 0 save starts from. There is no world generation yet, so
 * every Architect gets the same three Systems; the seed travels in the log
 * regardless, because v1 generates from it and old logs cannot be retrofitted.
 */
const PHASE_0_SEED = 1;

export type SessionStatus =
  /** Nothing has been opened yet. */
  | 'idle'
  /** Reading the save. */
  | 'loading'
  /** Playing. */
  | 'ready'
  /** A save is present that this build will not replay. Nothing has been overwritten. */
  | 'refused';

/**
 * A play session: the action log, the wall clock, and the save.
 *
 * `GameStore` holds the world and knows the rules. This holds the *record* of
 * how the world got there, which is a different job with a different failure
 * mode — a wrong world is a visible bug, a wrong log is a save that quietly
 * replays into somebody else's game.
 *
 * Everything the Demo does passes through here, because game state is a pure
 * function of `(seed, log)` (ADR-0001): an action that changes the world without
 * landing in the log is progress the next launch loses, and a log entry with no
 * matching change is progress the next launch invents. `session.spec.ts` holds
 * both halves of that to account by replaying the log and comparing it to the
 * live world.
 *
 * The Bench does not use this. It drives `GameStore` directly and keeps no log,
 * which is what lets it warp time — an affordance no honest save can express.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly store = inject(GameStore);
  private readonly saves = inject(SaveService);
  private readonly clock = inject(CLOCK);
  private readonly ruleset: Ruleset = PHASE_0_RULESET;

  private readonly currentLog = signal<ActionLog>(emptyLog(this.ruleset));
  private readonly currentStatus = signal<SessionStatus>('idle');
  private readonly loadProblem = signal<string | null>(null);
  private readonly writeProblem = signal<string | null>(null);

  /**
   * The wall-clock reading the world has already been advanced to. Time is only
   * ever paid for once: the next advance bills from here, not from the start of
   * the session.
   */
  private advancedTo = 0;

  /** A save this build refused, kept verbatim so it can still be exported. */
  private refusedRaw: string | null = null;

  readonly log = this.currentLog.asReadonly();
  readonly status = this.currentStatus.asReadonly();

  /** Why the save was refused, or null. */
  readonly problem = this.loadProblem.asReadonly();

  /**
   * Why the last save did not reach storage, or null.
   *
   * Separate from `problem` because the consequences differ: a refused load
   * means this session has not started, while a failed write means it is running
   * fine and will be lost. Both must be said out loud.
   */
  readonly saveProblem = this.writeProblem.asReadonly();

  /**
   * What happened during the absence just ended, or null on a first run.
   *
   * ADR-0006 requires the clamp be disclosed rather than silent, and a
   * homecoming is a good moment regardless of whether anything was clipped.
   */
  readonly homecoming = computed<ResumeSummary | null>(() => {
    const latest = this.store.state().resumes.at(-1) ?? null;
    // A reload moments after closing is still a session start, and the log
    // still records it — session cadence is the measurement Phase 0b exists to
    // take. There is no *homecoming* to announce, though: less than a tick
    // cannot have changed anything, and "Away 0 minutes" reads as a bug.
    if (!latest || latest.accruedMs < this.ruleset.tickMs) return null;
    return latest;
  });

  /**
   * Open the game: read the save if there is one, log the Resume that starts
   * this session, and replay the lot.
   *
   * The whole world is rebuilt from the log rather than the new Resume being
   * applied to whatever was already on screen. It costs milliseconds even for a
   * long save, and it means the load path and the replay path are the same path
   * — the one a phase 2 server will run to verify a player rather than trust one.
   */
  async open(): Promise<void> {
    this.currentStatus.set('loading');
    this.loadProblem.set(null);
    this.refusedRaw = null;

    const outcome = await this.saves.load();

    if (outcome.status === 'refused') {
      // Deliberately not overwritten and deliberately not started over: the
      // Architect is owed the chance to export it first.
      this.refusedRaw = await this.saves.readRaw();
      this.loadProblem.set(outcome.reason);
      this.currentStatus.set('refused');
      return;
    }

    const previous = outcome.status === 'loaded' ? outcome.log : emptyLog(this.ruleset);
    await this.begin(previous);
  }

  /**
   * Abandon a refused save and start fresh.
   *
   * Only ever reached from a screen that has already offered the export, because
   * this is the one action in the Demo that destroys a save.
   */
  async startOver(): Promise<void> {
    this.refusedRaw = null;
    this.loadProblem.set(null);
    await this.begin(emptyLog(this.ruleset));
  }

  /**
   * Advance the world to the clock.
   *
   * Called on a timer while the Demo is open, and before any action, so that an
   * action always commits against the world as it stands now.
   */
  advanceToNow(): void {
    const now = this.clock.now();
    const elapsed = now - this.advancedTo;
    // A device clock that jumps backwards must not rewind the world — and must
    // not bank the gap either, or setting the clock back would pay out twice on
    // the way forward again.
    if (elapsed <= 0) return;

    this.advancedTo = now;
    this.store.advanceBy(elapsed);
  }

  /**
   * Commission a Build, and record it if the rules allowed it.
   *
   * The world changes synchronously — the Architect sees the Build appear — and
   * the save is awaited, so a caller that wants to know the record is safe can
   * wait for it. A write failure never rolls the world back: the Build genuinely
   * happened, and pretending otherwise would be a second bug on top of a full
   * disk.
   */
  async commission(request: CommissionRequest): Promise<void> {
    this.advanceToNow();

    const at = this.clock.now();
    if (!this.store.commission(request)) return;

    this.currentLog.set(
      append(this.currentLog(), commissionAction(at, request.systemId, request.typeId)),
    );
    await this.persist();
  }

  /**
   * The save as text, for the export button.
   *
   * A refused save is handed back exactly as it was found. That is the case
   * worth rescuing — this build could not read it, but a later one, or a look by
   * hand, still might.
   */
  exportSave(): string {
    return this.refusedRaw ?? this.saves.serialize(this.currentLog());
  }

  /** A filename that sorts by when it was taken and says what it belongs to. */
  exportFilename(): string {
    const stamp = new Date(this.clock.now()).toISOString().replace(/[:.]/g, '-');
    return `powerplay-save-${stamp}.json`;
  }

  /** Start a session from a log, replay it, and write it down. */
  private async begin(previous: ActionLog): Promise<void> {
    const now = this.clock.now();
    const log = append(previous, resume(now));

    this.currentLog.set(log);
    this.store.restore(replay(log, this.ruleset));
    this.advancedTo = now;
    this.currentStatus.set('ready');

    await this.persist();
  }

  private async persist(): Promise<void> {
    try {
      await this.saves.save(this.currentLog());
      this.writeProblem.set(null);
    } catch (cause) {
      this.writeProblem.set(cause instanceof Error ? cause.message : String(cause));
    }
  }
}

function emptyLog(ruleset: Ruleset): ActionLog {
  return createLog(PHASE_0_SEED, ruleset.version, []);
}
