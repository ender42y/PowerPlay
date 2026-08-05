import { degreesToRadians, offsetFrom } from './geometry';
import { PHASE_0_RULESET } from './ruleset';
import type { GameState, SystemId } from './types';

export const HOME: SystemId = 'kestrel';
export const NEAR: SystemId = 'vela-minor';
export const FAR: SystemId = 'tamber';

const ORIGIN = { x: 0, y: 0 };

/**
 * The shared Phase 0 fixture: three hardcoded Systems and three Commodities.
 *
 * The stocking is deliberately lopsided — Home makes Metals and no Alloys, the
 * near System makes Alloys and no Metals, and the far System under-produces the
 * Convergent Good. **This is a test fixture, not a game opening.** Its job is to
 * make all three Sourcing Cascade tiers reachable within a few minutes, which a
 * comfortable, balanced start would not.
 */
export function createPhase0State(galaxySeed = 1): GameState {
  return {
    tick: 0,
    carryMs: 0,
    // A float, not a game opening: Network Supply and the Open Market are both
    // paid tiers, so without starting Credits the fixture could never reach them.
    credits: 5_000,
    rulesetVersion: PHASE_0_RULESET.version,
    galaxySeed,
    nextBuildNumber: 1,
    builds: [],
    resumes: [],
    systems: [
      {
        id: HOME,
        name: 'Kestrel',
        position: ORIGIN,
        buildSlots: 4,
        production: { metals: 12 },
        stock: { metals: 800 },
      },
      {
        id: NEAR,
        name: 'Vela Minor',
        position: offsetFrom(ORIGIN, degreesToRadians(90), 3),
        buildSlots: 3,
        production: { commonAlloys: 8 },
        stock: { commonAlloys: 400 },
      },
      {
        id: FAR,
        name: 'Tamber',
        position: offsetFrom(ORIGIN, degreesToRadians(215), 12),
        buildSlots: 3,
        production: { constructionGoods: 0.6 },
        stock: { constructionGoods: 60 },
      },
    ],
  };
}
