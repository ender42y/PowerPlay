import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { commodity, SOURCING_TIERS } from '@powerplay/engine';
import type { Forecast, SourcingTier } from '@powerplay/engine';
import { formatCredits, formatDuration, formatUnits, tierName } from '../format';
import { GameStore } from '../state/game-store';

interface TierShare {
  readonly tier: SourcingTier;
  readonly label: string;
  readonly units: number;
  readonly unitsText: string;
  readonly percent: number;
}

interface ForecastRow {
  readonly name: string;
  readonly required: string;
  readonly sourced: string;
  /** Units the horizon ran out before supplying — a Manifest this Forecast cannot finish. */
  readonly shortfall: number;
  readonly shortfallText: string;
  readonly credits: string;
  readonly shares: readonly TierShare[];
}

/**
 * A Forecast, rendered.
 *
 * The tier split is drawn as a proportional bar rather than left as columns of
 * figures: the question Phase 0a exists to answer is whether overcommitment is
 * legible *at the moment it happens*, and a row that has gone mostly to the Open
 * Market should be readable without arithmetic.
 */
@Component({
  selector: 'app-forecast-view',
  templateUrl: './forecast-view.html',
  styleUrl: './forecast-view.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastView {
  private readonly store = inject(GameStore);

  readonly forecast = input<Forecast | null>(null);
  /** Shown above the reading, e.g. the Build type being previewed. */
  readonly heading = input<string>('Forecast');

  readonly rows = computed<ForecastRow[]>(() => {
    const forecast = this.forecast();
    if (!forecast) return [];

    return Object.values(forecast.lines)
      .filter((line) => line !== undefined)
      .map((line) => {
        const sourced = SOURCING_TIERS.reduce((sum, tier) => sum + line.fromTier[tier], 0);
        const shortfall = Math.max(0, line.required - sourced);

        return {
          name: commodity(this.store.ruleset, line.commodityId).name,
          required: formatUnits(line.required),
          sourced: formatUnits(sourced),
          shortfall,
          shortfallText: formatUnits(shortfall),
          credits: formatCredits(line.credits),
          shares: SOURCING_TIERS.map((tier) => ({
            tier,
            label: tierName(tier),
            units: line.fromTier[tier],
            unitsText: formatUnits(line.fromTier[tier]),
            percent: sourced > 0 ? (line.fromTier[tier] / sourced) * 100 : 0,
          })),
        };
      });
  });

  readonly completesIn = computed(() => formatDuration(this.forecast()?.ticksToComplete ?? null));
  readonly deepestTier = computed(() => tierName(this.forecast()?.deepestTier ?? null));
  readonly totalCredits = computed(() => formatCredits(this.forecast()?.credits ?? 0));
  readonly tierChanges = computed(() => this.forecast()?.tierChanges ?? 0);

  /** True when the Manifest does not fill inside the horizon — not a slow Build, an unsupplied one. */
  readonly unfinished = computed(() => {
    const forecast = this.forecast();
    return forecast !== null && forecast.ticksToComplete === null;
  });

  readonly horizon = computed(() => formatDuration(this.forecast()?.horizonTicks ?? null));
}
