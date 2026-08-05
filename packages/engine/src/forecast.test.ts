import { describe, expect, it } from 'vitest';
import { commissionBuild } from './builds';
import { createPhase0State, FAR, HOME } from './fixture';
import { forecastBuild, forecastCommission } from './forecast';
import { PHASE_0_RULESET } from './ruleset';
import { systemById } from './state';
import { advanceTicks } from './tick';
import type { GameState } from './types';

const ruleset = PHASE_0_RULESET;

function homeWithAlloyIndustry(): GameState {
  const state = createPhase0State();
  systemById(state, HOME).production.commonAlloys = 3;
  return state;
}

describe('forecastCommission', () => {
  it('fills a well-supplied Build entirely from Local Stock, for nothing', () => {
    const forecast = forecastCommission(createPhase0State(), ruleset, {
      systemId: HOME,
      typeId: 'relay-post',
    });

    expect(forecast.lines.metals?.fromTier.local).toBe(50);
    expect(forecast.credits).toBe(0);
    expect(forecast.ticksToComplete).toBe(5);
    expect(forecast.deepestTier).toBe('local');
  });

  it('shows which tier each Commodity comes from, not just a total', () => {
    const forecast = forecastCommission(createPhase0State(), ruleset, {
      systemId: HOME,
      typeId: 'alloy-foundry',
    });

    // Home has the Metals and none of the Alloys.
    expect(forecast.lines.metals?.fromTier.local).toBe(450);
    expect(forecast.lines.commonAlloys?.fromTier.local).toBe(0);
    expect(forecast.lines.commonAlloys?.fromTier.network).toBeGreaterThan(0);
    expect(forecast.lines.commonAlloys?.fromTier.market).toBeGreaterThan(0);
  });

  it('states the Credits the plan implies', () => {
    const forecast = forecastCommission(createPhase0State(), ruleset, {
      systemId: HOME,
      typeId: 'alloy-foundry',
    });

    expect(forecast.credits).toBeGreaterThan(0);
    expect(forecast.credits).toBeCloseTo(
      Object.values(forecast.lines).reduce((total, line) => total + (line?.credits ?? 0), 0),
    );
  });

  // ADR-0004: the figure shown at commission is a best-case estimate, not a
  // promise — and under-supply is exactly what makes it move.
  it('forecasts longer than best case when the Network cannot keep up', () => {
    const forecast = forecastCommission(homeWithAlloyIndustry(), ruleset, {
      systemId: HOME,
      typeId: 'orbital-yard',
    });

    expect(forecast.ticksToComplete).toBeGreaterThan(8 * 60);
  });

  it('reports the deepest tier the plan has to reach', () => {
    const forecast = forecastCommission(homeWithAlloyIndustry(), ruleset, {
      systemId: HOME,
      typeId: 'orbital-yard',
    });

    expect(forecast.deepestTier).toBe('market');
  });

  it('counts how often the plan re-tiers, so thrashing is measurable', () => {
    const forecast = forecastCommission(createPhase0State(), ruleset, {
      systemId: HOME,
      typeId: 'relay-post',
    });

    // A Build that never leaves Local Stock never re-tiers.
    expect(forecast.tierChanges).toBe(0);
  });

  it('leaves the present untouched — it is a projection, not a commitment', () => {
    const state = createPhase0State();
    const before = structuredClone(state);

    forecastCommission(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });

    expect(state).toEqual(before);
  });

  it('gives no completion time for a Build that stalls inside the horizon', () => {
    const state = createPhase0State();
    state.credits = 0;
    systemById(state, HOME).stock.metals = 0;
    systemById(state, HOME).production = {};

    const forecast = forecastCommission(
      state,
      ruleset,
      { systemId: HOME, typeId: 'relay-post' },
      { horizonTicks: 100 },
    );

    expect(forecast.ticksToComplete).toBeNull();
    expect(forecast.horizonTicks).toBe(100);
  });

  it('refuses to forecast a Build the System could not commission', () => {
    expect(() =>
      forecastCommission(createPhase0State(), ruleset, {
        systemId: FAR,
        typeId: 'alloy-foundry',
      }),
    ).toThrow(/metals/i);
  });

  it('predicts what actually happens', () => {
    const state = homeWithAlloyIndustry();
    const forecast = forecastCommission(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });

    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
    advanceTicks(state, ruleset, forecast.ticksToComplete ?? 0);

    expect(build.completedAtTick).not.toBeNull();
    expect(build.creditsSpent).toBeCloseTo(forecast.credits);
    expect(build.sourced.commonAlloys?.network).toBeCloseTo(
      forecast.lines.commonAlloys?.fromTier.network ?? 0,
    );
  });
});

describe('forecastBuild', () => {
  it('re-forecasts a Build in flight from where it now stands', () => {
    const state = homeWithAlloyIndustry();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
    const atCommission = forecastBuild(state, ruleset, build.id);

    advanceTicks(state, ruleset, 20);
    const later = forecastBuild(state, ruleset, build.id);

    expect(later.ticksToComplete).toBeLessThan(atCommission.ticksToComplete ?? Infinity);
    // Only the outstanding Manifest is still to be sourced.
    expect(later.lines.metals?.required).toBeLessThan(450);
  });

  it('re-prices as supply conditions move', () => {
    const state = homeWithAlloyIndustry();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
    const before = forecastBuild(state, ruleset, build.id);

    // A shipment of Alloys arrives at Home, so the Network and market drop out.
    systemById(state, HOME).stock.commonAlloys = 400;
    const after = forecastBuild(state, ruleset, build.id);

    expect(after.credits).toBeLessThan(before.credits);
    expect(after.deepestTier).toBe('local');
    // The estimate itself does not move: this Manifest is Metals-bound, and the
    // Alloys were never what was holding it up. Sourcing changed the price, not
    // the pace — which is exactly the distinction the Forecast has to show.
    expect(after.ticksToComplete).toBe(before.ticksToComplete);
  });

  it('re-times when the Commodity that was holding it up arrives', () => {
    const state = createPhase0State();
    systemById(state, HOME).stock.metals = 0;
    systemById(state, HOME).production = {};
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });

    // Market-rationed to 2 Metals a tick: 25 ticks for a 5-tick Build.
    const rationed = forecastBuild(state, ruleset, build.id);
    expect(rationed.ticksToComplete).toBe(25);

    systemById(state, HOME).stock.metals = 500;
    const supplied = forecastBuild(state, ruleset, build.id);

    expect(supplied.ticksToComplete).toBe(5);
    expect(supplied.credits).toBe(0);
  });

  it('reports a completed Build as needing nothing further', () => {
    const state = createPhase0State();
    const build = commissionBuild(state, ruleset, { systemId: HOME, typeId: 'relay-post' });
    advanceTicks(state, ruleset, 5);

    const forecast = forecastBuild(state, ruleset, build.id);

    expect(forecast.ticksToComplete).toBe(0);
    expect(forecast.credits).toBe(0);
  });
});
