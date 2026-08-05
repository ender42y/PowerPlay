# Phase 0a — what the scenario runner found

The two experiments ROADMAP says the Bench owes an answer to, before the Demo freezes the ruleset.
Reproduce with `npm run scenarios`; the numbers below are from ruleset `phase0-1` against the shared
fixture, and the runs are locked in as tests so a balance change that moves them fails loudly.

## 1. Does two weeks of Overflow simply buy the next several Builds?

**Yes, overwhelmingly — and that is a problem worth fixing before the Demo.**

Left completely alone, the fixture banks **3,299,280 Credits** over fourteen days. Against Open
Market prices for a whole Manifest:

| Build type | Manifest at market | A fortnight's absence buys |
|---|---|---|
| Relay Post | 320 Cr | 10,310× |
| Alloy Foundry | 7,200 Cr | 458× |
| Orbital Yard | 104,448 Cr | 31.6× |

Absence is currently a strategy. An Architect who never opens the app out-earns one who plays, and
can then buy their way through every Build at tier three — which is precisely the collapse ADR-0006
rejected "no cap at all" to avoid.

The cause is visible in the run: Kestrel and Vela Minor reach their caps within **six hours**, Tamber
within **32 hours**, and from then on every System converts its entire production into Credits
unopposed for the rest of the fortnight. The clamp bounds the window but nothing bounds the rate
inside it.

Per ADR-0006 the lever is **Open Market pricing, not the clamp**. Options, cheapest first:

- Raise `openMarket.priceFactor` well above `1.6`, so Overflow sold at average price buys markedly
  less than it cost to make. This is a one-constant change and directly targets the exploit.
- Sell Overflow below the galactic average — a haulage or brokerage cut on automatic sales.
- Reconsider the Phase 0 caps. These are hardcoded per Commodity for now; in v1 they come from
  Development Level, which is the real brake and is not in this fixture.

Not yet acted on: this is a fixture, not a game opening, and the honest v1 answer depends on
Development Level's cap curve. Recorded here so the Demo does not ship without a decision.

## 2. Does the cascade re-tier legibly, or does it thrash?

**It re-tiers legibly.** Three Builds commissioned at once, deliberately overcommitted:

| Build | Ticks drawing | Re-tiers | Shortest hold | Path |
|---|---|---|---|---|
| Orbital Yard | 696 | 2 | 65 min | market:65 → local:216 → market:415 |
| Alloy Foundry | 44 | 0 | 44 min | market:44 |
| Relay Post | 9 | 0 | 9 min | market:9 |

No Build changes tier more than twice, and the shortest time on any tier is over an hour for the long
Build. Tier changes are caused by Stock running out or another Build completing — events that take
minutes to hours — so the Forecast never redraws faster than it can be read.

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
