import { describe, expect, it } from 'vitest';
import { distanceLy } from './geometry';
import { PHASE_0_RULESET, bestCaseTicks, buildType, commodity } from './ruleset';
import { createPhase0State, FAR, HOME, NEAR } from './fixture';
import { systemById } from './state';

const ruleset = PHASE_0_RULESET;

describe('the Phase 0 ruleset', () => {
  it('covers one Track of two rungs plus a Convergent Good', () => {
    expect(ruleset.commodities.map((c) => c.id)).toEqual([
      'metals',
      'commonAlloys',
      'constructionGoods',
    ]);
  });

  it('spans Build types of roughly 5 minutes, 45 minutes and 8 hours of best-case supply', () => {
    expect(bestCaseTicks(buildType(ruleset, 'relay-post'))).toBe(5);
    expect(bestCaseTicks(buildType(ruleset, 'alloy-foundry'))).toBe(45);
    expect(bestCaseTicks(buildType(ruleset, 'orbital-yard'))).toBe(8 * 60);
  });

  it('prices the Open Market above the price Overflow sells at', () => {
    // The spread is the point: buying back what you sold must lose you Credits,
    // or absence and repurchase is free. Now that Overflow has a factor of its
    // own this can be said directly instead of assuming it sells at 1.0.
    expect(ruleset.openMarket.priceFactor).toBeGreaterThan(ruleset.overflow.priceFactor);
    expect(ruleset.networkSupply.priceFactor).toBeLessThan(ruleset.openMarket.priceFactor);
    // Kept absolute as well, because the spread alone goes slack the moment
    // Overflow drops below 1.0: a market selling under the galactic average
    // every other tier is priced against would satisfy the comparison above.
    expect(ruleset.openMarket.priceFactor).toBeGreaterThan(1);
  });

  it('advances in one-minute ticks', () => {
    expect(ruleset.tickMs).toBe(60_000);
  });
});

describe('the Phase 0 fixture', () => {
  // ROADMAP: the stocking is deliberately lopsided. This is a test fixture, not
  // a game opening — its job is to make all three cascade tiers reachable within
  // a few minutes, which a balanced start would not.
  it('gives Home Metals and no Alloys', () => {
    const home = systemById(createPhase0State(), HOME);

    expect(home.production.metals).toBeGreaterThan(0);
    expect(home.production.commonAlloys ?? 0).toBe(0);
  });

  it('gives the near System Alloys and no Metals', () => {
    const near = systemById(createPhase0State(), NEAR);

    expect(near.production.commonAlloys).toBeGreaterThan(0);
    expect(near.production.metals ?? 0).toBe(0);
  });

  it('has the far System under-produce Construction Goods', () => {
    const far = systemById(createPhase0State(), FAR);
    const yardDraw = buildType(ruleset, 'orbital-yard').drawRate.constructionGoods ?? 0;

    expect(far.production.constructionGoods).toBeGreaterThan(0);
    expect(far.production.constructionGoods).toBeLessThan(yardDraw);
  });

  it('places a near neighbour and a far one', () => {
    const state = createPhase0State();
    const home = systemById(state, HOME);

    expect(distanceLy(home.position, systemById(state, NEAR).position)).toBeCloseTo(3);
    expect(distanceLy(home.position, systemById(state, FAR).position)).toBeCloseTo(12);
  });

  it('leaves several Build Slots free in every System', () => {
    for (const system of createPhase0State().systems) {
      expect(system.buildSlots).toBeGreaterThanOrEqual(3);
    }
  });

  it('starts with no Builds committed', () => {
    const state = createPhase0State();

    expect(state.builds).toEqual([]);
    expect(state.tick).toBe(0);
  });

  // Network Supply and the Open Market both cost Credits, and Overflow takes
  // hours to print any. Without a float the fixture could only ever reach tier
  // one, which is exactly what it exists to avoid.
  it('seeds enough Credits for the lower two tiers to be reachable immediately', () => {
    expect(createPhase0State().credits).toBeGreaterThan(0);
  });

  it('stamps the ruleset version it was created under', () => {
    expect(createPhase0State().rulesetVersion).toBe(ruleset.version);
  });

  it('caps Stock per Commodity', () => {
    expect(commodity(ruleset, 'metals').stockCap).toBeGreaterThan(0);
  });
});
