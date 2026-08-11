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

/** Credits an Architect who never opened the app banks over the clamp window. */
function bankedOverAFortnight(rules: Ruleset): number {
  const state = createPhase0State();
  const opening = state.credits;
  advanceTicks(state, rules, TWO_WEEKS_IN_TICKS);
  return state.credits - opening;
}

function withOverflowFactor(priceFactor: number): Ruleset {
  return { ...ruleset, overflow: { priceFactor } };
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

    // Locked in as a regression guard. It was 3,299,280 while Overflow sold at
    // parity; the Demo's balance decision divided it by ten.
    expect(Math.round(earned)).toBe(329_928);

    const yard = affordability.find((entry) => entry.type.id === 'orbital-yard');

    // The two halves of the decision, as an assertion rather than a claim.
    // Absence must still pay — an idle game whose idling earns nothing has
    // removed the reason to come back. It must not pay like *playing*, though:
    // an Architect who supplies an Orbital Yard has one inside a day, so buying
    // one outright every 4-odd days has to stay the worse deal.
    expect(yard?.buys).toBeGreaterThan(1);
    expect(yard?.buys).toBeLessThan(10);

    console.log(
      [
        '',
        'VERDICT: absence pays, and playing pays better. A fortnight away buys',
        `${round(yard?.buys ?? 0)} Orbital Yards — one per ${round(14 / (yard?.buys ?? 1))} days — against roughly half a`,
        'day for an Architect who actually supplies one. At parity this figure',
        'was 31.6x and absence was the dominant strategy; overflow.priceFactor',
        'is now 0.10 (ruleset phase0-2). The clamp still bounds the window and',
        'nothing bounds the rate inside it — the sell price is what bounds the',
        'rate. See the sweep below for what the alternatives cost.',
        '',
      ].join('\n'),
    );
  });

  /**
   * Which price to move, and to what.
   *
   * ADR-0006 rules out the clamp, which leaves the buy price and the sell price.
   * This run exists because those two are not interchangeable and the difference
   * is not obvious from the rules alone.
   */
  it('prices an absence at each candidate Overflow factor', () => {
    const yard = ruleset.buildTypes.find((type) => type.id === 'orbital-yard');
    if (!yard) throw new Error('The Orbital Yard is what this run measures against.');
    const yardCost = marketCostOf(yard, ruleset);

    // Whatever the ruleset actually ships is always one of the rows, so this run
    // can never describe a world the game is not in.
    const shipping = ruleset.overflow.priceFactor;
    const candidates = [...new Set([1, 0.5, 0.25, 0.1, 0.05, 0, shipping])].sort((a, b) => b - a);
    const sweep = candidates.map((priceFactor) => {
      const banked = bankedOverAFortnight(withOverflowFactor(priceFactor));
      return { priceFactor, banked, yards: banked / yardCost };
    });
    const parity = sweep.find((entry) => entry.priceFactor === 1);
    const current = sweep.find((entry) => entry.priceFactor === shipping);
    if (!parity || !current) throw new Error('The sweep must cover both parity and the shipping factor.');

    console.log('\nWhat a fortnight of absence is worth, by Overflow price factor\n');
    console.log(
      renderTable(
        ['Overflow factor', 'Banked in 14 days', 'Orbital Yards', 'Days per Yard'],
        sweep.map((entry) => [
          `${round(entry.priceFactor, 2)}${entry.priceFactor === shipping ? ' <- shipping' : ''}`,
          `${credits(entry.banked)} Cr`,
          `${round(entry.yards)}x`,
          // At the fortnight's own average rate — the early hours before the
          // caps fill earn less, so this is a little pessimistic and never flattering.
          entry.yards === 0 ? 'never' : round(14 / entry.yards),
        ]),
      ),
    );

    // The sell price is a real lever: it moves the outcome proportionally, all
    // the way to zero. Absence earning nothing is a coherent (if severe) choice.
    expect(parity.yards).toBeGreaterThan(30);
    expect(sweep.at(-1)?.banked).toBe(0);
    for (const [index, entry] of sweep.entries()) {
      if (index === 0) continue;
      expect(entry.banked).toBeLessThan(sweep[index - 1]?.banked ?? Infinity);
    }

    // The buy price is not, on its own. Measured from parity rather than from
    // whatever ships, because this is the finding that motivated the lever and
    // it must stay assertable after the lever is pulled. Overflow income does
    // not depend on the market's factor, so closing the gap from that side alone
    // means charging this multiple of the galactic average — for the tier whose
    // whole job is guaranteeing a Build never fully stalls, and billing it to the
    // Architect who is present rather than the one who is absent.
    const marketFactorNeeded = (ruleset.openMarket.priceFactor * parity.banked) / yardCost;
    expect(marketFactorNeeded).toBeGreaterThan(50);

    console.log(
      [
        '',
        `From parity, closing the gap from the buy side instead would need`,
        `openMarket.priceFactor at ${round(marketFactorNeeded)}x the galactic average — it is ${round(
          ruleset.openMarket.priceFactor,
          2,
        )}x — just`,
        'to make a fortnight worth one Orbital Yard. That would price the Open',
        'Market out of the supply role it exists for, and would charge the cost to',
        'the Architect who plays. The sell price does the same work without',
        'touching either — and phase 2 needs Overflow to have an explicit',
        'destination regardless (ROADMAP).',
        '',
        shipping === 1
          ? [
              'STILL OPEN: which factor. The ruleset ships 1.0, which is what Overflow',
              'has always fetched, so nothing has been rebalanced yet.',
            ].join('\n')
          : [
              `SHIPPING: overflow.priceFactor is ${round(shipping, 2)}. A fortnight of absence`,
              `banks ${credits(current.banked)} Cr — ${round(current.yards)} Orbital Yards.`,
            ].join('\n'),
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
