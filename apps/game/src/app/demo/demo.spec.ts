import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PHASE_0_RULESET } from '@powerplay/engine';
import { InMemorySaveStorage } from '../storage/in-memory-save-storage';
import { SAVE_KEY } from '../storage/save-service';
import { SAVE_STORAGE } from '../storage/save-storage';
import { CLOCK, ManualClock } from '../state/clock';
import { GameStore } from '../state/game-store';
import { Session } from '../state/session';
import { Demo } from './demo';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const EPOCH = 1_770_000_000_000;

describe('Demo', () => {
  let fixture: ComponentFixture<Demo>;
  let store: GameStore;
  let session: Session;
  let storage: InMemorySaveStorage;
  let clock: ManualClock;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return host().textContent ?? '';
  }

  /**
   * Let every pending promise settle.
   *
   * The app is zoneless, so reading the save is not a task Angular tracks and
   * `whenStable` returns before it has finished. A macrotask turn drains the
   * microtask queue behind it.
   */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  /** Render the Demo and let its opening read of the save settle. */
  async function open(): Promise<void> {
    fixture = TestBed.createComponent(Demo);
    store = TestBed.inject(GameStore);
    session = TestBed.inject(Session);
    fixture.detectChanges();
    await settle();
  }

  function buttonLabelled(label: string): HTMLButtonElement {
    const button = [...host().querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (!button) throw new Error(`No button labelled "${label}"`);
    return button;
  }

  async function click(label: string): Promise<void> {
    buttonLabelled(label).click();
    await settle();
  }

  /** Let real time pass, the only way the Demo's world ever moves. */
  function waitFor(ms: number): void {
    clock.advanceBy(ms);
    session.advanceToNow();
    fixture.detectChanges();
  }

  function choose(index: number, value: string): void {
    const select = host().querySelectorAll('select')[index];
    if (!select) throw new Error(`No select at index ${index}`);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    storage = new InMemorySaveStorage();
    clock = new ManualClock(EPOCH);
    TestBed.configureTestingModule({
      providers: [
        { provide: SAVE_STORAGE, useValue: storage },
        { provide: CLOCK, useValue: clock },
      ],
    });
  });

  it('opens a new Network and starts the clock', async () => {
    await open();

    expect(text()).toContain('PowerPlay');
    expect(text()).toContain('Kestrel');
    expect(text()).toContain('Vela Minor');
    expect(text()).toContain('Tamber');
    expect(store.tick()).toBe(0);
  });

  /**
   * The Demo answers a question that iterates in weeks and is destroyed by
   * iteration (ROADMAP). A warp control here would let a friend skip the wait,
   * which is the only thing being measured.
   */
  it('offers no way to skip time', async () => {
    await open();

    expect(text()).not.toContain('Warp');
    expect(text()).not.toContain('Reset fixture');
    for (const label of ['+1h', '+1d', '+14d']) {
      expect([...host().querySelectorAll('button')].map((b) => b.textContent?.trim())).not.toContain(
        label,
      );
    }
  });

  it('shows a Forecast before anything is committed', async () => {
    await open();

    expect(host().querySelector('app-forecast-view')).toBeTruthy();
    expect(text()).toContain('before committing');
    expect(store.builds().length).toBe(0);
  });

  it('commissions a Build and lists it under construction', async () => {
    await open();

    await click('Commission');

    expect(store.builds().length).toBe(1);
    expect(text()).toContain('Under construction');
  });

  it('records the commission in the save, not just on screen', async () => {
    await open();
    await click('Commission');

    const raw = await storage.read(SAVE_KEY);
    expect(raw).toContain('commissionBuild');
  });

  it('completes a Build once real time has passed', async () => {
    await open();
    await click('Commission');

    // The Relay Post is 50 Metals at 10/tick against Kestrel's own Stock.
    waitFor(HOUR);

    expect(store.completedBuilds().length).toBe(1);
    expect(text()).toContain('Completed');
  });

  it('explains a Build the rules refuse, and will not commit it', async () => {
    await open();

    // Vela Minor makes no Metals, which the Alloy Foundry requires.
    choose(0, 'vela-minor');
    choose(1, 'alloy-foundry');

    expect(host().querySelector('.problem')?.textContent).toContain('does not produce');
    expect(buttonLabelled('Commission').disabled).toBe(true);
  });

  describe('coming back', () => {
    /** Play a little, close the tab, and open it again later. */
    async function returnAfter(away: number): Promise<void> {
      await open();
      clock.advanceBy(away);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: SAVE_STORAGE, useValue: storage },
          { provide: CLOCK, useValue: clock },
        ],
      });
      await open();
    }

    it('leads with what happened while the Architect was away', async () => {
      await returnAfter(6 * HOUR);

      expect(text()).toContain('While you were away');
      expect(text()).toContain('Away 6h');
      expect(text()).toContain('banked from Overflow');
    });

    it('discloses the two-week clamp rather than clipping silently (ADR-0006)', async () => {
      await returnAfter(180 * DAY);

      expect(text()).toContain('Progress accrued for');
      expect(text()).toContain('offline window is two weeks');
    });

    it('says nothing about an absence on a first run', async () => {
      await open();

      expect(text()).not.toContain('While you were away');
    });
  });

  describe('a save this build cannot read', () => {
    beforeEach(async () => {
      await storage.write(SAVE_KEY, 'this is not a save');
    });

    it('refuses it and offers the export before anything else', async () => {
      await open();

      expect(text()).toContain('This save cannot be opened');
      expect(buttonLabelled('Export the save')).toBeTruthy();
    });

    it('does not start a new game over the top of it', async () => {
      await open();

      expect(await storage.read(SAVE_KEY)).toBe('this is not a save');
      expect(text()).not.toContain('Commission a Build');
    });

    it('starts a new game when the Architect chooses to discard it', async () => {
      await open();

      await click('Discard it and start a new game');

      expect(text()).toContain('Commission a Build');
      expect(session.log().rulesetVersion).toBe(PHASE_0_RULESET.version);
    });
  });

  it('warns when the save is not reaching storage, rather than pretending', async () => {
    await open();
    storage.failNextWrite('The quota is exhausted');

    await click('Commission');

    expect(text()).toContain('not being saved');
    expect(text()).toContain('quota');
  });

  it('offers the save as an export, which is the whole measurement', async () => {
    await open();

    expect(buttonLabelled('Export save')).toBeTruthy();
    expect(text()).toContain('no tracking here');
  });
});
