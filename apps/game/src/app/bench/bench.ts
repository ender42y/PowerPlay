import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bestCaseTicks, freeSlots } from '@powerplay/engine';
import type { BuildState, SystemState } from '@powerplay/engine';
import { formatCredits, formatDuration, formatUnits, tierName } from '../format';
import { GameStore } from '../state/game-store';
import { ForecastView } from '../forecast/forecast-view';

/** Time-warp steps, in ticks. One tick is one minute (ADR-0005). */
const WARP_STEPS = [
  { label: '1m', ticks: 1 },
  { label: '10m', ticks: 10 },
  { label: '1h', ticks: 60 },
  { label: '8h', ticks: 480 },
  { label: '1d', ticks: 1_440 },
  { label: '3d', ticks: 4_320 },
  { label: '14d', ticks: 20_160 },
] as const;

/**
 * How far ahead a Forecast looks. Shorter horizons keep the panel responsive —
 * a Manifest that never fills otherwise re-runs the full two weeks of ticks on
 * every recompute.
 */
const HORIZONS = [
  { label: '1 day', ticks: 1_440 },
  { label: '3 days', ticks: 4_320 },
  { label: '14 days', ticks: 20_160 },
] as const;

interface StockRow {
  readonly name: string;
  readonly stock: string;
  readonly cap: string;
  readonly percent: number;
  readonly atCap: boolean;
  readonly production: string;
}

/**
 * The Bench — a dev-only panel for driving the Phase 0 fixture by hand.
 *
 * Ugly on purpose (ROADMAP). Its job is to answer one question: **is the
 * Forecast satisfying to read?** Everything here exists to put a Forecast in
 * front of a human under conditions they control — commission against a chosen
 * System, warp time forward, and watch the reading move.
 */
@Component({
  selector: 'app-bench',
  imports: [ForecastView],
  templateUrl: './bench.html',
  styleUrl: './bench.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Bench {
  protected readonly store = inject(GameStore);

  protected readonly warpSteps = WARP_STEPS;
  protected readonly horizons = HORIZONS;

  protected readonly warpIndex = signal(2);
  protected readonly horizonIndex = signal(1);
  protected readonly selectedSystemId = signal<string>(this.store.systems()[0]?.id ?? '');
  protected readonly selectedTypeId = signal<string>(this.store.ruleset.buildTypes[0]?.id ?? '');
  protected readonly showRawState = signal(false);

  protected readonly buildTypes = this.store.ruleset.buildTypes;

  protected readonly warpStep = computed(() => WARP_STEPS[this.warpIndex()] ?? WARP_STEPS[0]);
  protected readonly horizonTicks = computed(
    () => (HORIZONS[this.horizonIndex()] ?? HORIZONS[1]).ticks,
  );

  protected readonly elapsed = computed(() => formatDuration(this.store.tick()));
  protected readonly credits = computed(() => formatCredits(this.store.credits()));

  /** Best case for the selected type — a floor, never a promise (ADR-0004). */
  protected readonly bestCase = computed(() => {
    const type = this.store.ruleset.buildTypes.find((entry) => entry.id === this.selectedTypeId());
    return type ? formatDuration(bestCaseTicks(type)) : '—';
  });

  /** The reading the Architect gets *before* committing. */
  protected readonly preview = computed(() =>
    this.store.previewCommission(
      { systemId: this.selectedSystemId(), typeId: this.selectedTypeId() },
      { horizonTicks: this.horizonTicks() },
    ),
  );

  protected readonly hasFreeSlot = computed(
    () => freeSlots(this.store.state(), this.selectedSystemId()) > 0,
  );

  /**
   * Why this Build cannot go here, if it cannot. A Slot check alone is not
   * enough — the Orbital Yard needs a System already producing Common Alloys,
   * which nothing in the fixture does until a Foundry completes.
   */
  protected readonly problem = computed(() => {
    if (!this.hasFreeSlot()) return 'No free Build Slot in this System.';
    return this.preview().problem;
  });

  protected readonly canCommission = computed(() => this.problem() === null);

  protected readonly previewHeading = computed(() => {
    const type = this.store.ruleset.buildTypes.find((entry) => entry.id === this.selectedTypeId());
    const system = this.store.systems().find((entry) => entry.id === this.selectedSystemId());
    return `${type?.name ?? 'Build'} at ${system?.name ?? 'System'} — before committing`;
  });

  /** Live Forecasts for everything still under construction. */
  protected readonly inFlight = computed(() =>
    this.store.activeBuilds().map((build) => ({
      build,
      heading: `${this.typeName(build.typeId)} at ${this.systemName(build.systemId)}`,
      progress: this.progressOf(build),
      forecast: this.store.forecastFor(build.id, { horizonTicks: this.horizonTicks() }).forecast,
    })),
  );

  protected readonly completed = computed(() =>
    this.store.completedBuilds().map((build) => ({
      heading: `${this.typeName(build.typeId)} at ${this.systemName(build.systemId)}`,
      took: formatDuration((build.completedAtTick ?? 0) - build.commissionedAtTick),
      spent: formatCredits(build.creditsSpent),
    })),
  );

  protected readonly systemRows = computed(() =>
    this.store.systems().map((system) => ({
      system,
      free: freeSlots(this.store.state(), system.id),
      used: this.store.buildsIn(system.id).length,
      stock: this.stockRowsFor(system),
    })),
  );

  protected readonly rawState = computed(() => JSON.stringify(this.store.state(), null, 2));

  protected commission(): void {
    this.store.commission({
      systemId: this.selectedSystemId(),
      typeId: this.selectedTypeId(),
    });
  }

  protected warp(): void {
    this.store.advanceTicks(this.warpStep().ticks);
  }

  protected warpBy(ticks: number): void {
    this.store.advanceTicks(ticks);
  }

  protected reset(): void {
    this.store.loadFixture();
  }

  protected onWarpIndex(value: string): void {
    this.warpIndex.set(Number(value));
  }

  protected onHorizonIndex(value: string): void {
    this.horizonIndex.set(Number(value));
  }

  protected tierOf(build: BuildState): string {
    return tierName(build.deepestTierLastTick);
  }

  protected tierKeyOf(build: BuildState): string {
    return build.deepestTierLastTick ?? 'none';
  }

  private stockRowsFor(system: SystemState): StockRow[] {
    return this.store.ruleset.commodities.map((entry) => {
      const held = system.stock[entry.id] ?? 0;
      return {
        name: entry.name,
        stock: formatUnits(held),
        cap: formatUnits(entry.stockCap),
        percent: Math.min(100, (held / entry.stockCap) * 100),
        atCap: held >= entry.stockCap,
        production: formatUnits(system.production[entry.id] ?? 0),
      };
    });
  }

  /** Manifest units delivered so far, as a percentage of the whole. */
  private progressOf(build: BuildState): number {
    let required = 0;
    let delivered = 0;
    for (const [commodityId, amount] of Object.entries(build.manifest)) {
      required += amount ?? 0;
      delivered += build.delivered[commodityId] ?? 0;
    }
    return required > 0 ? Math.min(100, (delivered / required) * 100) : 0;
  }

  private typeName(typeId: string): string {
    return this.store.ruleset.buildTypes.find((entry) => entry.id === typeId)?.name ?? typeId;
  }

  private systemName(systemId: string): string {
    return this.store.systems().find((entry) => entry.id === systemId)?.name ?? systemId;
  }
}
