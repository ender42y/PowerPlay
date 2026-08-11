import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { bestCaseTicks, freeSlots, PHASE_0_RULESET } from '@powerplay/engine';
import type { BuildState, SystemState } from '@powerplay/engine';
import { ForecastView } from '../forecast/forecast-view';
import { formatCredits, formatDuration, formatUnits, tierName } from '../format';
import { GameStore } from '../state/game-store';
import { Session } from '../state/session';

/**
 * How often the world is brought up to the clock.
 *
 * Not a simulation rate — a tick is a minute (ADR-0005) and `advanceBy` runs
 * however many whole ticks have accrued, so this only decides how promptly the
 * screen notices. A second is frequent enough that a Build completing looks
 * live, and cheap enough that it costs nothing between ticks.
 */
const REFRESH_MS = 1_000;

/** How far ahead a Forecast looks, in ticks. Kept short so the panel stays responsive. */
const HORIZON_TICKS = 4_320;

interface StockRow {
  readonly name: string;
  readonly stock: string;
  readonly cap: string;
  readonly percent: number;
  readonly atCap: boolean;
  readonly production: string;
}

/**
 * The Demo — the whole game, as a friend sees it.
 *
 * Phase 0b asks one question: **does the wait make you want to come back?** So
 * this screen runs on real wall-clock time only. There is no time-warp here and
 * there must never be one: the Bench answers a question that iterates in
 * minutes, and this one answers a question that iterates in weeks and is
 * destroyed by iteration (ROADMAP).
 *
 * Everything that changes the world goes through `Session`, never `GameStore`
 * directly, because in the Demo a change that misses the action log is progress
 * the next launch loses (ADR-0001).
 */
@Component({
  selector: 'app-demo',
  imports: [ForecastView],
  templateUrl: './demo.html',
  styleUrl: './demo.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Demo {
  protected readonly session = inject(Session);
  protected readonly store = inject(GameStore);

  private readonly ruleset = PHASE_0_RULESET;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly selectedSystemId = signal<string>('');
  protected readonly selectedTypeId = signal<string>(this.ruleset.buildTypes[0]?.id ?? '');

  protected readonly buildTypes = this.ruleset.buildTypes;

  protected readonly elapsed = computed(() => formatDuration(this.store.tick()));
  protected readonly credits = computed(() => formatCredits(this.store.credits()));

  /** The absence just ended, phrased for a person rather than a log reader. */
  protected readonly homecoming = computed(() => {
    const summary = this.session.homecoming();
    if (!summary) return null;

    return {
      away: formatDuration(summary.awayMs / this.ruleset.tickMs),
      accrued: formatDuration(summary.accruedMs / this.ruleset.tickMs),
      wasClamped: summary.wasClamped,
      credits: formatCredits(summary.creditsGained),
      completed: summary.buildsCompleted.length,
    };
  });

  protected readonly systemRows = computed(() =>
    this.store.systems().map((system) => ({
      system,
      free: freeSlots(this.store.state(), system.id),
      used: this.store.buildsIn(system.id).length,
      stock: this.stockRowsFor(system),
    })),
  );

  /** Best case for the selected type — a floor, never a promise (ADR-0004). */
  protected readonly bestCase = computed(() => {
    const type = this.buildTypes.find((entry) => entry.id === this.selectedTypeId());
    return type ? formatDuration(bestCaseTicks(type)) : '—';
  });

  /** The reading the Architect gets *before* committing. */
  protected readonly preview = computed(() =>
    this.store.previewCommission(
      { systemId: this.selectedSystemId(), typeId: this.selectedTypeId() },
      { horizonTicks: HORIZON_TICKS },
    ),
  );

  protected readonly hasFreeSlot = computed(
    () => freeSlots(this.store.state(), this.selectedSystemId()) > 0,
  );

  protected readonly problem = computed(() => {
    if (!this.hasFreeSlot()) return 'No free Build Slot in this System.';
    return this.preview().problem;
  });

  protected readonly canCommission = computed(() => this.problem() === null);

  protected readonly previewHeading = computed(() => {
    const type = this.buildTypes.find((entry) => entry.id === this.selectedTypeId());
    const system = this.store.systems().find((entry) => entry.id === this.selectedSystemId());
    return `${type?.name ?? 'Build'} at ${system?.name ?? 'System'} — before committing`;
  });

  protected readonly inFlight = computed(() =>
    this.store.activeBuilds().map((build) => ({
      build,
      heading: `${this.typeName(build.typeId)} at ${this.systemName(build.systemId)}`,
      progress: this.progressOf(build),
      tier: tierName(build.deepestTierLastTick),
      tierKey: build.deepestTierLastTick ?? 'none',
      forecast: this.store.forecastFor(build.id, { horizonTicks: HORIZON_TICKS }).forecast,
    })),
  );

  protected readonly completed = computed(() =>
    this.store.completedBuilds().map((build) => ({
      heading: `${this.typeName(build.typeId)} at ${this.systemName(build.systemId)}`,
      took: formatDuration((build.completedAtTick ?? 0) - build.commissionedAtTick),
      spent: formatCredits(build.creditsSpent),
    })),
  );

  constructor() {
    void this.session.open().then(() => this.selectFirstSystem());

    // Only in a real browser: the Demo's whole premise is elapsed wall-clock
    // time, and a timer in a test would race the ManualClock the tests use to
    // drive it.
    afterNextRender(() => {
      const timer = setInterval(() => this.session.advanceToNow(), REFRESH_MS);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    });
  }

  protected commission(): void {
    void this.session.commission({
      systemId: this.selectedSystemId(),
      typeId: this.selectedTypeId(),
    });
  }

  protected startOver(): void {
    void this.session.startOver().then(() => this.selectFirstSystem());
  }

  /**
   * Hand the save to the Architect as a file.
   *
   * ROADMAP: an export button is enough for friends, and their logs carry their
   * resume timestamps — which is the whole measurement Phase 0b takes, with no
   * analytics and no server.
   */
  protected exportSave(): void {
    const blob = new Blob([this.session.exportSave()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = this.session.exportFilename();
    link.click();
    URL.revokeObjectURL(url);
  }

  protected onSystem(value: string): void {
    this.selectedSystemId.set(value);
  }

  protected onType(value: string): void {
    this.selectedTypeId.set(value);
  }

  private selectFirstSystem(): void {
    if (this.selectedSystemId() === '') {
      this.selectedSystemId.set(this.store.systems()[0]?.id ?? '');
    }
  }

  private stockRowsFor(system: SystemState): StockRow[] {
    return this.ruleset.commodities.map((entry) => {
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
    return this.buildTypes.find((entry) => entry.id === typeId)?.name ?? typeId;
  }

  private systemName(systemId: string): string {
    return this.store.systems().find((entry) => entry.id === systemId)?.name ?? systemId;
  }
}
