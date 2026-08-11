import { InjectionToken } from '@angular/core';

/**
 * Where wall-clock time enters the application.
 *
 * The engine may never read a clock (ADR-0001) — time is always passed to it as
 * a parameter. Something has to *read* one, though, and this is the only place
 * that does: the Demo runs on real elapsed time, and every entry in the action
 * log is stamped with a reading from here.
 *
 * It is a seam rather than a bare `Date.now()` because the log is the save file.
 * A test that cannot control the clock cannot assert what a homecoming looks
 * like after two weeks away, and that is the one behaviour Phase 0b exists to
 * put in front of people.
 */
export interface Clock {
  /** Milliseconds since the Unix epoch. */
  now(): number;
}

export const CLOCK = new InjectionToken<Clock>('CLOCK', {
  providedIn: 'root',
  factory: () => ({ now: () => Date.now() }),
});

/**
 * A clock that only moves when told to, for tests.
 *
 * Deliberately not a fake of `Date` — nothing here needs a calendar, only a
 * monotonic number of milliseconds that a test can push forward by two weeks
 * without waiting two weeks.
 */
export class ManualClock implements Clock {
  constructor(private current = 0) {}

  now(): number {
    return this.current;
  }

  advanceBy(ms: number): void {
    this.current += ms;
  }

  set(ms: number): void {
    this.current = ms;
  }
}
