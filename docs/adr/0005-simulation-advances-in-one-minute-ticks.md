---
status: accepted
---

# The simulation advances in fixed one-minute ticks

The engine only ever advances from tick N to tick M. Each tick produces into Stock, applies caps and
Overflow, re-evaluates the Sourcing Cascade, and advances every committed Build. Live play calls this
on a timer; returning from eight hours away calls it once for 480 ticks. **There is one code path**,
and it does not know or care whether anyone was watching — which is required, since a server replaying
a log (ADR-0001) has no notion of attention.

We rejected event-driven simulation, which jumps analytically to the next interesting moment (cap
reached, tier exhausted, Build complete). It is exact and fast, but every mechanic must then
contribute a "when does this next change?" solver, and one wrong solver desynchronises replay in a
way that stays invisible until the phase 2 server tries to verify a log. A fixed tick is obviously
correct by inspection, and the economy is non-linear enough — caps converting production to Overflow,
completions changing a System's industry, the cascade re-tiering — that closed-form integration would
be genuinely hard to keep right.

## Resolution, precision, and smoothness

These are three separate things and conflating them is the trap:

- **State resolution is the tick.** Nothing in the economy changes faster than once a minute.
- **Event precision is sub-tick.** A Build's remaining work is a float, so when it crosses zero
  partway through tick 47 the engine reports completion at 47.3. A 5-minute Build does not finish up
  to 59 seconds late.
- **Display is interpolated.** Stock renders as a smoothly climbing number at 60fps by interpolating
  between the last tick and the projected next. This is required at *any* tick rate — even
  one-second ticks look stepped against a 60fps counter — which is precisely why tick rate is not a
  smoothness decision.

## Consequences

- **One minute is what makes ADR-0003 work.** A year without a balance patch is ~525,000 ticks
  (sub-second on a phone) and a 200-hour save is ~12,000, so v1 genuinely needs no timed
  checkpointing. At one-second ticks the same year is ~31 million and v1 would be forced into
  periodic local checkpoints. The two decisions cannot be revisited independently.
- **The cascade cannot re-tier faster than once a minute.** This is a feature: a supply system
  thrashing tiers every second would be unreadable in the Forecast.
- **Nothing meaningful can be shorter than a few minutes.** The fast Build type is ~5 minutes, not
  the ~2 minutes originally sketched — which is a better floor anyway, since a 2-minute wait is short
  enough to sit and watch and long enough to resent.
- **Returning from a long absence is cheap.** Two weeks is ~20,000 ticks, so PowerPlay can honestly
  simulate an entire absence rather than approximating it. What it chooses to do with that is
  ADR-0006.
