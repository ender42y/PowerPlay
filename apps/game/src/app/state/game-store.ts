import { computed, Injectable, signal } from '@angular/core';
import {
  advanceBy,
  advanceTicks,
  cloneState,
  commissionBuild,
  createPhase0State,
  forecastBuild,
  forecastCommission,
  isComplete,
  PHASE_0_RULESET,
} from '@powerplay/engine';
import type {
  BuildId,
  BuildState,
  CommissionRequest,
  Forecast,
  ForecastOptions,
  GameState,
  Ruleset,
  SystemId,
} from '@powerplay/engine';

/**
 * A Forecast, or the reason the rules refuse to give one.
 *
 * The refusal travels with the reading rather than being thrown, because "this
 * System does not produce what that Build needs" is an answer the Architect
 * should read — not an exception, and not an empty panel.
 */
export interface ForecastReading {
  readonly forecast: Forecast | null;
  readonly problem: string | null;
}

/**
 * The application's single source of world state (ROADMAP: "one state signal +
 * computed. no NgRx").
 *
 * The engine owns every rule; this holds the current `GameState` and dispatches
 * actions into it. Nothing here computes game state itself (ADR-0001).
 */
@Injectable({ providedIn: 'root' })
export class GameStore {
  readonly ruleset: Ruleset = PHASE_0_RULESET;

  private readonly world = signal<GameState>(createPhase0State());

  /**
   * Why the last action was refused, or null. The Bench shows this because a
   * rejected commission is a rules outcome the Architect should read, not an
   * exception — and because a stalled cascade must look like a supply problem
   * rather than a bug (docs/phase-0-findings.md).
   */
  private readonly error = signal<string | null>(null);

  readonly state = this.world.asReadonly();
  readonly lastError = this.error.asReadonly();

  readonly tick = computed(() => this.world().tick);
  readonly credits = computed(() => this.world().credits);
  readonly systems = computed(() => this.world().systems);
  readonly builds = computed(() => this.world().builds);
  readonly activeBuilds = computed(() => this.builds().filter((build) => !isComplete(build)));
  readonly completedBuilds = computed(() => this.builds().filter(isComplete));

  loadFixture(galaxySeed = 1): void {
    this.error.set(null);
    this.world.set(createPhase0State(galaxySeed));
  }

  /**
   * Publish a world derived elsewhere — in practice, one `replay` has just
   * rebuilt from a save (ADR-0001).
   *
   * This is the one way state may arrive without an action having produced it,
   * which is exactly why it is named for what it is. `Session` owns the log that
   * justifies the state handed in here; nothing else should be calling it.
   */
  restore(state: GameState): void {
    this.error.set(null);
    this.world.set(state);
  }

  advanceTicks(ticks: number): void {
    if (ticks <= 0) return;
    this.commit((draft) => advanceTicks(draft, this.ruleset, ticks));
  }

  /** Time-warp: advance by wall-clock milliseconds, carrying any part-tick remainder. */
  advanceBy(elapsedMs: number): void {
    if (elapsedMs <= 0) return;
    this.commit((draft) => advanceBy(draft, this.ruleset, elapsedMs));
  }

  /**
   * Commission a Build, reporting whether the rules allowed it.
   *
   * The refusal still lands in `lastError` for the Architect to read, but the
   * answer is returned as well: `Session` must not write a rejected commission
   * into the action log, and a log entry for a Build that never existed would
   * replay into a different world than the one on screen.
   */
  commission(request: CommissionRequest): boolean {
    try {
      this.commit((draft) => commissionBuild(draft, this.ruleset, request));
      this.error.set(null);
      return true;
    } catch (cause) {
      this.error.set(messageOf(cause));
      return false;
    }
  }

  /**
   * What the Architect reads *before* committing — the one place overcommitment
   * becomes visible at the moment it happens. Runs against a copy of the world,
   * so reading a Forecast never changes one.
   */
  previewCommission(request: CommissionRequest, options: ForecastOptions = {}): ForecastReading {
    return read(() => forecastCommission(this.world(), this.ruleset, request, options));
  }

  /** The same reading for a Build already in flight, from where it now stands. */
  forecastFor(buildId: BuildId, options: ForecastOptions = {}): ForecastReading {
    return read(() => forecastBuild(this.world(), this.ruleset, buildId, options));
  }

  /** The Builds occupying a System's Slots, complete or otherwise. */
  buildsIn(systemId: SystemId): readonly BuildState[] {
    return this.builds().filter((build) => build.systemId === systemId);
  }

  /**
   * Mutate a copy and publish it. The engine mutates state in place by design,
   * so cloning first is what gives the signal a new identity — without it every
   * computed would silently keep its stale value.
   */
  private commit(action: (draft: GameState) => void): void {
    const draft = cloneState(this.world());
    action(draft);
    this.world.set(draft);
  }
}

/**
 * Take a reading, turning a refusal into part of the answer.
 *
 * Deliberately free of side effects: a Forecast is read from inside a `computed`,
 * and a query that also wrote to a signal would both be illegal in Angular and
 * wrong in principle — reading what a Build *would* cost must change nothing.
 */
function read(take: () => Forecast): ForecastReading {
  try {
    return { forecast: take(), problem: null };
  } catch (cause) {
    return { forecast: null, problem: messageOf(cause) };
  }
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
