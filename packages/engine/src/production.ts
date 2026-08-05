import { commodity } from './ruleset';
import { addAmount, amountOf } from './state';
import type { CommodityAmounts, GameState, Ruleset, SystemId } from './types';

/** What each System produced with nowhere to put it, keyed by System. */
export type OverflowReport = Partial<Record<SystemId, CommodityAmounts>>;

/**
 * One tick of production.
 *
 * Stock climbs toward its cap; production arriving at a full Stock is Overflow
 * and is sold automatically at the galactic average price. Overflow is the only
 * source of Credits in Phase 0. The sale is deliberately confined to these few
 * lines and reported back to the caller, because phase 2 adds community goals as
 * a second destination for it — but the choice of destination is not modelled
 * yet, and inventing the seam before there is a second option to put behind it
 * would be guessing at a shape.
 */
export function applyProduction(state: GameState, ruleset: Ruleset): OverflowReport {
  const report: OverflowReport = {};

  for (const system of state.systems) {
    for (const [id, rate] of Object.entries(system.production)) {
      if (!rate) continue;

      const cap = commodity(ruleset, id).stockCap;
      const room = Math.max(0, cap - amountOf(system.stock, id));
      const stored = Math.min(rate, room);
      const overflow = rate - stored;

      addAmount(system.stock, id, stored);

      if (overflow > 0) {
        state.credits += overflow * commodity(ruleset, id).averagePrice;
        const systemOverflow = (report[system.id] ??= {});
        addAmount(systemOverflow, id, overflow);
      }
    }
  }

  return report;
}
