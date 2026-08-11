import type { Position } from './geometry';

export type CommodityId = string;
export type BuildTypeId = string;
export type SystemId = string;
export type BuildId = string;

/** A quantity of each Commodity, keyed by id. Absent means zero. */
export type CommodityAmounts = Partial<Record<CommodityId, number>>;

/**
 * A category of tradeable goods. Phase 0 hardcodes the Stock cap per Commodity;
 * in v1 the cap comes from the System's Development Level instead.
 */
export interface Commodity {
  readonly id: CommodityId;
  readonly name: string;
  /** The galactic average price. Every tier's price is a multiple of this one. */
  readonly averagePrice: number;
  readonly stockCap: number;
}

export interface BuildType {
  readonly id: BuildTypeId;
  readonly name: string;
  /** Total Commodities required. Fixed when the Build is commissioned. */
  readonly manifest: CommodityAmounts;
  /**
   * Units per tick this Build draws of each Commodity when nothing is holding it
   * back. A Build has no duration of its own (ADR-0004) — this rate against a
   * Manifest only sets the best case, and the Sourcing Cascade decides the rest.
   */
  readonly drawRate: CommodityAmounts;
  /** Commodities the System must already produce. Checked once, at commission, and never consumed. */
  readonly prerequisites: readonly CommodityId[];
  /** Production per tick this Build adds to its System on completion. */
  readonly production: CommodityAmounts;
}

/** The three tiers of the Sourcing Cascade, in the fixed order they are tried. */
export type SourcingTier = 'local' | 'network' | 'market';

export const SOURCING_TIERS: readonly SourcingTier[] = ['local', 'network', 'market'];

/** Units delivered by each tier. */
export type TierAmounts = Record<SourcingTier, number>;

export function emptyTierAmounts(): TierAmounts {
  return { local: 0, network: 0, market: 0 };
}

export function addTierAmounts(target: TierAmounts, source: TierAmounts): void {
  for (const tier of SOURCING_TIERS) {
    target[tier] += source[tier];
  }
}

const TIER_DEPTH: Record<SourcingTier, number> = { local: 0, network: 1, market: 2 };

/** Whichever of the two tiers is further down the cascade. */
export function deeperTier(a: SourcingTier | null, b: SourcingTier): SourcingTier {
  if (a === null) return b;
  return TIER_DEPTH[b] > TIER_DEPTH[a] ? b : a;
}

/**
 * Balance constants. These are inputs to the deterministic simulation, so
 * changing any of them changes how every existing action log replays — which is
 * why the version travels with the numbers (ADR-0003).
 */
export interface Ruleset {
  readonly version: string;
  readonly tickMs: number;
  /** Elapsed time is clamped to this before the tick loop runs on resume (ADR-0006). */
  readonly offlineClampMs: number;
  readonly commodities: readonly Commodity[];
  readonly buildTypes: readonly BuildType[];
  readonly networkSupply: {
    /** Units per tick a single source System can ship, before distance scaling. */
    readonly baseRatePerTick: number;
    /** Distance in light years at which a source ships at half its base rate. */
    readonly halfRateDistanceLy: number;
    /** Haulage price as a fraction of the Commodity's average price. */
    readonly priceFactor: number;
  };
  readonly openMarket: {
    /** Units per tick the market will deliver to one Build for one Commodity. */
    readonly ratePerTick: number;
    /** Purchase price as a multiple of the Commodity's average price. */
    readonly priceFactor: number;
  };
  readonly overflow: {
    /**
     * What Overflow fetches, as a fraction of the Commodity's average price.
     *
     * The rate at which an absent Architect banks Credits is this number times
     * production, and nothing else bounds it — the offline clamp bounds the
     * *window*, not the rate inside it (ADR-0006, docs/phase-0-findings.md).
     * This is therefore the lever on whether absence out-earns play, and the
     * spread against `openMarket.priceFactor` is what stops idling and buying
     * from beating building.
     */
    readonly priceFactor: number;
  };
}

export interface SystemState {
  readonly id: SystemId;
  readonly name: string;
  readonly position: Position;
  /** One Slot holds one Build, permanently. */
  readonly buildSlots: number;
  /** Units per tick produced, which completed Builds add to. */
  production: CommodityAmounts;
  stock: CommodityAmounts;
}

export interface BuildState {
  readonly id: BuildId;
  readonly systemId: SystemId;
  readonly typeId: BuildTypeId;
  readonly manifest: CommodityAmounts;
  delivered: CommodityAmounts;
  /** Running total of units delivered per Commodity per tier — the fill plan, as actually filled. */
  sourced: Record<CommodityId, TierAmounts>;
  creditsSpent: number;
  readonly commissionedAtTick: number;
  /**
   * Sub-tick precise (ADR-0005): a Build crossing zero partway through tick 47
   * completes at 47.3 rather than being rounded up to a whole minute.
   */
  completedAtTick: number | null;
  /** The deepest tier this Build drew from on its most recent tick, for the Forecast. */
  deepestTierLastTick: SourcingTier | null;
}

/** What the Architect is told on returning, so the clamp is disclosed rather than silent (ADR-0006). */
export interface ResumeSummary {
  readonly awayMs: number;
  readonly accruedMs: number;
  readonly wasClamped: boolean;
  readonly creditsGained: number;
  readonly buildsCompleted: readonly BuildId[];
}

export interface GameState {
  /** Whole ticks elapsed since the game began. */
  tick: number;
  /** Elapsed milliseconds not yet worth a whole tick, carried to the next advance. */
  carryMs: number;
  credits: number;
  systems: SystemState[];
  builds: BuildState[];
  /** Ruleset in force, stamped for the checkpoint boundary in ADR-0003. */
  readonly rulesetVersion: string;
  readonly galaxySeed: number;
  nextBuildNumber: number;
  resumes: ResumeSummary[];
}
