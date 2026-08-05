import { describe, expect, it } from 'vitest';
import { createPhase0State } from '../src/fixture';
import { commodity, PHASE_0_RULESET } from '../src/ruleset';
import { advanceTicks } from '../src/tick';
import type { BuildType, Ruleset } from '../src/types';
import { credits, renderEconomy, renderTable, round } from './report';

const ruleset = PHASE_0_RULESET;
const TWO_WEEKS_IN_TICKS = 14 * 24 * 60;

/** What it would cost to buy a Build's entire Manifest at Open Market prices. */
function marketCostOf(type: BuildType, rules: Ruleset): number {
  return Object.entries(type.manifest).reduce(
    (total, [id, units]) =>
      total + (units ?? 0) * commodity(rules, id).averagePrice * rules.openMarket.priceFactor,
    0,
  );
}

/**
 * ROADMAP experiment 1 — *does two weeks of Overflow accumulate enough Credits to
 * simply buy the next several Builds at market?* If so, absence is a strategy and
 * the supply game collapses into an idle-and-purchase game.
 */
describe('two weeks of untouched Overflow', () => {
  it('measures what an absence is worth against the price of building', () => {
    const state = createPhase0State();
    const opening = state.credits;

    advanceTicks(state, ruleset, TWO_WEEKS_IN_TICKS);
    const earned = state.credits - opening;

    const affordability = ruleset.buildTypes.map((type) => {
      const cost = marketCostOf(type, ruleset);
      return {
        type,
        cost,
        buys: earned / cost,
      };
    });

    console.log(`\nTwo weeks idle, from the Phase 0 fixture (${TWO_WEEKS_IN_TICKS} ticks)\n`);
    console.log(renderEconomy(state, ruleset));
    console.log(`\nOverflow earned: ${credits(earned)} Credits\n`);
    console.log(
      renderTable(
        ['Build type', 'Manifest at market', 'Absence buys'],
        affordability.map((entry) => [
          entry.type.name,
          `${credits(entry.cost)} Cr`,
          `${round(entry.buys)}x`,
        ]),
      ),
    );

    // Locked in as a regression guard, not as a claim that this is balanced.
    expect(Math.round(earned)).toBe(3_299_280);

    const yard = affordability.find((entry) => entry.type.id === 'orbital-yard');
    expect(yard?.buys).toBeGreaterThan(1);

    console.log(
      [
        '',
        'VERDICT: absence is currently a strategy. A fortnight away buys tens of',
        "Orbital Yards outright, so the supply game can be skipped by leaving. Per",
        'ADR-0006 the lever is Open Market pricing, not the clamp — this fixture',
        'reaches every Stock cap inside 32 hours and then prints Credits unopposed',
        'for the rest of the fortnight.',
        '',
      ].join('\n'),
    );
  });

  it('shows the Systems reaching their caps, which is what turns production into Credits', () => {
    const state = createPhase0State();

    advanceTicks(state, ruleset, TWO_WEEKS_IN_TICKS);

    for (const system of state.systems) {
      for (const [commodityId, stock] of Object.entries(system.stock)) {
        expect(stock).toBe(commodity(ruleset, commodityId).stockCap);
      }
    }
  });
});
