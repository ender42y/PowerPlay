---
status: accepted
---

# The simulation is a deterministic, framework-free library

Game state is a pure function of `(seed, ordered action log)`, where the log includes a timestamped
entry every time the Architect resumes play. Elapsed time is not a separate input: it is derived from
the log, which is what keeps the formulation true under the offline clamp in ADR-0006. The simulation
lives in
its own TypeScript package with no Angular imports, no I/O, no `Math.random()`, and no `Date.now()` —
randomness comes from a seeded PRNG and time is always passed in as a parameter. Angular renders the
result and dispatches actions; it never computes game state itself.

We chose this because v1 ships with no backend (localStorage, fully offline) but later phases add
leaderboards and community goals, and a client-authoritative idle economy is trivially cheated by
editing localStorage. Determinism lets the eventual Node service import the *same* package and
re-derive a player's state from their action log with server-authoritative timestamps, turning
anti-cheat into re-derivation rather than trust. It is the same approach Elite Dangerous uses for its
Stellar Forge: generate from seeds on every client, keep only live shared state on servers.

## Consequences

- Scouted Systems are not stored. They are regenerated on demand from `(galaxySeed, systemIndex)`, so
  a player's entire catalogue of known systems costs a handful of bytes.
- A shared galaxy (phase 3) is largely just *everyone using the same galaxy seed*.
- A 200-hour save can be replayed in milliseconds, so the economy is testable end-to-end.
- Determinism is only meaningful *within a ruleset version*. Balance constants are part of the pure
  function, so changing them changes the replay of every existing log. See ADR-0003, without which
  this ADR is actively misleading.
- **Resume must be logged from the very first commit.** Without it, two players with identical logs
  and identical total elapsed time reach different states depending on how they distributed their
  absences (ADR-0006), and a server replaying a log has no way to recover the check-in pattern. This
  is cheap to add now and unrecoverable later — old logs cannot be retrofitted with timestamps
  nobody recorded.
- **Time-as-a-parameter pays for itself immediately, for a reason unrelated to anti-cheat.** The
  Phase 0 Bench needs to fast-forward hours in an afternoon; because the engine already takes time as
  an input, the time-warp is not a hack bolted on and later ripped out — it is calling the engine
  with a different number. The same property makes the scripted scenario runner nearly free.
- The discipline is easy to violate accidentally. Any `Math.random()` or clock read that leaks into
  the engine silently destroys replayability, and the damage is not visible until the server tries to
  verify a log. This must be enforced by lint rule, not vigilance.
