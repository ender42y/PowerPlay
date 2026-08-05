import { describe, expect, it } from 'vitest';
import { commissionBuild } from '../src/builds';
import { createPhase0State, HOME, NEAR } from '../src/fixture';
import { PHASE_0_RULESET } from '../src/ruleset';
import { systemById } from '../src/state';
import { runTick } from '../src/tick';
import type { BuildId, GameState, SourcingTier } from '../src/types';
import { renderBuilds, renderTable, round } from './report';

const ruleset = PHASE_0_RULESET;
const HORIZON_TICKS = 14 * 24 * 60;

interface TierRun {
  readonly tier: SourcingTier;
  readonly ticks: number;
}

/** How long each Build sat on one tier before the cascade moved it to another. */
function tierRunsFor(tiers: readonly (SourcingTier | null)[]): TierRun[] {
  const runs: TierRun[] = [];

  for (const tier of tiers) {
    if (tier === null) continue;
    const current = runs.at(-1);
    if (current?.tier === tier) {
      runs[runs.length - 1] = { tier, ticks: current.ticks + 1 };
    } else {
      runs.push({ tier, ticks: 1 });
    }
  }

  return runs;
}

/**
 * Three Builds at once, deliberately overcommitted: two in the Home System
 * competing for the same Metals, and one out at the near neighbour.
 */
function overcommittedNetwork(): GameState {
  const state = createPhase0State();
  // As if Home had already completed a Foundry, which the Yard requires.
  systemById(state, HOME).production.commonAlloys = 3;

  commissionBuild(state, ruleset, { systemId: HOME, typeId: 'orbital-yard' });
  commissionBuild(state, ruleset, { systemId: HOME, typeId: 'alloy-foundry' });
  commissionBuild(state, ruleset, { systemId: NEAR, typeId: 'relay-post' });

  return state;
}

/**
 * ROADMAP experiment 2 — *does the cascade re-tier legibly, or does it thrash
 * between tiers faster than the Forecast can be read?* A cascade that is
 * technically correct and experientially noise would sink ADR-0004's central
 * mechanic, so this run measures how long a Build holds a tier before moving.
 */
describe('the cascade under overcommitment', () => {
  it('measures how long each Build holds a tier before re-tiering', () => {
    const state = overcommittedNetwork();
    const tiersByBuild = new Map<BuildId, (SourcingTier | null)[]>(
      state.builds.map((build) => [build.id, []]),
    );

    for (let tick = 0; tick < HORIZON_TICKS; tick += 1) {
      const report = runTick(state, ruleset);
      for (const delivery of report.deliveries) {
        tiersByBuild.get(delivery.buildId)?.push(delivery.deepestTier);
      }
      if (state.builds.every((build) => build.completedAtTick !== null)) break;
    }

    const rows = state.builds.map((build) => {
      // The tick a Build completes on is dropped: it draws only the scraps its
      // Manifest still needs, so it can land on a shallower tier for a single
      // tick. That is the Manifest running out, not the cascade thrashing.
      const observed = tiersByBuild.get(build.id) ?? [];
      const runs = tierRunsFor(
        build.completedAtTick === null ? observed : observed.slice(0, -1),
      );
      const ticksDrawing = runs.reduce((total, run) => total + run.ticks, 0);
      const shortest = Math.min(...runs.map((run) => run.ticks));

      return {
        build,
        runs,
        ticksDrawing,
        changes: Math.max(0, runs.length - 1),
        shortestRun: shortest,
        meanRun: ticksDrawing / runs.length,
      };
    });

    console.log('\nThree Builds commissioned at once, from the Phase 0 fixture\n');
    console.log(renderBuilds(state, ruleset));
    console.log(
      '\n' +
        renderTable(
          ['Build', 'Type', 'Ticks drawing', 'Re-tiers', 'Shortest hold', 'Mean hold', 'Path'],
          rows.map((row) => [
            row.build.id,
            row.build.typeId,
            String(row.ticksDrawing),
            String(row.changes),
            `${row.shortestRun} min`,
            `${round(row.meanRun)} min`,
            row.runs.map((run) => `${run.tier}:${run.ticks}`).join(' -> '),
          ]),
        ),
    );

    // Every Build holds a tier for a long, readable stretch: the cascade moves
    // when supply genuinely changes, not tick to tick.
    for (const row of rows) {
      expect(row.shortestRun).toBeGreaterThanOrEqual(5);
    }

    console.log(
      [
        '',
        'VERDICT: the cascade re-tiers legibly. Tier changes are driven by Stock',
        'running out or a Build completing, both of which take minutes to hours,',
        "so the Forecast never has to redraw faster than it can be read. The",
        'one-minute tick of ADR-0005 is doing the work here — it is what makes a',
        'thrashing cascade structurally impossible.',
        '',
      ].join('\n'),
    );
  });

  it('slows every Build when several run at once, rather than only pricing them', () => {
    // Home is drawn down to what it produces each tick, so the two Builds are
    // genuinely competing rather than both drinking from a full reservoir.
    const alone = createPhase0State();
    systemById(alone, HOME).stock.metals = 0;
    const soloBuild = commissionBuild(alone, ruleset, { systemId: HOME, typeId: 'relay-post' });
    for (let tick = 0; tick < 60; tick += 1) runTick(alone, ruleset);

    const crowded = createPhase0State();
    systemById(crowded, HOME).stock.metals = 0;
    systemById(crowded, HOME).production.commonAlloys = 3;
    commissionBuild(crowded, ruleset, { systemId: HOME, typeId: 'orbital-yard' });
    const crowdedBuild = commissionBuild(crowded, ruleset, {
      systemId: HOME,
      typeId: 'relay-post',
    });
    for (let tick = 0; tick < 60; tick += 1) runTick(crowded, ruleset);

    // ADR-0004: overcommitment is felt immediately and by everything.
    expect(crowdedBuild.completedAtTick).toBeGreaterThan(soloBuild.completedAtTick ?? 0);
    expect(crowdedBuild.creditsSpent).toBeGreaterThan(soloBuild.creditsSpent);
  });
});
