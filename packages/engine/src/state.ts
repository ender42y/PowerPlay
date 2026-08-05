import type {
  BuildId,
  BuildState,
  CommodityAmounts,
  CommodityId,
  GameState,
  SystemId,
  SystemState,
} from './types';

export function systemById(state: GameState, id: SystemId): SystemState {
  const found = state.systems.find((system) => system.id === id);
  if (!found) throw new Error(`Unknown System: ${id}`);
  return found;
}

export function buildById(state: GameState, id: BuildId): BuildState {
  const found = state.builds.find((build) => build.id === id);
  if (!found) throw new Error(`Unknown Build: ${id}`);
  return found;
}

/** Amounts are sparse — an absent Commodity means none of it. */
export function amountOf(amounts: CommodityAmounts, id: CommodityId): number {
  return amounts[id] ?? 0;
}

export function addAmount(amounts: CommodityAmounts, id: CommodityId, delta: number): void {
  amounts[id] = amountOf(amounts, id) + delta;
}

/** Builds occupying a System's Slots. One Slot holds one Build, permanently — including while it is under construction. */
export function buildsIn(state: GameState, systemId: SystemId): BuildState[] {
  return state.builds.filter((build) => build.systemId === systemId);
}

export function freeSlots(state: GameState, systemId: SystemId): number {
  return systemById(state, systemId).buildSlots - buildsIn(state, systemId).length;
}

export function isComplete(build: BuildState): boolean {
  return build.completedAtTick !== null;
}

/**
 * A deep copy, so callers can explore a possible future (the Forecast) without
 * disturbing the present. The state is plain data by construction, which is what
 * makes this safe.
 */
export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}
