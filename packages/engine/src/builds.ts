import { buildType } from './ruleset';
import { amountOf, freeSlots, systemById } from './state';
import type { BuildState, BuildTypeId, CommodityId, GameState, Ruleset, SystemId } from './types';

export interface CommissionRequest {
  readonly systemId: SystemId;
  readonly typeId: BuildTypeId;
}

/**
 * Commission a Build into one of a System's Slots.
 *
 * Prerequisites are checked once, here, against what the System *produces* —
 * never against its Stock, and they are never consumed. No Build's output ever
 * feeds another Build's input.
 */
export function commissionBuild(
  state: GameState,
  ruleset: Ruleset,
  request: CommissionRequest,
): BuildState {
  const system = systemById(state, request.systemId);
  const type = buildType(ruleset, request.typeId);

  if (freeSlots(state, system.id) <= 0) {
    throw new Error(`${system.name} has no free Build Slot`);
  }

  for (const prerequisite of type.prerequisites) {
    if (amountOf(system.production, prerequisite) <= 0) {
      throw new Error(`${system.name} does not produce ${prerequisite}, required by ${type.name}`);
    }
  }

  const build: BuildState = {
    id: `build-${state.nextBuildNumber}`,
    systemId: system.id,
    typeId: type.id,
    // Copied, not referenced: the Manifest is fixed at commission.
    manifest: { ...type.manifest },
    delivered: {},
    sourced: {},
    creditsSpent: 0,
    commissionedAtTick: state.tick,
    completedAtTick: null,
    deepestTierLastTick: null,
  };

  state.nextBuildNumber += 1;
  state.builds.push(build);

  return build;
}

/** How much of each Commodity a Build still has outstanding. */
export function remainingOf(build: BuildState, commodityId: CommodityId): number {
  return Math.max(0, amountOf(build.manifest, commodityId) - amountOf(build.delivered, commodityId));
}

export function isManifestFilled(build: BuildState): boolean {
  return Object.keys(build.manifest).every((id) => remainingOf(build, id) <= 0);
}
