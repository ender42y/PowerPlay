---
status: accepted
---

# Checkpoints are ruleset boundaries

Balance constants — production rates, cap curves, scouting costs, decay rates — are inputs to the
deterministic simulation described in ADR-0001, so changing any of them changes how every existing
action log replays. To avoid that, state is periodically snapshotted into a **checkpoint** stamped
with the ruleset version in force, and log entries before a checkpoint are discarded. A balance change
only ever has to be valid from the next checkpoint forward.

We rejected maintaining every historical ruleset forever (correct, but an unbounded maintenance
burden) and abandoning replay verification entirely (cheap, but discards the main reason for
ADR-0001).

## How a ruleset change lands

1. The client is prompted to update — **only** when the *ruleset* version changes, not on every client
   build. Ruleset version and client build version are tracked separately, so UI and bug fixes never
   gate entry.
2. The outgoing client closes its log under the old rules and produces a checkpoint.
3. Everything after that checkpoint is evaluated under the new rules.

Because app stores auto-update and players can be offline across a boundary, the server must retain
the **last two or three rulesets** so a straggler's log can still be replayed under the rules it was
actually played beneath. This is bounded, unlike keeping all of them.

## Consequences

- **Log size is not the constraint.** An idle game generates perhaps 20–50 entries per day, so even a
  year uncompacted replays in milliseconds. Checkpoint cadence is chosen for ruleset hygiene, not
  performance — hence **daily**, so a balance patch is fully in force within 24 hours.
- **v1 needs no timed checkpointing at all.** With no server, checkpoints verify nothing, so v1's only
  rule is: snapshot when the ruleset version changes. Daily checkpoints arrive with the backend, and
  the format does not change.
- **This holds only because ticks are coarse.** At the one-minute tick of ADR-0005, a year without a
  balance patch is ~525,000 ticks and replays in well under a second on a phone. At one-second ticks
  the same year is ~31 million, and v1 would be forced into periodic local checkpointing to stay
  responsive. The tick rate and this ADR's "no timed checkpoints in v1" are load-bearing for each
  other: neither can be revisited alone.
- In phase 2 a checkpoint is only trustworthy if the *server* produced it. The sync protocol is
  therefore: client sends the log since the last server checkpoint, server replays it and issues a new
  one. Client-written checkpoints are never authoritative.
