---
status: accepted
---

# A Build's duration is an outcome of its supply, not a property of the Build

A Build consumes its Manifest over time, drawing each tick through the Sourcing Cascade. Local Stock
delivers fastest, Network Supply slower and distance-scaled, the Open Market slowest of all. A Build
therefore has no fixed duration: its completion time is whatever its supply situation produces, and
it is **recalculated continuously** as conditions change. The figure shown at commission is a
best-case estimate, not a promise.

We rejected fixed durations with sourcing affecting only Credits cost. It is far simpler, but it
throws away the mechanic that makes the Network worth optimising. With cost as the only penalty,
"build everywhere at once" is restrained only by Credits — and Credits are printed automatically by
Overflow, so the restraint is weak and gets weaker as the Architect grows. Making *time* the penalty
means overcommitment is felt immediately and by everything, which is what turns "how many Builds at
once" into the central decision.

We also rejected a fixed floor with under-supply adding delay on top. It preserves the pressure and
avoids instant Builds, but it adds a second tuning knob per Build type for a problem that Manifest
size already solves.

## Consequences

- **The Forecast becomes the most important screen in the game.** Overcommitment has to be visible at
  the moment it is chosen, not discovered hours later; otherwise the mechanic teaches resentment
  rather than strategy. The commit preview shows the tier-by-tier fill plan, its Credits implication,
  and the resulting estimate — see `Forecast` in CONTEXT.md.
- **Nothing may promise a completion time.** Local notifications in particular are rescheduled on
  each recalculation rather than computed once at commit; ROADMAP's Phase 1 entry has been corrected
  accordingly.
- **Determinism is unaffected.** Recalculation is an ordinary consequence of the tick loop and stays
  a pure function of the log, so ADR-0001 holds unchanged.
- **This is the mechanic Phase 0 exists to test.** It is also the one most likely to be unreadable in
  practice — a cascade that re-tiers faster than a player can follow would be technically correct and
  experientially noise. The Bench owes an answer on legibility before the Demo freezes.
- **Balance moves through Manifest quantities and per-tier delivery rates**, not through per-Build
  timers. There is no single number to tune when a Build "feels too slow", which is a real cost.
