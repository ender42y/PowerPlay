import { commissionBuild, type CommissionRequest } from './builds';
import { buildById, cloneState, isComplete } from './state';
import { runTick } from './tick';
import { addTierAmounts, deeperTier, emptyTierAmounts } from './types';
import type {
  BuildId,
  BuildTypeId,
  CommodityId,
  GameState,
  Ruleset,
  SourcingTier,
  SystemId,
  TierAmounts,
} from './types';

/** Two weeks of ticks — the same window an absence is clamped to (ADR-0006). */
const DEFAULT_HORIZON_TICKS = 14 * 24 * 60;

export interface ForecastLine {
  readonly commodityId: CommodityId;
  /** Units still outstanding on the Manifest when the Forecast was taken. */
  readonly required: number;
  readonly fromTier: TierAmounts;
  readonly credits: number;
}

export interface Forecast {
  readonly systemId: SystemId;
  readonly typeId: BuildTypeId;
  readonly lines: Partial<Record<CommodityId, ForecastLine>>;
  readonly credits: number;
  /** Ticks from now until completion, or null if it does not finish inside the horizon. Never a promise (ADR-0004). */
  readonly ticksToComplete: number | null;
  readonly horizonTicks: number;
  readonly deepestTier: SourcingTier | null;
  /** How many times the plan changes tier — a high count is a cascade thrashing faster than it can be read. */
  readonly tierChanges: number;
}

export interface ForecastOptions {
  readonly horizonTicks?: number;
}

/**
 * The projection of *how* a Manifest will be filled.
 *
 * Where the Manifest is fixed at commission, the Forecast is a live estimate
 * that moves as supply conditions change. It is what the Architect reads before
 * committing, and the only place overcommitment is visible at the moment it
 * happens — so it is produced by running the real tick loop over a copy of the
 * world rather than by a separate model that could quietly disagree with it.
 */
export function forecastCommission(
  state: GameState,
  ruleset: Ruleset,
  request: CommissionRequest,
  options: ForecastOptions = {},
): Forecast {
  const possibleFuture = cloneState(state);
  const build = commissionBuild(possibleFuture, ruleset, request);
  return runForecast(possibleFuture, ruleset, build.id, options);
}

/** The same reading for a Build already in flight, from where it now stands. */
export function forecastBuild(
  state: GameState,
  ruleset: Ruleset,
  buildId: BuildId,
  options: ForecastOptions = {},
): Forecast {
  return runForecast(cloneState(state), ruleset, buildId, options);
}

function runForecast(
  possibleFuture: GameState,
  ruleset: Ruleset,
  buildId: BuildId,
  options: ForecastOptions,
): Forecast {
  const horizonTicks = options.horizonTicks ?? DEFAULT_HORIZON_TICKS;
  const build = buildById(possibleFuture, buildId);
  const startTick = possibleFuture.tick;

  // Accumulated tick by tick, then handed back as a read-only Forecast.
  type MutableLine = { -readonly [K in keyof ForecastLine]: ForecastLine[K] };
  const lines: Partial<Record<CommodityId, MutableLine>> = {};
  for (const [commodityId, required] of Object.entries(build.manifest)) {
    lines[commodityId] = {
      commodityId,
      required: (required ?? 0) - (build.delivered[commodityId] ?? 0),
      fromTier: emptyTierAmounts(),
      credits: 0,
    };
  }

  let credits = 0;
  let deepestTier: SourcingTier | null = null;
  let tierChanges = 0;
  let previousTier: SourcingTier | null = null;

  for (let elapsed = 0; elapsed < horizonTicks && !isComplete(build); elapsed += 1) {
    const report = runTick(possibleFuture, ruleset);
    const delivery = report.deliveries.find((entry) => entry.buildId === buildId);
    if (!delivery) continue;

    for (const [commodityId, line] of Object.entries(delivery.byCommodity)) {
      const target = lines[commodityId];
      if (!target || !line) continue;

      addTierAmounts(target.fromTier, line.fromTier);
      target.credits += line.credits;
    }

    credits += delivery.credits;

    if (delivery.deepestTier !== null) {
      deepestTier = deeperTier(deepestTier, delivery.deepestTier);
      if (previousTier !== null && delivery.deepestTier !== previousTier) tierChanges += 1;
      previousTier = delivery.deepestTier;
    }
  }

  return {
    systemId: build.systemId,
    typeId: build.typeId,
    lines,
    credits,
    ticksToComplete: isComplete(build) ? (build.completedAtTick ?? 0) - startTick : null,
    horizonTicks,
    deepestTier,
    tierChanges,
  };
}
