# PowerPlay — Scope and Phasing

Vocabulary lives in [CONTEXT.md](./CONTEXT.md). Decisions and their reasoning live in
[docs/adr/](./docs/adr/). This file is only about *what gets built when*.

## Repo shape

npm workspaces. The boundary is structural, not conventional — `engine` does not list Angular as a
dependency, so an accidental import fails to resolve rather than passing review.

```
packages/engine/   plain TS. no Angular, no DOM, no I/O, no Math.random, no Date.now.
apps/game/         Angular (latest). one state signal + computed. no NgRx.
apps/server/       phase 2. imports packages/engine unchanged.
```

There is no separate bench app. The Bench (see Phase 0) is a dev-only panel inside `apps/game`,
flag-gated out of shipped builds, so the Demo is the same application with the panel switched off
rather than a port of it.

It also separates release cadences: only *ruleset* changes trigger the forced-update flow in
ADR-0003. UI fixes ship freely.

## Phase 0 — Prototype

Phase 0 is **two artifacts in sequence, sharing one engine**. They exist because the two questions
worth asking have incompatible tempos: the Forecast iterates in minutes, and the wait iterates in
weeks and is destroyed by iteration. You cannot observe your own retention while rebalancing the
thing you are being retained by.

Both run in the browser. Phone comes later — easier testing first, and friends can be handed a URL.

### The shared fixture

Three hardcoded Systems: Home, a near neighbour (~3 ly), and a far one (~12 ly). Three Commodities —
**Metals** and **Common Alloys** (two rungs of one Track) plus **Construction Goods** (a Convergent
Good). Several Build Slots per System, and Build types spanning roughly 5 minutes, 45 minutes, and
8 hours of best-case supply.

The stocking is deliberately lopsided: Home makes Metals and no Alloys, the near System makes Alloys
and no Metals, the far System under-produces Construction Goods. **This is a test fixture, not a
game opening.** Its job is to make all three Sourcing Cascade tiers reachable within a few minutes,
which a comfortable, balanced start would not. The Convergent Good is doing the load-bearing work
here — it is the one Commodity that structurally cannot be sourced locally everywhere, so it is what
forces Network Supply to matter.

Stock caps are hardcoded per Commodity. Development Level, Security, Decay, demolition, the map,
scouting, RNG, and art are all out.

### Phase 0a — Bench

Dev-only panel in `apps/game`: time-warp slider, fixture loader, raw state dump. No persistence, no
hosting, ugly on purpose. Alongside it a scripted scenario runner that fast-forwards a fixture and
dumps the resulting economy as a table.

It answers: **is the Forecast satisfying to read?** That is a sharper question than "does the loop
feel good", and it is the right one, because a Build's duration is an outcome of its supply
(ADR-0004). The Forecast is therefore the screen where overcommitment becomes visible at the moment
it happens — and if that moment is not legible, the throttle that makes this game a game does not
work.

Two experiments the scenario runner owes an answer to before the Bench closes:

- Does two weeks of Overflow accumulate enough Credits to simply *buy* the next several Builds at
  market? If so, absence is a strategy and the supply game collapses into an idle-and-purchase game.
- Does the cascade re-tier legibly, or does it thrash between tiers faster than the Forecast can be
  read?

### Phase 0b — Demo

Freeze the ruleset, switch the Bench panel off, add persistence and a hosted URL. Real wall-clock
time. Shared with friends. **The ruleset does not change while it is running** — every change resets
the experiment.

It answers the original question: **does the wait make you want to come back?**

**How that gets decided.** The bar is written down *before* the Demo ships, because the whole value
of Phase 0 is permission to hear "no" in week one rather than month four, and a criterion invented
afterwards will never deliver one. Since resuming is a logged action (ADR-0006), session cadence is
already in the save file — no analytics, no server, no tracking. A starting bar: over 14 days,
opened unprompted on at least 9 of them, with at least 3 sessions begun from wanting to rather than
from testing. One line of journal per session records the *why*.

An export-save button is enough for friends; their logs carry their resume timestamps. Their data is
worth more than yours even at n=3, because you will open the app for reasons a player never would.

**Storage.** The Demo uses `localStorage` by necessity — there is no Capacitor in a browser. It must
sit behind a seam from the first commit, because the phone migration swaps it for the Preferences
API (see Phase 1) and that swap touches the one component whose failure destroys a player's save.

## Phase 1 — v1, shipped to the App Store

**In**

- 4 Tracks × 3 tiers (12 production Builds), 3 Convergent Goods, Security — 16 Builds total
- Anchor-based scouting, RNG System generation, the star map
- Sourcing Cascade, Stock / cap / Overflow, Credits, Development Level, Decay, demolition
- Hubs, Corridors, Long-Range Missions — saturation is reachable within a couple of weeks, and
  without Hubs the game dead-ends exactly when a player has decided they like it
- Locally scheduled notifications (Build complete, Stock at cap) — still no server, but they are
  *not* computable once at commit time. Under ADR-0004 a completion time moves whenever supply
  conditions change, and a Build drawing on Stock moves its cap-full time too, so notifications are
  rescheduled on every recalculation. The app is open whenever the Architect acts, which is what
  keeps this local rather than pushed
- Action log and ruleset-version snapshots, written but never read

**Screens** — Star Map (the hero), System detail, Build commit (the Manifest preview), Network
overview ("what can't I make?").

**Storage** — Capacitor Preferences API, *not* `localStorage`. iOS evicts WKWebView web storage under
disk pressure, which would silently destroy a player's save.

**Out, deliberately**

| Cut | Why |
|---|---|
| Tier 4 Commodities | The first content update — a fresh coverage gap when players need one |
| Megaprojects | Only meaningful once a player has a full Network |
| Ads and IAP | Retention comes first; ad integration is a week's work at any later point |
| Backend, sync, community goals, BGS | Phase 2 |
| Push notifications | Needs a server; local notifications carry most of the retention value |
| Logistics as a distance lever beyond Hubs | Revisit only if frontier Systems feel dead in play |

**Explicitly not defended in v1:** device clock manipulation. It is solo play, it harms nobody, and
server-authoritative time resolves it in phase 2.

## Phase 2 — Backend

Node service importing `packages/engine` unchanged. Server-authoritative time and server-produced
checkpoints (ADR-0003). Account sync across devices. Ads and IAP, following the Q14 rule — **raise the
floor, never lower the ceiling**: transient boosts only, never permanent, never touching world
generation. Community goals as a second destination for Overflow, which is why Overflow needs an
explicit destination from day one rather than a hardcoded sale.

## Phase 3 — Shared galaxy

A BGS moving Open Market prices and regional demand, so tier-3 exposure varies by region and over
time. Powers and leaderboards. A separate opt-in shared-galaxy save alongside the primary solo one —
never replacing it. `ClaimSystem` returns as a distinct action here, since claiming is the naturally
contested act in a shared galaxy.

Leaderboards must measure something purchase-neutral (coverage, efficiency, Development) or the
social layer becomes pay-to-win — which would contradict the care taken everywhere else to protect
the casual player.
