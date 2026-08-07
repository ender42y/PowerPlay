import type { SourcingTier } from '@powerplay/engine';

/** Shown wherever a reading has no value, rather than leaving a cell blank. */
const NONE = '—';

const TIER_NAMES: Record<SourcingTier, string> = {
  local: 'Local Stock',
  network: 'Network Supply',
  market: 'Open Market',
};

/** The Sourcing Cascade tiers by their names in the vocabulary, never their keys. */
export function tierName(tier: SourcingTier | null): string {
  return tier === null ? NONE : TIER_NAMES[tier];
}

/**
 * Ticks as elapsed time. One tick is one minute (ADR-0005), and a completion
 * time is sub-tick precise, so this floors rather than rounds — a Build that
 * finishes at 47.3 finished in the 47th minute.
 */
export function formatDuration(ticks: number | null): string {
  if (ticks === null) return NONE;

  const total = Math.floor(ticks);
  if (total < 60) return `${total}m`;

  const minutes = total % 60;
  const hours = Math.floor(total / 60);
  if (hours < 24) return `${hours}h ${pad(minutes)}m`;

  return `${Math.floor(hours / 24)}d ${pad(hours % 24)}h`;
}

export function formatCredits(credits: number): string {
  return `${Math.round(credits).toLocaleString('en-US')} Cr`;
}

/** Units of a Commodity. Production rates are fractional; Manifests are not. */
export function formatUnits(units: number): string {
  return units.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}
