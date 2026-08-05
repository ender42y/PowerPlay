import { commissionBuild } from './builds';
import { createPhase0State } from './fixture';
import { isComplete } from './state';
import { advanceBy } from './tick';
import type { BuildId, BuildTypeId, GameState, Ruleset, SystemId } from './types';

/**
 * Every session start is logged. Without it, two players with identical logs and
 * identical total elapsed time reach different states depending on how they
 * distributed their absences (ADR-0006), and a server replaying a log has no way
 * to recover the check-in pattern. This is cheap now and unrecoverable later.
 */
export interface ResumeAction {
  readonly type: 'resume';
  readonly at: number;
}

export interface CommissionAction {
  readonly type: 'commissionBuild';
  readonly at: number;
  readonly systemId: SystemId;
  readonly typeId: BuildTypeId;
}

export type Action = ResumeAction | CommissionAction;

/**
 * A save file. Game state is a pure function of this and nothing else — elapsed
 * time is not a separate input, because it is derived from the entries (ADR-0001).
 */
export interface ActionLog {
  readonly seed: number;
  /** Determinism is only meaningful within a ruleset version (ADR-0003). */
  readonly rulesetVersion: string;
  readonly entries: readonly Action[];
}

export function createLog(
  seed: number,
  rulesetVersion: string,
  entries: readonly Action[] = [],
): ActionLog {
  return { seed, rulesetVersion, entries };
}

export function resume(at: number): ResumeAction {
  return { type: 'resume', at };
}

export function commission(at: number, systemId: SystemId, typeId: BuildTypeId): CommissionAction {
  return { type: 'commissionBuild', at, systemId, typeId };
}

export function append(log: ActionLog, action: Action): ActionLog {
  return { ...log, entries: [...log.entries, action] };
}

export interface ReplayOptions {
  /** How the world starts. Phase 0 has no world generation, so it starts from the fixture. */
  readonly createState?: (seed: number) => GameState;
}

/**
 * Re-derive the whole of game state from a log.
 *
 * A 200-hour save replays in milliseconds, which is what makes the economy
 * testable end to end — and is the same operation a phase 2 server performs to
 * verify a player's log rather than trust it.
 */
export function replay(log: ActionLog, ruleset: Ruleset, options: ReplayOptions = {}): GameState {
  if (log.rulesetVersion !== ruleset.version) {
    throw new Error(
      `Log was recorded under ruleset ${log.rulesetVersion}, cannot replay under ${ruleset.version}`,
    );
  }

  const first = log.entries[0];
  if (first && first.type !== 'resume') {
    throw new Error('A log must begin with a Resume — it is what starts the clock');
  }

  const state = (options.createState ?? createPhase0State)(log.seed);
  let previousAt: number | null = null;

  for (const action of log.entries) {
    if (previousAt !== null && action.at < previousAt) {
      throw new Error('Log time runs backwards');
    }

    const elapsed = previousAt === null ? 0 : action.at - previousAt;

    if (action.type === 'resume') {
      applyResume(state, ruleset, elapsed, previousAt !== null);
    } else {
      // An honest client logs a Resume at every session start, so a gap this
      // large between two in-session actions means a tampered log. Replay is
      // how a server re-derives state rather than trusting it (ADR-0001), so
      // the clamp binds here too — no gap may ever accrue more than the window.
      advanceBy(state, ruleset, Math.min(elapsed, ruleset.offlineClampMs));
    }

    if (action.type === 'commissionBuild') {
      commissionBuild(state, ruleset, { systemId: action.systemId, typeId: action.typeId });
    }

    previousAt = action.at;
  }

  return state;
}

/**
 * A homecoming. Elapsed time is clamped before the tick loop runs, and within
 * that window nothing is special-cased — Builds complete, Stock fills to cap and
 * Overflow prints Credits through the ordinary tick path.
 */
function applyResume(
  state: GameState,
  ruleset: Ruleset,
  awayMs: number,
  isReturn: boolean,
): void {
  const accruedMs = Math.min(awayMs, ruleset.offlineClampMs);
  const creditsBefore = state.credits;
  const completedBefore = new Set(
    state.builds.filter(isComplete).map((build) => build.id),
  );

  advanceBy(state, ruleset, accruedMs);

  // The opening Resume of a save starts the clock; there is no absence to report.
  if (!isReturn) return;

  const buildsCompleted: BuildId[] = state.builds
    .filter((build) => isComplete(build) && !completedBefore.has(build.id))
    .map((build) => build.id);

  state.resumes.push({
    awayMs,
    accruedMs,
    // Disclosed, never silent: "Away 6 months — progress accrued for 2 weeks".
    wasClamped: accruedMs < awayMs,
    creditsGained: state.credits - creditsBefore,
    buildsCompleted,
  });
}
