import { describe, expect, it } from 'vitest';
import { commissionBuild } from './builds';
import { createPhase0State, FAR, HOME } from './fixture';
import { PHASE_0_RULESET } from './ruleset';
import { freeSlots, systemById } from './state';
import { advanceBy, advanceTicks } from './tick';

const ruleset = PHASE_0_RULESET;

describe('advanceTicks', () => {
  it('completes a well-supplied Build in its best-case time', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 5);

    expect(build.completedAtTick).toBe(5);
  });

  it('does not complete it a tick early', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 4);

    expect(build.completedAtTick).toBeNull();
  });

  // ADR-0005: state resolution is the tick, but event precision is sub-tick. A
  // 5-minute Build must not finish up to 59 seconds late.
  it('records completion part-way through a tick', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    build.delivered.metals = 47;
    state.tick = 47;

    advanceTicks(state, ruleset, 1);

    expect(build.completedAtTick).toBeCloseTo(47.3);
    expect(state.tick).toBe(48);
  });

  it('takes longer than best case when supply falls short', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = 0;
    systemById(state, HOME).production = {};
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    // Nobody else stocks Metals, so all 50 come from the market at 2 a tick.
    advanceTicks(state, ruleset, 5);
    expect(build.completedAtTick).toBeNull();

    advanceTicks(state, ruleset, 20);
    expect(build.completedAtTick).toBe(25);
  });

  it('alters its System industry on completion', () => {
    const state = createPhase0State();
    commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 5);

    expect(systemById(state, HOME).production.metals).toBe(14);
  });

  it('keeps its Slot after completing — one Slot holds one Build, permanently', () => {
    const state = createPhase0State();
    const before = freeSlots(state, HOME);
    commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 20);

    expect(freeSlots(state, HOME)).toBe(before - 1);
  });

  it('stops drawing once complete', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 5);
    const spent = build.creditsSpent;
    const stockAtCompletion = systemById(state, HOME).stock.metals ?? 0;

    advanceTicks(state, ruleset, 10);

    expect(build.delivered.metals).toBe(50);
    expect(build.creditsSpent).toBe(spent);
    // Production keeps climbing; nothing is drawn back out.
    expect(systemById(state, HOME).stock.metals).toBeGreaterThan(stockAtCompletion);
  });

  it('produces before Builds draw, so a tick of production is available the same tick', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = 0;
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    advanceTicks(state, ruleset, 1);

    // Home produces 12 Metals a tick and the Post draws 10 of them locally.
    expect(build.sourced.metals?.local).toBe(10);
  });

  it('banks Overflow while nothing is being built', () => {
    const state = createPhase0State();
    systemById(state, FAR).stock.constructionGoods = 1_200;
    const before = state.credits;

    advanceTicks(state, ruleset, 10);

    expect(state.credits).toBeGreaterThan(before);
  });

  it('advances the tick counter', () => {
    const state = createPhase0State();

    advanceTicks(state, ruleset, 12);

    expect(state.tick).toBe(12);
  });
});

describe('advanceBy', () => {
  it('runs one tick a minute', () => {
    const state = createPhase0State();

    advanceBy(state, ruleset, 10 * 60_000);

    expect(state.tick).toBe(10);
  });

  it('carries a part-minute rather than losing or rounding it', () => {
    const state = createPhase0State();

    advanceBy(state, ruleset, 90_000);
    expect(state.tick).toBe(1);
    expect(state.carryMs).toBe(30_000);

    advanceBy(state, ruleset, 30_000);
    expect(state.tick).toBe(2);
    expect(state.carryMs).toBe(0);
  });

  it('ignores time running backwards', () => {
    const state = createPhase0State();

    advanceBy(state, ruleset, -5_000);

    expect(state.tick).toBe(0);
    expect(state.carryMs).toBe(0);
  });

  it('runs the same code path whether or not anyone was watching', () => {
    const live = createPhase0State();
    commissionBuild(live, ruleset, { systemId: HOME, typeId: 'relay-post' });
    for (let i = 0; i < 480; i += 1) advanceBy(live, ruleset, 60_000);

    const returning = createPhase0State();
    commissionBuild(returning, ruleset, { systemId: HOME, typeId: 'relay-post' });
    advanceBy(returning, ruleset, 480 * 60_000);

    expect(returning).toEqual(live);
  });
});
