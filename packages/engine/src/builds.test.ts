import { describe, expect, it } from 'vitest';
import { commissionBuild } from './builds';
import { createPhase0State, HOME, NEAR } from './fixture';
import { PHASE_0_RULESET } from './ruleset';
import { freeSlots, systemById } from './state';

const ruleset = PHASE_0_RULESET;

describe('commissionBuild', () => {
  it('occupies a Build Slot for as long as the Build exists', () => {
    const state = createPhase0State();
    const before = freeSlots(state, HOME);

    commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    expect(freeSlots(state, HOME)).toBe(before - 1);
  });

  it('refuses once every Slot in the System is taken', () => {
    const state = createPhase0State();
    const slots = systemById(state, HOME).buildSlots;
    for (let i = 0; i < slots; i += 1) {
      commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    }

    expect(() => commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' })).toThrow(
      /Slot/i,
    );
  });

  it('refuses a Build whose Prerequisites the System does not already produce', () => {
    const state = createPhase0State();

    // The near System makes Alloys but no Metals, and a Foundry needs Metals.
    expect(() =>
      commissionBuild(state, ruleset, { systemId: NEAR, typeId: 'alloy-foundry' }),
    ).toThrow(/metals/i);
  });

  it('allows a Build whose Prerequisites the System produces', () => {
    const state = createPhase0State();

    expect(() =>
      commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' }),
    ).not.toThrow();
  });

  it('never consumes Stock to satisfy a Prerequisite', () => {
    const state = createPhase0State();
    const before = systemById(state, HOME).stock.metals;

    commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });

    expect(systemById(state, HOME).stock.metals).toBe(before);
  });

  it('fixes the Manifest at commission, so a later ruleset edit cannot rewrite it', () => {
    const state = createPhase0State();

    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
    build.manifest.metals = 1;

    expect(ruleset.buildTypes.find((t) => t.id === 'alloy-foundry')?.manifest.metals).toBe(450);
  });

  it('records the tick it was commissioned on and starts undelivered', () => {
    const state = createPhase0State();
    state.tick = 40;

    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    expect(build.commissionedAtTick).toBe(40);
    expect(build.delivered).toEqual({});
    expect(build.completedAtTick).toBeNull();
  });

  it('gives every Build a distinct id', () => {
    const state = createPhase0State();

    const first = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    const second = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    expect(first.id).not.toBe(second.id);
  });
});
