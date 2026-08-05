---
status: accepted
---

# Scouting is anchor-based, and geography is a strategy rather than weather

A Scouting Mission is launched from an Anchor — a System the Architect already owns — and generates a
new System at a random bearing within a 2–4 ly band around it, subject to a 2 ly minimum separation
from every existing System. The Architect chooses the neighbourhood; the RNG chooses the address.

We rejected purely random generation outward from the origin because it leaves the player with no
lever over geography. Network Supply speed depends on the distance between systems, so if placement
is entirely random, distance becomes a tax to be suffered rather than a variable to be managed, and
"dense cluster versus sprawling frontier" stops being a strategy at all.

## Conventions

- **Bearing: 0° is north (+Y), increasing clockwise** — the navigation convention, matching how a
  player reads the star map. Therefore `x = d × sin(θ)`, `y = d × cos(θ)`.
- Angles are radians at the call site. `Math.cos(135)` is the single most likely bug in this formula;
  conversion goes through one shared helper.
- Home System sits at `(0, 0)`. Coordinates are floats, never grid-snapped.

## Hubs, Corridors, and Long-Range Missions

Ordinary scouting only ever creeps outward, so a saturated Bubble is otherwise a dead end. A Hub
resolves this and is the one Build permitted to bend geography:

- **Long-Range Mission** — launched from a Hub into a player-aimed sector at 15–30 ly, seeding a new
  Bubble. The Architect picks the arc, never the point; this is the same "choose the neighbourhood,
  not the address" rule that governs ordinary scouting.
- **Corridor** — Hub-to-Hub shipping remains distance-scaled but heavily discounted. Fast lanes, not
  teleportation.
- **Coverage must be smaller than spacing.** Hubs sit at least 15 ly apart but cover only ~6 ly, so
  their coverage can never form a continuous corridor. If coverage equalled spacing, players could
  chain Hubs into an unbroken highway and the Bubble structure — the best thing in the late game —
  would collapse into one undifferentiated blob.

The resulting shape is hub-and-spoke: fast *to* a Hub, fast *between* Hubs, slow everywhere else.
Inter-Bubble trade therefore requires investment at **both** ends, which makes "is this Bubble worth a
Hub?" a real decision and leaves small frontier outposts genuinely isolated.

## Consequences

- **The per-anchor limit is emergent, not configured.** A 2–4 ly band has an area of ~37.7 sq-ly, and
  2 ly separation packs at ~0.29 systems per sq-ly, so roughly 6–9 Systems fit around any Anchor. Do
  not add a hardcoded scout cap; let the geometry produce it.
- **Saturation is a fact about the world, not a rule about the player** — "no unsurveyed space remains
  near Vega" teaches the map in a way "8 of 8 scouts used" does not.
- Placement uses rejection sampling. The retry count must be **fixed** and the PRNG **seeded**, or
  replay under ADR-0001 diverges. A saturated result refunds the Credits.
- No density surcharge is needed. Systems further from origin are biased toward more Bodies, so a
  dense home cluster naturally fills with small specialist Systems that can never host Convergent
  Goods. The cost of clustering is already paid in system quality.
