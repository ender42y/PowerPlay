# Phase 0b — the Demo

The Demo asks one question: **does the wait make you want to come back?**

Everything here is written *before* the Demo goes to anyone, because the whole value of Phase 0 is
permission to hear "no" in week one rather than month four, and a criterion invented afterwards will
never deliver one (ROADMAP).

## What is frozen

| | |
|---|---|
| Ruleset | `phase0-2` — `overflow.priceFactor` at `0.10` (see [phase-0-findings.md](./phase-0-findings.md)) |
| Save format | `SAVE_SCHEMA_VERSION` 1, an `ActionLog` in a versioned envelope |
| Storage | `localStorage`, behind `SAVE_STORAGE` (ROADMAP: the phone migration swaps this one provider) |

**The ruleset does not change while the Demo is running.** Every change resets the experiment, and
it does so destructively: `replay` refuses a log recorded under a different ruleset version and
there is no checkpoint to migrate across (ADR-0003). A friend who has played for a week and then
receives a rebalanced build loses that week. If the balance has to move, the honest options are to
restart the experiment deliberately or to ship the checkpoint first — not to quietly break saves.

UI fixes ship freely. Only ruleset changes carry this cost, which is exactly the release-cadence
split ROADMAP set the repo up for.

## The bar

Over 14 days from the day the URL is first handed out:

- opened unprompted on **at least 9 of the 14 days**, and
- **at least 3 sessions begun from wanting to** rather than from testing.

One line of journal per session records the *why*. That line is the part that cannot be recovered
later, and it is the part that says whether a "yes" was real.

Deciding against it is a legitimate outcome. The point of writing the bar down is that missing it
means something.

## How the measurement works

There is no analytics, no server, and no tracking. Resuming is a logged action (ADR-0006), so
session cadence is already in the save file: every launch appends a `resume` with its timestamp, and
the gaps between them *are* the check-in pattern.

Reading a returned save therefore needs nothing but the log — `entries.filter(e => e.type ===
'resume')` gives the dates somebody opened the game.

An export button is enough for friends. **Their data is worth more than yours even at n=3**, because
you will open the app for reasons a player never would.

## Running it

```bash
npm start                 # dev server; the Demo is at /demo, the Bench at /bench
npm run build             # production bundle -> apps/game/dist/game
```

The production build replaces `app.routes.ts` with `app.routes.prod.ts` (see `fileReplacements` in
`angular.json`), which mounts the Demo at `/` and imports the Bench nowhere. That is why no Bench
chunk is emitted at all — a flag would leave the dynamic import in the module graph and ship a
downloadable chunk regardless.

Deploying is a static-file host plus an SPA fallback to `index.html`. Nothing in the Demo needs a
server.

## What the Demo deliberately does not have

| Left out | Why |
|---|---|
| Any way to skip time | It is the one thing being measured |
| The Bench, or a time-warp | Different question, different tempo — and it would destroy this one |
| Development Level, Security, Decay, scouting, the map | Phase 0 scope (ROADMAP); the fixture is three hardcoded Systems |
| Save import | Export is what the measurement needs; import is a way to corrupt a save |
| Checkpoints | ADR-0003's v1 rule; refusing a foreign log is the right failure while there is one ruleset |

## Known boundary

A single session left open for longer than the two-week clamp with no Build commissioned would let
the live world run past what its log can justify, because `replay` clamps every gap between entries
and the client does not. It needs a tab open and untouched for a fortnight, and the engine already
treats a gap that large as a tampered log (`log.ts`). Recorded rather than fixed: the fix is a
heartbeat entry, and inventing one now would put noise into the very resume data this phase exists
to collect.
