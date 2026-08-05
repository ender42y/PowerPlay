import { isManifestFilled } from './builds';
import { deliverToBuild } from './cascade';
import { applyProduction, type OverflowReport } from './production';
import { buildType } from './ruleset';
import { addAmount, isComplete, systemById } from './state';
import type { BuildDelivery } from './cascade';
import type { BuildId, BuildState, GameState, Ruleset } from './types';

/** What happened in one tick, for the Bench and the scenario runner to read. */
export interface TickReport {
  readonly tick: number;
  readonly overflow: OverflowReport;
  readonly deliveries: readonly BuildDelivery[];
  readonly completed: readonly BuildId[];
}

/**
 * One tick of the simulation.
 *
 * There is exactly one code path here, and it does not know or care whether
 * anyone was watching (ADR-0005) — live play calls it on a timer, a return from
 * eight hours away calls it 480 times, and a server replaying a log calls it
 * with no notion of attention at all.
 */
export function runTick(state: GameState, ruleset: Ruleset): TickReport {
  const tickStart = state.tick;
  const overflow = applyProduction(state, ruleset);
  const deliveries: BuildDelivery[] = [];
  const completed: BuildId[] = [];

  // Commission order, so two Builds competing for the same Stock resolve the
  // same way on every replay.
  for (const build of state.builds) {
    if (isComplete(build)) continue;

    const delivery = deliverToBuild(state, ruleset, build);
    deliveries.push(delivery);

    if (isManifestFilled(build)) {
      build.completedAtTick = tickStart + delivery.fractionOfTick;
      applyCompletion(state, ruleset, build);
      completed.push(build.id);
    }
  }

  state.tick += 1;

  return { tick: tickStart, overflow, deliveries, completed };
}

/** A completed Build alters its System's industry — and keeps its Slot forever. */
function applyCompletion(state: GameState, ruleset: Ruleset, build: BuildState): void {
  const system = systemById(state, build.systemId);
  const type = buildType(ruleset, build.typeId);

  for (const [commodityId, rate] of Object.entries(type.production)) {
    if (rate) addAmount(system.production, commodityId, rate);
  }
}

/** Advance a fixed number of whole ticks. */
export function advanceTicks(state: GameState, ruleset: Ruleset, ticks: number): TickReport[] {
  const reports: TickReport[] = [];
  for (let i = 0; i < ticks; i += 1) {
    reports.push(runTick(state, ruleset));
  }
  return reports;
}

/**
 * Advance by elapsed milliseconds, carrying whatever is left over into the next
 * call so that a run of part-minutes never rounds progress away.
 */
export function advanceBy(state: GameState, ruleset: Ruleset, elapsedMs: number): TickReport[] {
  if (elapsedMs <= 0) return [];

  const total = state.carryMs + elapsedMs;
  const ticks = Math.floor(total / ruleset.tickMs);
  state.carryMs = total - ticks * ruleset.tickMs;

  return advanceTicks(state, ruleset, ticks);
}
