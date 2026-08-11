# Phase 0a — what the scenario runner found

The two experiments ROADMAP says the Bench owes an answer to, before the Demo freezes the ruleset.
Reproduce with `npm run scenarios`; the numbers below are from ruleset `phase0-1` against the shared
fixture, and the runs are locked in as tests so a balance change that moves them fails loudly.

## 1. Does two weeks of Overflow simply buy the next several Builds?

**It did, overwhelmingly. `overflow.priceFactor` is now `0.10` and it no longer does** (decided
2026-08-11, ruleset `phase0-2`).

At parity — Overflow selling at the galactic average, which is what it had always fetched — the
fixture banked **3,299,280 Credits** over fourteen days, enough for **31.6 Orbital Yards**. An
Architect who never opened the app out-earned one who played and could then buy their way through
every Build at tier three, which is precisely the collapse ADR-0006 rejected "no cap at all" to
avoid.

At `0.10` the same fortnight banks **329,928 Credits**:

| Build type | Manifest at market | A fortnight's absence buys |
|---|---|---|
| Relay Post | 320 Cr | 1,031× |
| Alloy Foundry | 7,200 Cr | 45.8× |
| Orbital Yard | 104,448 Cr | 3.2× |

One Orbital Yard per 4.4 days away, against roughly half a day for an Architect who actually
supplies one. Absence still pays — an idle game whose idling earns nothing has removed the reason to
come back — but it no longer pays better than playing. Both halves of that are asserted in
`npm run scenarios`, so a future balance change cannot quietly restore either failure.

The cause is visible in the run: Kestrel and Vela Minor reach their caps within **six hours**, Tamber
within **32 hours**, and from then on every System converts its entire production into Credits
unopposed for the rest of the fortnight. The clamp bounds the window but nothing bounds the rate
inside it.

ADR-0006 rules out the clamp, which leaves the buy price and the sell price. **They are not
interchangeable, and the sweep in `npm run scenarios` shows why.**

**The buy price cannot carry this alone.** Overflow income does not depend on `openMarket.priceFactor`,
so closing a 31.6× gap from that side means charging **50.5×** the galactic average — for the tier
whose whole job is guaranteeing a Build never fully stalls, and billing it to the Architect who is
present rather than the one who is absent. An earlier draft of this document listed it as the cheapest
option; that was wrong, and the scenario now asserts the required multiple so the claim stays honest.

**The sell price is the lever.** `overflow.priceFactor` (added 2026-08-07, set to `0.10` on
2026-08-11) moves the outcome proportionally:

| Overflow factor | Banked in 14 days | Orbital Yards | Days per Yard |
|---|---|---|---|
| 1.00 | 3,299,280 Cr | 31.6× | 0.4 |
| 0.50 | 1,649,640 Cr | 15.8× | 0.9 |
| 0.25 | 824,820 Cr | 7.9× | 1.8 |
| **0.10** ← shipping | **329,928 Cr** | **3.2×** | **4.4** |
| 0.05 | 164,964 Cr | 1.6× | 8.9 |
| 0.00 | 0 Cr | 0.0× | never |

It also touches nothing else: the Open Market keeps its supply role, and the active Architect is not
taxed for playing. Phase 2 wants Overflow to have an explicit destination rather than a hardcoded
sale (ROADMAP), so this constant is owed regardless of the balance question.

The third option remains **the caps** — hardcoded per Commodity here, but coming from Development
Level in v1, which is the real brake and is not in this fixture.

**Why `0.10` and not one of its neighbours.** For scale, the Orbital Yard's best case is 8 hours of
supply. `0.25` leaves an absence buying a Yard every 1.8 days, which is still close enough to a
supplied Build to make leaving tempting; `0.05` very nearly stops absence paying at all, which
removes the homecoming this phase exists to test. `0.10` is the round number between them, and being
round matters — it is going to be moved again.

This is provisional in exactly one sense: v1's real brake is Development Level's cap curve, which is
not in this fixture at all. It is *not* provisional in the sense that matters for shipping, because
`replay` refuses a log recorded under another ruleset version and there is no checkpoint to migrate
across (ADR-0003). Moving this number again invalidates every Demo save. The bump to `phase0-2`
happened before anyone was handed a URL; the next one will not be free.

## 2. Does the cascade re-tier legibly, or does it thrash?

**It re-tiers legibly.** Three Builds commissioned at once, deliberately overcommitted:

| Build | Ticks drawing | Re-tiers | Shortest hold | Path |
|---|---|---|---|---|
| Orbital Yard | 1,214 | 3 | 65 min | market:65 → local:216 → network:333 → market:600 |
| Alloy Foundry | 44 | 0 | 44 min | market:44 |
| Relay Post | 9 | 0 | 9 min | market:9 |

No Build changes tier more than three times, and the shortest time on any tier is over an hour for
the long Build. Tier changes are caused by Stock running out or another Build completing — events
that take minutes to hours — so the Forecast never redraws faster than it can be read.

These numbers moved when `overflow.priceFactor` dropped to `0.10`: the Orbital Yard was 696 ticks
and two re-tiers at parity. Nothing about the cascade changed — Credits gate the two paid tiers, so
cutting Overflow income cut what the Architect can buy, and the Build spent longer being supplied
more slowly. That is the balance change working as intended rather than a regression, and it is the
clearest demonstration in this document that the sell price reaches further than the Credits balance.

The one-minute tick of ADR-0005 is load-bearing here: the cascade *cannot* re-tier more than once a
minute, so thrashing is structurally impossible rather than merely unlikely.

One measurement note: the tick a Build completes on is excluded. A Build finishing draws only the
scraps its Manifest still needs, so it can land on a shallower tier for a single tick — that is the
Manifest running out, not the cascade moving.

## Decisions taken while building this, that the specs do not cover

- **Credits gate the lower two tiers.** Network Supply and the Open Market both cost Credits, and the
  engine will not let a tier supply what the Architect cannot pay for — spending into a negative
  balance is not a thing. This is not the rejected "sourcing affects only Credits cost" design of
  ADR-0004: time is still the penalty, and this is only the currency behaving like one. It does mean
  a broke Architect sees the cascade stall, which needs to read as a supply problem rather than as a
  bug.
- **The fixture opens with 5,000 Credits.** A consequence of the above: from zero, tiers two and
  three are unreachable and the fixture could only ever exercise Local Stock, which is the opposite
  of its stated job. ROADMAP's fixture description does not mention Credits either way.
- **No checkpointing yet.** ADR-0003's v1 rule is "snapshot when the ruleset version changes";
  `replay` currently *refuses* a log recorded under a different ruleset instead. That is the right
  failure while there is exactly one ruleset and the Demo freezes it, but the Demo cannot ship a
  second ruleset version until the snapshot exists.

## Incidental findings

- **A Build's duration really is emergent.** The Orbital Yard's best case is 480 ticks and it took
  696 — nobody tuned that number, it fell out of Construction Goods arriving at 1.5/tick from 12 ly
  away plus 2/tick from the market.
- **Sourcing changes price and pace independently.** Dropping Alloys into the Foundry's System cut
  its Credits cost without moving its estimate at all, because that Manifest is Metals-bound. The
  Forecast has to show those as two different things.
- **Credits are a real constraint on the cascade.** A tier the Architect cannot pay for supplies
  nothing, which is what stops a broke Architect from buying at market. Worth checking that this
  reads as a supply problem rather than a bug in the Bench.
