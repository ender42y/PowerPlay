---
status: accepted
---

# Offline progress is clamped to two weeks

On resume, elapsed time is clamped to two weeks before the tick loop runs. A six-month absence and a
two-week absence produce the identical homecoming. Within that window nothing is special-cased:
Builds complete, Stock fills to cap, Overflow prints Credits, all through the ordinary tick path of
ADR-0005.

We rejected the conventional idle-game cap of a few hours. The design already has a natural brake —
Stock is capped per Commodity by Development Level, so a System left alone fills up and then gains
nothing but Overflow. A second, time-based cap punishes the same absence twice, and the second
punishment is invisible. It also collides with the monetisation rule this project has committed to
(ROADMAP phase 2: *raise the floor, never lower the ceiling*): capping offline progress and selling
relief from the cap is the textbook floor-lowering mechanic, and shipping the cap in v1 would build
the hook for a model we have forbidden.

We rejected no cap at all, which was the initial recommendation. Credits are the one genuinely
unbounded quantity during an absence, and six months of Overflow would let a returning player simply
*buy* their way through several Builds at market — turning absence into a strategy and collapsing the
supply game into an idle-and-purchase game. Two weeks is generous enough that no ordinary player ever
touches it, and tight enough that abandonment is not rewarded.

## Consequences

- **Resume becomes a logged action, and ADR-0001's purity formulation changes.** With a clamp, two
  players with identical logs and identical total elapsed time reach different states depending on
  how they distributed their absences, so elapsed time alone no longer determines the outcome. Every
  session start appends a timestamped entry, restoring state to a pure function of `(seed, log)`.
  This must be in place from the first commit — logs cannot be retrofitted with timestamps nobody
  recorded.
- **No Build may ever take longer than the clamp**, or a long absence leaves it permanently stalled.
  Irrelevant in v1, where nothing approaches two weeks. Megaprojects in phase 2/3 are exactly the
  feature that would trip it.
- **The clamp is disclosed, never silent.** Resume shows a return summary — *"Away 6 months —
  progress accrued for 2 weeks"* — alongside what happened while away. Silent clamping reads as a
  bug or a theft, and the summary is a good homecoming moment regardless.
- **If Credits still prove too strong, the lever is Open Market pricing, not the clamp.** Whether two
  weeks of Overflow buys a meaningful number of Builds is a question the Phase 0 scenario runner can
  answer in an afternoon, and it should be asked before the Demo freezes.
