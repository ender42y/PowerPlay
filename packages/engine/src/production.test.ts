import { describe, expect, it } from 'vitest';
import { createPhase0State, FAR, HOME } from './fixture';
import { applyProduction } from './production';
import { commodity, PHASE_0_RULESET } from './ruleset';
import { systemById } from './state';

const ruleset = PHASE_0_RULESET;
const metalsCap = commodity(ruleset, 'metals').stockCap;
const metalsPrice = commodity(ruleset, 'metals').averagePrice;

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

  it('sells Overflow at the galactic average price', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;
    const before = state.credits;

    applyProduction(state, ruleset);

    // A full System produces 12 Metals with nowhere to put them.
    expect(state.credits - before).toBe(12 * metalsPrice);
  });

  it('stores what fits and sells only the remainder', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap - 5;
    const before = state.credits;

    applyProduction(state, ruleset);

    expect(systemById(state, HOME).stock.metals).toBe(metalsCap);
    expect(state.credits - before).toBe(7 * metalsPrice);
  });

  it('reports what each System overflowed, so the Bench can show where Credits came from', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = metalsCap;

    const overflow = applyProduction(state, ruleset);

    expect(overflow[HOME]?.metals).toBe(12);
    expect(overflow[FAR]).toBeUndefined();
  });
});
