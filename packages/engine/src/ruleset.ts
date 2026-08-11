import type { BuildType, BuildTypeId, Commodity, CommodityId, Ruleset } from './types';

const MINUTE_MS = 60_000;
const TWO_WEEKS_MS = 14 * 24 * 60 * MINUTE_MS;

/**
 * The Phase 0 ruleset.
 *
 * Every number here is an input to a pure function, so changing one changes how
 * every existing action log replays — bump `version` when you do, which is what
 * makes a checkpoint boundary (ADR-0003).
 */
export const PHASE_0_RULESET: Ruleset = {
  version: 'phase0-2',
  tickMs: MINUTE_MS,
  offlineClampMs: TWO_WEEKS_MS,

  commodities: [
    // Two rungs of one Track...
    { id: 'metals', name: 'Metals', averagePrice: 4, stockCap: 5_000 },
    { id: 'commonAlloys', name: 'Common Alloys', averagePrice: 12, stockCap: 2_500 },
    // ...plus a Convergent Good, which is the one Commodity that structurally
    // cannot be sourced locally everywhere, so it is what forces Network Supply
    // to matter.
    { id: 'constructionGoods', name: 'Construction Goods', averagePrice: 40, stockCap: 1_200 },
  ],

  buildTypes: [
    {
      id: 'relay-post',
      name: 'Relay Post',
      manifest: { metals: 50 },
      drawRate: { metals: 10 },
      prerequisites: [],
      production: { metals: 2 },
    },
    {
      id: 'alloy-foundry',
      name: 'Alloy Foundry',
      manifest: { metals: 450, commonAlloys: 225 },
      drawRate: { metals: 10, commonAlloys: 5 },
      prerequisites: ['metals'],
      production: { commonAlloys: 3 },
    },
    {
      id: 'orbital-yard',
      name: 'Orbital Yard',
      manifest: { metals: 2_400, commonAlloys: 1_440, constructionGoods: 960 },
      drawRate: { metals: 5, commonAlloys: 3, constructionGoods: 2 },
      prerequisites: ['metals', 'commonAlloys'],
      production: { constructionGoods: 1.5 },
    },
  ],

  networkSupply: {
    baseRatePerTick: 6,
    halfRateDistanceLy: 4,
    priceFactor: 0.25,
  },

  openMarket: {
    ratePerTick: 2,
    priceFactor: 1.6,
  },

  // A tenth of the galactic average, chosen for the Demo (2026-08-11).
  //
  // At parity a fortnight of absence bought 31.6 Orbital Yards, against roughly
  // half a day for an Architect who actually supplies one — absence was the
  // better strategy by an order of magnitude. At 0.10 the same fortnight buys
  // 3.2, or one Yard per 4.4 days, so Overflow still pays and playing still wins.
  //
  // The clamp was not the lever (ADR-0006) and the buy price could not carry it
  // alone: closing the same gap from that side needed openMarket.priceFactor at
  // 50.5x, which would price the Open Market out of the supply role it exists
  // for. `npm run scenarios` re-derives all of this. See docs/phase-0-findings.md.
  //
  // This is provisional in the sense that v1's real brake is Development Level's
  // cap curve, which is not in this fixture — but the Demo cannot ship without a
  // number, because `replay` refuses a log from another ruleset version.
  overflow: {
    priceFactor: 0.1,
  },
};

export function commodity(ruleset: Ruleset, id: CommodityId): Commodity {
  const found = ruleset.commodities.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown Commodity: ${id}`);
  return found;
}

export function buildType(ruleset: Ruleset, id: BuildTypeId): BuildType {
  const found = ruleset.buildTypes.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown Build type: ${id}`);
  return found;
}

/**
 * How long a Build takes with every Commodity arriving as fast as it can draw
 * it. This is a best case and nothing more — the real duration is an outcome of
 * supply (ADR-0004), and nothing may present this figure as a promise.
 */
export function bestCaseTicks(type: BuildType): number {
  let slowest = 0;
  for (const [id, required] of Object.entries(type.manifest)) {
    const rate = type.drawRate[id];
    if (!rate) throw new Error(`Build type ${type.id} has no draw rate for ${id}`);
    slowest = Math.max(slowest, (required ?? 0) / rate);
  }
  return slowest;
}

/** Credits per unit when the Open Market covers what the Network could not. */
export function marketPrice(ruleset: Ruleset, id: CommodityId): number {
  return commodity(ruleset, id).averagePrice * ruleset.openMarket.priceFactor;
}

/** Credits per unit of haulage when another of the Architect's Systems supplies it. */
export function networkPrice(ruleset: Ruleset, id: CommodityId): number {
  return commodity(ruleset, id).averagePrice * ruleset.networkSupply.priceFactor;
}

/** Credits per unit when production arrives at a full Stock and is sold. */
export function overflowPrice(ruleset: Ruleset, id: CommodityId): number {
  return commodity(ruleset, id).averagePrice * ruleset.overflow.priceFactor;
}
