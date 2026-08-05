import { describe, expect, it } from 'vitest';
import { HOME, NEAR } from './fixture';
import { commission, createLog, replay, resume } from './log';
import { PHASE_0_RULESET } from './ruleset';
import { systemById } from './state';

const ruleset = PHASE_0_RULESET;

const T0 = 1_700_000_000_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('replay', () => {
  // ADR-0001: game state is a pure function of (seed, ordered action log).
  it('is a pure function of the log', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0 + MINUTE, HOME, 'relay-post'),
      resume(T0 + 3 * HOUR),
    ]);

    expect(replay(log, ruleset)).toEqual(replay(log, ruleset));
  });

  it('advances the simulation across the gaps between actions', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0, HOME, 'relay-post'),
      resume(T0 + 10 * MINUTE),
    ]);

    const state = replay(log, ruleset);

    expect(state.tick).toBe(10);
    expect(state.builds[0]?.completedAtTick).toBe(5);
  });

  it('runs Builds to completion while the Architect is away', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0, HOME, 'relay-post'),
      resume(T0 + 8 * HOUR),
    ]);

    const state = replay(log, ruleset);

    expect(state.builds[0]?.completedAtTick).toBe(5);
    expect(systemById(state, HOME).production.metals).toBe(14);
  });

  it('starts the clock at the first Resume rather than at the epoch', () => {
    const log = createLog(1, ruleset.version, [resume(T0)]);

    expect(replay(log, ruleset).tick).toBe(0);
  });

  it('records the Resume actions it replayed', () => {
    const log = createLog(1, ruleset.version, [resume(T0), resume(T0 + 2 * HOUR)]);

    // The opening Resume starts the clock; only the return is a homecoming.
    expect(replay(log, ruleset).resumes).toHaveLength(1);
  });

  it('rejects a log that does not begin with a Resume', () => {
    const log = createLog(1, ruleset.version, [commission(T0, HOME, 'relay-post')]);

    expect(() => replay(log, ruleset)).toThrow(/Resume/i);
  });

  it('rejects a log whose time runs backwards', () => {
    const log = createLog(1, ruleset.version, [resume(T0), resume(T0 - MINUTE)]);

    expect(() => replay(log, ruleset)).toThrow(/backwards/i);
  });

  it('rejects a log recorded under a different ruleset', () => {
    const log = createLog(1, 'some-other-ruleset', [resume(T0)]);

    expect(() => replay(log, ruleset)).toThrow(/ruleset/i);
  });

  it('replays a commission into the System it names', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0, NEAR, 'relay-post'),
      resume(T0 + MINUTE),
    ]);

    expect(replay(log, ruleset).builds[0]?.systemId).toBe(NEAR);
  });
});

describe('the offline clamp', () => {
  // ADR-0006: a six-month absence and a two-week absence produce the identical
  // homecoming.
  it('accrues at most two weeks, however long the absence', () => {
    const fortnight = replay(
      createLog(1, ruleset.version, [resume(T0), resume(T0 + 14 * DAY)]),
      ruleset,
    );
    const halfAYear = replay(
      createLog(1, ruleset.version, [resume(T0), resume(T0 + 180 * DAY)]),
      ruleset,
    );

    expect(halfAYear.tick).toBe(fortnight.tick);
    expect(halfAYear.credits).toBe(fortnight.credits);
  });

  it('does not clamp an absence inside the window', () => {
    const state = replay(
      createLog(1, ruleset.version, [resume(T0), resume(T0 + 3 * DAY)]),
      ruleset,
    );

    expect(state.tick).toBe((3 * DAY) / MINUTE);
  });

  it('discloses the clamp rather than applying it silently', () => {
    const state = replay(
      createLog(1, ruleset.version, [resume(T0), resume(T0 + 180 * DAY)]),
      ruleset,
    );
    const summary = state.resumes.at(-1);

    expect(summary?.awayMs).toBe(180 * DAY);
    expect(summary?.accruedMs).toBe(14 * DAY);
    expect(summary?.wasClamped).toBe(true);
  });

  it('reports what happened while the Architect was away', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0, HOME, 'relay-post'),
      resume(T0 + 2 * HOUR),
    ]);

    const summary = replay(log, ruleset).resumes.at(-1);

    expect(summary?.wasClamped).toBe(false);
    expect(summary?.buildsCompleted).toEqual(['build-1']);
    expect(summary?.creditsGained).toBeLessThanOrEqual(0);
  });

  // ADR-0001/0006: with a clamp, elapsed time alone no longer determines the
  // outcome, which is why every Resume must be logged from the first commit.
  it('makes how an absence was distributed change the outcome', () => {
    const oneLongGap = replay(
      createLog(1, ruleset.version, [resume(T0), resume(T0 + 28 * DAY)]),
      ruleset,
    );
    const twoShorterGaps = replay(
      createLog(1, ruleset.version, [
        resume(T0),
        resume(T0 + 14 * DAY),
        resume(T0 + 28 * DAY),
      ]),
      ruleset,
    );

    expect(oneLongGap.tick).toBe((14 * DAY) / MINUTE);
    expect(twoShorterGaps.tick).toBe((28 * DAY) / MINUTE);
  });

  it('leaves ordinary in-session gaps alone', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0 + 40 * MINUTE, HOME, 'relay-post'),
    ]);

    expect(replay(log, ruleset).tick).toBe(40);
  });

  // An honest client logs a Resume at every session start, so a month between
  // two in-session actions is a tampered log — and replay is how a server
  // re-derives state rather than trusting it (ADR-0001).
  it('clamps a gap no Resume ever opened, rather than honouring it', () => {
    const log = createLog(1, ruleset.version, [
      resume(T0),
      commission(T0 + 30 * DAY, HOME, 'relay-post'),
    ]);

    expect(replay(log, ruleset).tick).toBe((14 * DAY) / MINUTE);
  });
});
