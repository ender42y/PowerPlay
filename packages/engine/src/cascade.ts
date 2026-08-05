import { remainingOf } from './builds';
import { distanceLy } from './geometry';
import { buildType, marketPrice, networkPrice } from './ruleset';
import { addAmount, amountOf, systemById } from './state';
import { addTierAmounts, deeperTier, emptyTierAmounts, SOURCING_TIERS } from './types';
import type {
  BuildId,
  BuildState,
  CommodityId,
  GameState,
  Ruleset,
  SourcingTier,
  SystemId,
  SystemState,
  TierAmounts,
} from './types';

/** Quantities this small are float residue, not goods. */
const EPSILON = 1e-9;

export interface CommodityDelivery {
  /** Units the Build draws a tick when nothing holds it back. */
  readonly fullDraw: number;
  /** Units the cascade could have supplied this tick against that full draw. */
  readonly achievable: number;
  readonly fromTier: TierAmounts;
  readonly credits: number;
  /**
   * How much of the tick this Commodity used. Below 1 only when the Build ran
   * out of Manifest part-way through — which is what gives completion its
   * sub-tick precision.
   */
  readonly fractionOfTick: number;
}

export interface BuildDelivery {
  readonly buildId: BuildId;
  readonly byCommodity: Partial<Record<CommodityId, CommodityDelivery>>;
  readonly credits: number;
  /** The lowest tier this Build had to fall to, or null if it drew nothing at all. */
  readonly deepestTier: SourcingTier | null;
  /** The largest `fractionOfTick` across the Manifest — when this Build would finish, if it did. */
  readonly fractionOfTick: number;
}

/** One tier's willingness to supply, before the Build decides how much it actually needs. */
interface Offer {
  readonly tier: SourcingTier;
  /** The System shipping it, absent for the Open Market. */
  readonly sourceId: SystemId | null;
  readonly units: number;
  readonly unitPrice: number;
}

/**
 * Units per tick one source System can ship to a destination, falling off with
 * distance so that a sprawling Network is genuinely slower than a dense one.
 */
export function networkRatePerTick(ruleset: Ruleset, distance: number): number {
  const { baseRatePerTick, halfRateDistanceLy } = ruleset.networkSupply;
  return baseRatePerTick / (1 + distance / halfRateDistanceLy);
}

interface Source {
  readonly system: SystemState;
  readonly distance: number;
}

/** Other Systems, nearest first. Ties break by id so replay never depends on array order. */
function sourcesFor(state: GameState, destination: SystemState): Source[] {
  return state.systems
    .filter((system) => system.id !== destination.id)
    .map((system) => ({ system, distance: distanceLy(destination.position, system.position) }))
    .sort((a, b) => a.distance - b.distance || a.system.id.localeCompare(b.system.id));
}

function unitsAffordable(budget: number, unitPrice: number): number {
  if (unitPrice <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, budget / unitPrice);
}

/**
 * What the cascade would supply this tick if the Build drew at its full rate.
 *
 * Asking this *before* clamping to what the Manifest still needs is what lets a
 * Build know whether it finished early in the tick or simply ran at the pace its
 * supply allowed — and a Forecast read this without moving any goods.
 */
