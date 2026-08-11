# PowerPlay

An idle game in which the player acts as a colonial Architect, claiming star systems, commissioning
buildings, and shaping each system's industry so that future construction can be supplied from their
own holdings rather than bought at a premium.

## Language

### The player and their holdings

**Architect**:
The player's role — a system authority who claims systems and commissions buildings. The Architect
never pilots a ship; all transport is performed by abstracted NPC haulers.
_Avoid_: Commander, pilot, player character

**Network**:
The complete set of systems the Architect has claimed. The Network is the unit the Architect
optimises: goods missing from one system are expected to be covered by another.
_Avoid_: Empire, territory, holdings

**System**:
A star system belonging to the Architect. A System has an RNG-generated set of Bodies and Build
Slots, a Development Level, and its own Stock of Commodities.
_Avoid_: Star system, sector, colony

**Home System**:
The Architect's starting System, at coordinates (0, 0). Unlike every other System it is curated
rather than rolled, so that a new player's opening hours are never ruined by a bad seed.
_Avoid_: Capital, origin, starting system

**Body**:
One planet, moon, or asteroid cluster within a System. A Body has a type, at most one trait, and
one to four Build Slots. Bodies are generated once, when the System is scouted, and never change.
_Avoid_: Planet, world, celestial object

**Build Slot**:
A single buildable position on a Body. One Slot holds one Build, permanently. Slots are the
scarce resource that makes a System's shape matter.
_Avoid_: Plot, site, space

### Goods and their movement

**Commodity**:
A category of tradeable goods (Metals, Common Alloys, Consumer Goods) rather than an individual
item. Commodities are the atoms of every Manifest and the only thing a System produces.
_Avoid_: Resource, material, item, good

**Track**:
A vertical ladder of Commodities within one material family, ascending in tier — for example
Metals → Common Alloys → Advanced Alloys → Super Alloys. A System specialises by climbing a Track.
_Avoid_: Chain, line, branch

**Convergent Good**:
A Commodity with no Track of its own, produced only in a System that already covers several
Tracks — Construction Goods, Consumer Goods, Technology. Convergent Goods dominate late-tier
Manifests, which is what forces breadth somewhere in the Network.
_Avoid_: Composite good, advanced good, manufactured good

**Prerequisite**:
The Commodities a System must already produce before a given Build may be placed there. Checked
once, when the Build is commissioned. Prerequisites never consume Stock — no Build's output ever
feeds another Build's input.
_Avoid_: Input, ingredient, dependency

**Development Level**:
A System's maturity, derived from the proportion of its Build Slots that are filled. Development
Level sets the cap on every Commodity's Stock in that System, and gates which Commodity tiers may
be produced there. It is the only thing that raises caps.
_Avoid_: Tech level, progress, rank

**Security**:
A System's protection of its stored goods against piracy. The requirement scales with the System's
number of completed Builds — pirates raid depots worth raiding — and any shortfall becomes a decay
rate applied to Stock at rest. Security is always optional; eating the losses is a legitimate
choice.
_Avoid_: Defence, protection, safety

**Decay**:
The hourly loss of Stock at rest in a System whose Security falls short of its requirement. Decay
never touches goods in transit or Overflow already sold, so a System that converts everything to
Credits is effectively immune.
_Avoid_: Shrinkage, loss, theft

**Scouting Mission**:
A Credits purchase, launched from an Anchor, that generates one new System and adds it directly to
the Network — there is no separate claiming step. Each successive Mission costs more than the last,
regardless of where it is launched from.
_Avoid_: Survey, exploration, discovery, claim

**Anchor**:
The System a Scouting Mission launches from. The new System appears within a fixed band around its
Anchor at a random bearing, so the Architect chooses the neighbourhood but never the address.
_Avoid_: Origin, base, launch point

**Bubble**:
A cluster of Systems close enough to supply each other quickly. Bubbles arise naturally from
anchor-based scouting, and are separated by the long distances a Long-Range Mission crosses.
_Avoid_: Cluster, region, sector

**Hub**:
A Build that places its System on the express network. Systems within a short radius of a Hub ship
to and from it quickly, and Hub-to-Hub shipping is heavily discounted — so a Bubble with a Hub can
trade with a distant Bubble that also has one. Hubs must be far apart, so a Bubble supports only
one.
_Avoid_: Depot, station, relay, waystation

**Corridor**:
The discounted shipping route between two Hubs. Still distance-scaled, but at a fraction of normal
cost — a known fast lane rather than free teleportation.
_Avoid_: Lane, route, link

**Long-Range Mission**:
A Scouting Mission launched from a Hub into an aimed sector at far greater range than an ordinary
Mission, used to seed a new Bubble. The Architect chooses the arc; the RNG chooses what is found in
it.
_Avoid_: Expedition, deep scan, jump

**Saturation**:
The state of an Anchor whose surrounding band can hold no further System without violating minimum
separation. A saturated Anchor cannot launch further Missions.
_Avoid_: Full, capped, exhausted

**Stock**:
The quantity of a given Commodity currently held in a System. Stock accumulates over time toward a
cap and is drained by construction.
_Avoid_: Inventory, stockpile, storage

**Overflow**:
Production of a Commodity that occurs while its Stock is already at cap. Overflow is sold
automatically and becomes Credits, at a fraction of the galactic average price set by the ruleset.
_Avoid_: Surplus, excess, spillover

**Credits**:
The Architect's currency. Earned from Overflow; spent on build permits, scouting missions,
upgrades, and — as a penalty for poor supply — Open Market purchases.
_Avoid_: Money, cash, funds, coin

### Construction

**Build**:
A commissioned construction project occupying one Build Slot. A Build has a Manifest, consumes
Commodities over time via the Sourcing Cascade, and on completion alters its System's industry. A
Build has no duration of its own — how long it takes is an outcome of how well it was supplied,
moment to moment.
_Avoid_: Project, construction, job

**Manifest**:
The itemised list of Commodities and quantities a Build requires. The Manifest is fixed when the
Build is commissioned.
_Avoid_: Requirements, bill of materials, shopping list

**Forecast**:
The projection of *how* a Manifest will be filled — which Commodities come from which Sourcing
Cascade tier, the Credits that implies, and the completion time that follows. Where the Manifest is
fixed at commission, the Forecast is a live estimate that moves as supply conditions change. It is
what the Architect reads before committing, and the only place overcommitment is visible at the
moment it happens.
_Avoid_: Estimate, ETA, projection, quote

**Sourcing Cascade**:
The fixed order in which a Manifest is filled — Local Stock first, then the Architect's other
Systems, then the Open Market. The cascade is automatic; the Architect never chooses a tier. It
falls to a lower tier whenever a Build draws a Commodity faster than the tier above can supply it,
which makes the cascade the Network's throttle rather than its error path: running many Builds at
once slows and prices *all* of them, so "how many at a time" is the Architect's central decision.
_Avoid_: Supply chain, routing, procurement

**Local Stock**:
Sourcing tier one — Commodities already held in the Build's own System. Free and fastest.

**Network Supply**:
Sourcing tier two — Commodities drawn from the Architect's other Systems. Cheap, but slower than
Local Stock.
_Avoid_: Internal transfer, import

**Open Market**:
Sourcing tier three — Commodities bought from the galaxy at large to cover whatever the Network
cannot supply. Both the slowest and most expensive tier. Reaching it is expected rather than
exceptional; its price and pace are what the Architect is optimising to avoid.
_Avoid_: Galactic market, trade hub, exchange
