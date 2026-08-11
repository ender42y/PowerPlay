import { TestBed } from '@angular/core/testing';
import { createLog, HOME, NEAR, PHASE_0_RULESET, replay, resume } from '@powerplay/engine';
import type { ActionLog } from '@powerplay/engine';
import { InMemorySaveStorage } from '../storage/in-memory-save-storage';
import { SAVE_STORAGE } from '../storage/save-storage';
import { SAVE_KEY, SAVE_SCHEMA_VERSION } from '../storage/save-service';
import { CLOCK, ManualClock } from './clock';
import { GameStore } from './game-store';
import { Session } from './session';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The opening reading, so a test's timestamps look like wall-clock time. */
const EPOCH = 1_770_000_000_000;

describe('Session', () => {
  let session: Session;
  let store: GameStore;
  let storage: InMemorySaveStorage;
  let clock: ManualClock;

  /**
   * Build a Session over the current storage and clock. Called again inside a
   * test, it stands in for closing the tab and opening it later: a brand new
   * injector, and nothing carried across but the save itself.
   */
  function launch(): { session: Session; store: GameStore } {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: SAVE_STORAGE, useValue: storage },
        { provide: CLOCK, useValue: clock },
      ],
    });
    return { session: TestBed.inject(Session), store: TestBed.inject(GameStore) };
  }

  beforeEach(() => {
    storage = new InMemorySaveStorage();
    clock = new ManualClock(EPOCH);
    ({ session, store } = launch());
  });

  /** What is actually on disk, as the next launch would find it. */
  async function savedLog(): Promise<ActionLog> {
    const raw = await storage.read(SAVE_KEY);
    if (raw === null) throw new Error('Nothing has been saved.');
    return (JSON.parse(raw) as { log: ActionLog }).log;
  }

  describe('opening', () => {
    it('starts a new game when there is no save', async () => {
      await session.open();

      expect(session.status()).toBe('ready');
      expect(store.tick()).toBe(0);
      expect(store.credits()).toBe(5_000);
    });

    // ADR-0001 and ADR-0006 both call this out as unrecoverable if skipped: a
    // log with no Resume cannot tell a server how the absences were spread.
    it('logs a Resume as the very first entry, so the clock has a start', async () => {
      await session.open();

      expect(session.log().entries).toEqual([resume(EPOCH)]);
      expect(session.log().rulesetVersion).toBe(PHASE_0_RULESET.version);
    });

    it('writes the save immediately, so a game that is never played still exists', async () => {
      await session.open();

      expect((await savedLog()).entries).toEqual([resume(EPOCH)]);
    });

    it('logs a further Resume on every return', async () => {
      await session.open();

      clock.advanceBy(3 * HOUR);
      const next = launch();
      await next.session.open();

      expect(next.session.log().entries).toEqual([resume(EPOCH), resume(EPOCH + 3 * HOUR)]);
    });
  });

  describe('coming back', () => {
    it('accrues the time spent away', async () => {
      await session.open();
      clock.advanceBy(2 * HOUR);

      const next = launch();
      await next.session.open();

      expect(next.store.tick()).toBe(120);
    });

    it('reports the homecoming, so an absence is disclosed rather than silent', async () => {
      await session.open();
      clock.advanceBy(6 * HOUR);

      const next = launch();
      await next.session.open();

      const homecoming = next.session.homecoming();
      expect(homecoming?.awayMs).toBe(6 * HOUR);
      expect(homecoming?.accruedMs).toBe(6 * HOUR);
      expect(homecoming?.wasClamped).toBe(false);
      expect(homecoming?.creditsGained).toBeGreaterThan(0);
    });

    it('discloses the clamp when the absence outran it (ADR-0006)', async () => {
      await session.open();
      clock.advanceBy(180 * DAY);

      const next = launch();
      await next.session.open();

      const homecoming = next.session.homecoming();
      expect(homecoming?.awayMs).toBe(180 * DAY);
      expect(homecoming?.accruedMs).toBe(PHASE_0_RULESET.offlineClampMs);
      expect(homecoming?.wasClamped).toBe(true);
    });

    it('has no homecoming to report on a first run — there is no absence yet', async () => {
      await session.open();

      expect(session.homecoming()).toBeNull();
    });

    it('announces nothing for a reload moments later, but still logs the Resume', async () => {
      await session.open();
      clock.advanceBy(2 * HOUR);
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      const next = launch();
      await next.session.open();

      // Nothing can have happened in under a tick, so there is no homecoming —
      // but the session cadence is the measurement Phase 0b is here to take,
      // and that has to survive in the log regardless.
      expect(next.session.homecoming()).toBeNull();
      expect(next.session.log().entries.filter((entry) => entry.type === 'resume').length).toBe(2);
    });

    it('carries Builds commissioned in an earlier session across the reload', async () => {
      await session.open();
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      clock.advanceBy(2 * HOUR);
      const next = launch();
      await next.session.open();

      expect(next.store.builds().length).toBe(1);
      expect(next.store.completedBuilds().length).toBe(1);
    });
  });

  describe('real elapsed time', () => {
    it('advances the world to the clock', async () => {
      await session.open();

      clock.advanceBy(30 * MINUTE);
      session.advanceToNow();

      expect(store.tick()).toBe(30);
    });

    it('carries a part-minute rather than rounding it away', async () => {
      await session.open();

      clock.advanceBy(90_000);
      session.advanceToNow();
      expect(store.tick()).toBe(1);

      clock.advanceBy(30_000);
      session.advanceToNow();
      expect(store.tick()).toBe(2);
    });

    it('does nothing when no time has passed', async () => {
      await session.open();
      const before = store.state();

      session.advanceToNow();

      expect(store.state()).toBe(before);
    });

    it('never runs the world backwards if the device clock jumps back', async () => {
      await session.open();
      clock.advanceBy(HOUR);
      session.advanceToNow();

      clock.set(EPOCH);
      session.advanceToNow();

      expect(store.tick()).toBe(60);
    });
  });

  describe('commissioning', () => {
    it('records an accepted commission in the log', async () => {
      await session.open();
      clock.advanceBy(10 * MINUTE);

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect(session.log().entries).toEqual([
        resume(EPOCH),
        { type: 'commissionBuild', at: EPOCH + 10 * MINUTE, systemId: HOME, typeId: 'relay-post' },
      ]);
    });

    it('saves the log as soon as a Build is commissioned', async () => {
      await session.open();

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect((await savedLog()).entries.length).toBe(2);
    });

    // Vela Minor produces Alloys but no Metals, which the Foundry requires.
    it('does not log a commission the rules refused', async () => {
      await session.open();

      await session.commission({ systemId: NEAR, typeId: 'alloy-foundry' });

      expect(session.log().entries).toEqual([resume(EPOCH)]);
      expect(store.lastError()).toContain('metals');
    });

    it('brings the world up to the clock before committing', async () => {
      await session.open();
      clock.advanceBy(45 * MINUTE);

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      // The Manifest is fixed at commission, so committing against a world left
      // behind at the last advance would fix it against Stock that has moved.
      expect(store.builds()[0].commissionedAtTick).toBe(45);
    });
  });

  /**
   * The invariant the save format rests on. Game state is a pure function of
   * `(seed, log)` (ADR-0001), so anything the log cannot reproduce is progress
   * the next launch silently loses.
   */
  describe('the log reproduces the world', () => {
    it('replays to the live state after a commission', async () => {
      await session.open();
      clock.advanceBy(20 * MINUTE);
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect(replay(session.log(), PHASE_0_RULESET)).toEqual(store.state());
    });

    it('replays to the live state after several sessions and Builds', async () => {
      await session.open();
      clock.advanceBy(90 * MINUTE);
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      clock.advanceBy(3 * DAY);
      const second = launch();
      await second.session.open();
      clock.advanceBy(30 * MINUTE);
      await second.session.commission({ systemId: HOME, typeId: 'alloy-foundry' });

      expect(replay(second.session.log(), PHASE_0_RULESET)).toEqual(second.store.state());
    });

    it('reloads into exactly the world the last session ended on', async () => {
      await session.open();
      clock.advanceBy(2 * HOUR);
      await session.commission({ systemId: HOME, typeId: 'relay-post' });
      const ended = store.state();

      const next = launch();
      await next.session.open();

      // Everything the Architect can see carries across untouched. The one
      // legitimate difference is the new Resume the relaunch just recorded.
      expect(next.store.tick()).toBe(ended.tick);
      expect(next.store.credits()).toBe(ended.credits);
      expect(next.store.builds()).toEqual(ended.builds);
      expect(next.store.systems()).toEqual(ended.systems);
    });
  });

  describe('a save that cannot be read', () => {
    beforeEach(async () => {
      await storage.write(SAVE_KEY, 'this is not a save');
      ({ session, store } = launch());
    });

    it('refuses rather than starting over on top of it', async () => {
      await session.open();

      expect(session.status()).toBe('refused');
      expect(session.problem()).toContain('could not be read');
    });

    it('leaves the unreadable save untouched, so it can still be exported', async () => {
      await session.open();

      expect(await storage.read(SAVE_KEY)).toBe('this is not a save');
    });

    it('starts a new game only when asked to, discarding the refused save', async () => {
      await session.open();

      await session.startOver();

      expect(session.status()).toBe('ready');
      expect(session.log().entries).toEqual([resume(EPOCH)]);
      expect((await savedLog()).entries).toEqual([resume(EPOCH)]);
    });
  });

  describe('a save from another ruleset', () => {
    beforeEach(async () => {
      const foreign = createLog(1, 'some-other-ruleset', [resume(EPOCH - DAY)]);
      await storage.write(
        SAVE_KEY,
        JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION, savedAt: EPOCH - DAY, log: foreign }),
      );
      ({ session, store } = launch());
    });

    // ADR-0003: refusing is the right failure while there is one ruleset and no
    // checkpoint to migrate across. It must read as a version problem, though.
    it('refuses it and says which ruleset it came from', async () => {
      await session.open();

      expect(session.status()).toBe('refused');
      expect(session.problem()).toContain('some-other-ruleset');
    });
  });

  describe('when the save cannot be written', () => {
    it('says so rather than reporting a save that did not happen', async () => {
      await session.open();
      storage.failNextWrite('The quota is exhausted');

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect(session.saveProblem()).toContain('quota');
    });

    it('keeps the Build that was commissioned — the world is not rolled back', async () => {
      await session.open();
      storage.failNextWrite('The quota is exhausted');

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect(store.builds().length).toBe(1);
    });

    it('clears the warning once a later save succeeds', async () => {
      await session.open();
      storage.failNextWrite('The quota is exhausted');
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      expect(session.saveProblem()).toBeNull();
    });
  });

  describe('exporting', () => {
    it('hands back the save as text, so a friend can send theirs back', async () => {
      await session.open();
      await session.commission({ systemId: HOME, typeId: 'relay-post' });

      const exported = JSON.parse(session.exportSave()) as {
        schemaVersion: number;
        log: ActionLog;
      };

      expect(exported.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(exported.log.entries.length).toBe(2);
      expect(exported.log.rulesetVersion).toBe(PHASE_0_RULESET.version);
    });

    it('exports a refused save verbatim — that is the one worth rescuing', async () => {
      await storage.write(SAVE_KEY, 'this is not a save');
      ({ session } = launch());
      await session.open();

      expect(session.exportSave()).toBe('this is not a save');
    });
  });
});
