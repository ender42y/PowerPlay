import { describe, expect, it } from 'vitest';
import { commissionBuild } from './builds';
import { deliverToBuild } from './cascade';
import { createPhase0State, FAR, HOME, NEAR } from './fixture';
import { marketPrice, networkPrice, PHASE_0_RULESET } from './ruleset';
import { systemById } from './state';
import type { GameState } from './types';

const ruleset = PHASE_0_RULESET;

/** A Foundry at Home draws 10 Metals and 5 Common Alloys a tick. */
function foundryAtHome(state: GameState) {
  return commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
}

/**
 * A Yard draws all three Commodities, so it is the Build that reaches every
 * tier. Its Prerequisites assume Home has already completed a Foundry.
 */
function yardAtHome(state: GameState) {
  systemById(state, HOME).production.commonAlloys = 3;
  return commissionBuild(state, ruleset, { systemId: HOME, typeId: 'orbital-yard' });
}

describe('the Sourcing Cascade', () => {
  it('draws from Local Stock first, for free', () => {
    const state = createPhase0State();
    const build = foundryAtHome(state);
    const before = systemById(state, HOME).stock.metals;

    const delivery = deliverToBuild(state, ruleset, build);

    expect(delivery.byCommodity.metals?.fromTier.local).toBe(10);
    expect(delivery.byCommodity.metals?.credits).toBe(0);
    expect(systemById(state, HOME).stock.metals).toBe((before ?? 0) - 10);
  });

  it('falls to Network Supply for a Commodity the System does not hold', () => {
    const state = createPhase0State();
    const build = foundryAtHome(state);

    const delivery = deliverToBuild(state, ruleset, build);
    const alloys = delivery.byCommodity.commonAlloys;

    // Home has no Alloys at all, so every unit comes from Vela Minor.
    expect(alloys?.fromTier.local).toBe(0);
    expect(alloys?.fromTier.network).toBeGreaterThan(0);
    expect(systemById(state, NEAR).stock.commonAlloys).toBeLessThan(400);
  });

  it('charges haulage for Network Supply and a premium for the Open Market', () => {
    const state = createPhase0State();
    const build = foundryAtHome(state);
    const before = state.credits;

    const delivery = deliverToBuild(state, ruleset, build);
    const alloys = delivery.byCommodity.commonAlloys;

    // Vela Minor cannot ship the full 5 a tick at 3 ly, so the shortfall spills
    // to the market — at four times the haulage price per unit.
    expect(alloys?.fromTier.market).toBeGreaterThan(0);
    expect(alloys?.credits).toBeCloseTo(
      (alloys?.fromTier.network ?? 0) * networkPrice(ruleset, 'commonAlloys') +
        (alloys?.fromTier.market ?? 0) * marketPrice(ruleset, 'commonAlloys'),
    );
    expect(state.credits).toBeCloseTo(before - delivery.credits);
  });

  it('ships more slowly from a distant System than a near one', () => {
    const near = createPhase0State();
    systemById(near, NEAR).stock.constructionGoods = 500;
    const nearDelivery = deliverToBuild(
      near,
      ruleset,
      yardAtHome(near),
    );

    const far = createPhase0State();
    systemById(far, FAR).stock.constructionGoods = 500;
    const farDelivery = deliverToBuild(
      far,
      ruleset,
      yardAtHome(far),
    );

    expect(nearDelivery.byCommodity.constructionGoods?.fromTier.network).toBeGreaterThan(
      farDelivery.byCommodity.constructionGoods?.fromTier.network ?? 0,
    );
  });

  it('falls to the Open Market for what the Network cannot cover, at a premium', () => {
    const state = createPhase0State();
    state.credits = 10_000;
    // Nobody in the Network holds Construction Goods.
    systemById(state, FAR).stock.constructionGoods = 0;
    const build = yardAtHome(state);

    const delivery = deliverToBuild(state, ruleset, build);
    const goods = delivery.byCommodity.constructionGoods;

    expect(goods?.fromTier.network).toBe(0);
    expect(goods?.fromTier.market).toBe(ruleset.openMarket.ratePerTick);
    expect(goods?.credits).toBeCloseTo(
      ruleset.openMarket.ratePerTick * marketPrice(ruleset, 'constructionGoods'),
    );
  });

  it('reports the deepest tier it had to reach', () => {
    const state = createPhase0State();
    state.credits = 10_000;
    systemById(state, FAR).stock.constructionGoods = 0;
    const build = yardAtHome(state);

    expect(deliverToBuild(state, ruleset, build).deepestTier).toBe('market');
  });

  it('stays on Local Stock when Local Stock covers the whole draw', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    expect(deliverToBuild(state, ruleset, build).deepestTier).toBe('local');
  });

  it('never delivers more than the Manifest still needs', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    build.delivered.metals = 46;

    const delivery = deliverToBuild(state, ruleset, build);

    expect(delivery.byCommodity.metals?.fromTier.local).toBe(4);
    expect(build.delivered.metals).toBe(50);
  });

  it('delivers nothing to a Commodity already fully delivered', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    build.delivered.metals = 50;

    expect(deliverToBuild(state, ruleset, build).byCommodity.metals).toBeUndefined();
  });

  // ADR-0004: running many Builds at once slows and prices *all* of them. This
  // is the throttle that makes "how many at a time" the central decision.
  it('makes concurrent Builds compete for the same Local Stock', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = 12;
    const first = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    const second = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    const firstDelivery = deliverToBuild(state, ruleset, first);
    const secondDelivery = deliverToBuild(state, ruleset, second);

    expect(firstDelivery.byCommodity.metals?.fromTier.local).toBe(10);
    expect(secondDelivery.byCommodity.metals?.fromTier.local).toBe(2);
    expect(secondDelivery.deepestTier).toBe('market');
  });

  it('cannot buy what the Architect has no Credits for', () => {
    const state = createPhase0State();
    state.credits = 0;
    systemById(state, FAR).stock.constructionGoods = 0;
    const build = yardAtHome(state);

    const delivery = deliverToBuild(state, ruleset, build);

    expect(delivery.byCommodity.constructionGoods?.fromTier.market).toBe(0);
    expect(state.credits).toBeGreaterThanOrEqual(0);
  });

  it('accumulates the fill plan on the Build as it is actually filled', () => {
    const state = createPhase0State();
    const build = foundryAtHome(state);

    deliverToBuild(state, ruleset, build);
    deliverToBuild(state, ruleset, build);

    expect(build.sourced.metals?.local).toBe(20);
    expect(build.delivered.metals).toBe(20);
    expect(build.creditsSpent).toBeGreaterThan(0);
  });
});