function offersFor(
  state: GameState,
  ruleset: Ruleset,
  destination: SystemState,
  commodityId: CommodityId,
  fullDraw: number,
): Offer[] {
  const offers: Offer[] = [];
  let unmet = fullDraw;
  let budget = state.credits;

  // Tier one — Local Stock. Free and fastest.
  const local = Math.min(unmet, amountOf(destination.stock, commodityId));
  if (local > EPSILON) {
    offers.push({ tier: 'local', sourceId: destination.id, units: local, unitPrice: 0 });
    unmet -= local;
  }

  // Tier two — Network Supply, nearest System first, distance-scaled.
  const haulage = networkPrice(ruleset, commodityId);
  for (const { system: source, distance } of sourcesFor(state, destination)) {
    if (unmet <= EPSILON) break;

    const units = Math.min(
      unmet,
      networkRatePerTick(ruleset, distance),
      amountOf(source.stock, commodityId),
      unitsAffordable(budget, haulage),
    );
    if (units <= EPSILON) continue;

    offers.push({ tier: 'network', sourceId: source.id, units, unitPrice: haulage });
    unmet -= units;
    budget -= units * haulage;
  }

  // Tier three — the Open Market, for whatever the Network could not cover.
  if (unmet > EPSILON) {
    const price = marketPrice(ruleset, commodityId);
    const units = Math.min(
      unmet,
      ruleset.openMarket.ratePerTick,
      unitsAffordable(budget, price),
    );
    if (units > EPSILON) {
      offers.push({ tier: 'market', sourceId: null, units, unitPrice: price });
    }
  }

  return offers;
}

/**
 * One tick of the Sourcing Cascade for one Build.
 *
 * The order is fixed — Local Stock, then the Architect's other Systems, then the
 * Open Market — and the Architect never chooses a tier. It falls to a lower tier
 * whenever the Build draws faster than the tier above can supply, which makes
 * the cascade the Network's throttle rather than its error path.
 */
export function deliverToBuild(
  state: GameState,
  ruleset: Ruleset,
  build: BuildState,
): BuildDelivery {
  const destination = systemById(state, build.systemId);
  const type = buildType(ruleset, build.typeId);
  const byCommodity: Partial<Record<CommodityId, CommodityDelivery>> = {};

  let totalCredits = 0;
  let deepestTier: SourcingTier | null = null;
  let fractionOfTick = 0;

  for (const commodityId of Object.keys(build.manifest)) {
    const outstanding = remainingOf(build, commodityId);
    if (outstanding <= EPSILON) continue;

    const fullDraw = amountOf(type.drawRate, commodityId);
    if (fullDraw <= EPSILON) continue;

    const offers = offersFor(state, ruleset, destination, commodityId, fullDraw);
    const achievable = offers.reduce((total, offer) => total + offer.units, 0);
    let wanted = Math.min(outstanding, achievable);

    const fromTier = emptyTierAmounts();
    let credits = 0;

    for (const offer of offers) {
      if (wanted <= EPSILON) break;

      const taken = Math.min(wanted, offer.units);
      if (offer.sourceId !== null) {
        addAmount(systemById(state, offer.sourceId).stock, commodityId, -taken);
      }
      state.credits -= taken * offer.unitPrice;
      credits += taken * offer.unitPrice;
      fromTier[offer.tier] += taken;
      wanted -= taken;
    }

    const delivered = fromTier.local + fromTier.network + fromTier.market;
    addAmount(build.delivered, commodityId, delivered);
    if (remainingOf(build, commodityId) <= EPSILON) {
      build.delivered[commodityId] = amountOf(build.manifest, commodityId);
    }

    addTierAmounts((build.sourced[commodityId] ??= emptyTierAmounts()), fromTier);
    build.creditsSpent += credits;

    // A tier that supplied nothing was never reached, so a Build fully covered
    // by Local Stock never reports as having fallen to the Open Market.
    for (const tier of SOURCING_TIERS) {
      if (fromTier[tier] > EPSILON) deepestTier = deeperTier(deepestTier, tier);
    }

    // Delivery is spread across the whole tick, so a Commodity only finishes
    // early if the Manifest ran out before the tier's supply did.
    const commodityFraction = achievable > EPSILON ? Math.min(1, delivered / achievable) : 1;
    fractionOfTick = Math.max(fractionOfTick, commodityFraction);

    totalCredits += credits;
    byCommodity[commodityId] = {
      fullDraw,
      achievable,
      fromTier,
      credits,
      fractionOfTick: commodityFraction,
    };
  }

  build.deepestTierLastTick = deepestTier;

  return {
    buildId: build.id,
    byCommodity,
    credits: totalCredits,
    deepestTier,
    fractionOfTick,
  };
}
