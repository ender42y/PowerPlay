import { describe, expect, it } from 'vitest';
import { createPhase0State, FAR, HOME } from './fixture';
import { applyProduction } from './production';
import { commodity, PHASE_0_RULESET } from './ruleset';
import { systemById } from './state';
import type { Ruleset } from './types';

const ruleset = PHASE_0_RULESET;
const metalsCap = commodity(ruleset, 'metals').stockCap;
const metalsPrice = commodity(ruleset, 'metals').averagePrice;

/** The balance lever of docs/phase-0-findings.md, varied to prove it is one. */
function withOverflowFactor(priceFactor: number): Ruleset {
  return { ...ruleset, overflow: { priceFactor } };
}

describe('applyProduction', () => {
  it('adds a tick of production to Stock', () => {
    const state = createPhase0State();

    applyProduction(state, ruleset);

    expect(systemById(state, HOME).stock.metals).toBe(812);
  });

  it('accumulates fractional production rather than rounding it away', () => {
    const state = createPhase0State();

    applyProduction(state, ruleset);

    expect(systemById(state, FAR).stock.constructionGoods).toBeCloseTo(60.6);
  });

  it('produces nothing a System has no industry for', () => {
    const state = createPhase0State();

    applyProduction(state, ruleset);

    expect(systemById(state, HOME).stock.commonAlloys ?? 0).toBe(0);
  });

  it('holds Stock at its cap', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;

    applyProduction(state, ruleset);

    expect(systemById(state, HOME).stock.metals).toBe(metalsCap);
  });

  // Pinned to the literal price rather than derived from the factor, so moving
  // the Overflow balance fails here loudly instead of passing vacuously. It has
  // done that once already: this read `12 * metalsPrice` while Overflow sold at
  // parity, and the Demo's balance decision brought it here.
  it('sells Overflow at a tenth of the galactic average, which is where Phase 0 has it set', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;
    const before = state.credits;

    applyProduction(state, ruleset);

    // A full System produces 12 Metals with nowhere to put them.
    expect(state.credits - before).toBeCloseTo(12 * metalsPrice * 0.1, 6);
  });

  it('takes the Overflow price from the ruleset, so absence can be priced', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;
    const before = state.credits;

    applyProduction(state, withOverflowFactor(0.25));

    expect(state.credits - before).toBe(12 * metalsPrice * 0.25);
  });

  it('prices Overflow without changing how much of it there is', () => {
    const atAverage = createPhase0State();
    const atQuarter = createPhase0State();
    for (const state of [atAverage, atQuarter]) {
      systemById(state, HOME).stock.metals = metalsCap;
    }

    const full = applyProduction(atAverage, ruleset);
    const discounted = applyProduction(atQuarter, withOverflowFactor(0.25));

    // The factor is a price and only a price: the same Metals overflow either
    // way, and Stock is untouched by what the sale fetched.
    expect(discounted).toEqual(full);
    expect(systemById(atQuarter, HOME).stock).toEqual(systemById(atAverage, HOME).stock);
  });

  it('can refuse to pay for Overflow at all', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;
    const before = state.credits;

    const overflow = applyProduction(state, withOverflowFactor(0));

    // Worth stating: at zero the Commodity is still lost, and the Bench must
    // keep reporting it — otherwise a System silently binning its production
    // looks identical to one that never produced.
    expect(state.credits).toBe(before);
    expect(overflow[HOME]?.metals).toBe(12);
  });

  it('stores what fits and sells only the remainder', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap - 5;
    const before = state.credits;

    applyProduction(state, ruleset);

    expect(systemById(state, HOME).stock.metals).toBe(metalsCap);
    expect(state.credits - before).toBeCloseTo(7 * metalsPrice * 0.1, 6);
  });

  it('reports what each System overflowed, so the Bench can show where Credits came from', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;

    const overflow = applyProduction(state, ruleset);

    expect(overflow[HOME]?.metals).toBe(12);
    expect(overflow[FAR]).toBeUndefined();
  });
});
