import { TestBed } from '@angular/core/testing';
import { append, commission, createLog, HOME, PHASE_0_RULESET, resume } from '@powerplay/engine';
import type { ActionLog } from '@powerplay/engine';
import { InMemorySaveStorage } from './in-memory-save-storage';
import { SAVE_KEY, SAVE_SCHEMA_VERSION, SaveService } from './save-service';
import { SAVE_STORAGE } from './save-storage';

const MINUTE = 60_000;

/** A short played session: start the clock, then commission a Relay Post an hour in. */
function playedLog(): ActionLog {
  const opened = createLog(1, PHASE_0_RULESET.version, [resume(0)]);
  return append(opened, commission(60 * MINUTE, HOME, 'relay-post'));
}

describe('SaveService', () => {
  let storage: InMemorySaveStorage;
  let service: SaveService;

  beforeEach(() => {
    storage = new InMemorySaveStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: SAVE_STORAGE, useValue: storage }],
    });
    service = TestBed.inject(SaveService);
  });

  it('reports no save before anything is written', async () => {
    await expect(service.load()).resolves.toEqual({ status: 'empty' });
  });

  it('round-trips a log and re-derives the world from it', async () => {
    const log = playedLog();
    await service.save(log);

    const outcome = await service.load();

    expect(outcome.status).toBe('loaded');
    if (outcome.status !== 'loaded') return;
    expect(outcome.log).toEqual(log);
    // Replayed, not snapshotted: the state is a pure function of the log.
    expect(outcome.state.builds.length).toBe(1);
    expect(outcome.state.tick).toBe(60);
  });

  it('writes an envelope carrying the schema and ruleset versions', async () => {
    await service.save(playedLog());
    const raw = JSON.parse((await storage.read(SAVE_KEY)) ?? '{}');

    expect(raw.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(raw.log.rulesetVersion).toBe(PHASE_0_RULESET.version);
    expect(typeof raw.savedAt).toBe('number');
  });

  it('refuses a save written under a different ruleset, rather than replaying it wrongly', async () => {
    const foreign = createLog(1, 'phase0-99', [resume(0)]);
    await service.save(foreign);

    const outcome = await service.load();

    expect(outcome.status).toBe('refused');
    if (outcome.status !== 'refused') return;
    expect(outcome.reason).toContain('phase0-99');
  });

  it('refuses a save from a future schema rather than guessing at its shape', async () => {
    await storage.write(
      SAVE_KEY,
      JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION + 1, savedAt: 0, log: playedLog() }),
    );

    const outcome = await service.load();

    expect(outcome.status).toBe('refused');
    if (outcome.status !== 'refused') return;
    expect(outcome.reason).toContain('newer version');
  });

  it('refuses unreadable content instead of throwing', async () => {
    await storage.write(SAVE_KEY, 'not json {{{');
    await expect(service.load()).resolves.toMatchObject({ status: 'refused' });
  });

  it('refuses an envelope missing its log instead of throwing', async () => {
    await storage.write(SAVE_KEY, JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION }));
    await expect(service.load()).resolves.toMatchObject({ status: 'refused' });
  });

  it('refuses a log the engine rejects, reporting why', async () => {
    // A log must begin with a Resume — it is what starts the clock.
    const headless = createLog(1, PHASE_0_RULESET.version, [commission(0, HOME, 'relay-post')]);
    await service.save(headless);

    const outcome = await service.load();

    expect(outcome.status).toBe('refused');
    if (outcome.status !== 'refused') return;
    expect(outcome.reason).toContain('must begin with a Resume');
  });

  it('leaves a refused save in place, so a bad read never destroys it', async () => {
    await storage.write(SAVE_KEY, 'not json {{{');
    await service.load();
    expect(await storage.read(SAVE_KEY)).toBe('not json {{{');
  });

  it('surfaces a failed write rather than reporting a save that did not happen', async () => {
    storage.failNextWrite('QuotaExceededError');
    await expect(service.save(playedLog())).rejects.toThrow('QuotaExceededError');
  });

  it('clears a save on request', async () => {
    await service.save(playedLog());
    await service.clear();
    await expect(service.load()).resolves.toEqual({ status: 'empty' });
  });

  it('reports whether a save exists without replaying it', async () => {
    await expect(service.hasSave()).resolves.toBe(false);
    await service.save(playedLog());
    await expect(service.hasSave()).resolves.toBe(true);
  });
});
