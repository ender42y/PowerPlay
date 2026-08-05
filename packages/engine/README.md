# @powerplay/engine

The simulation. Plain TypeScript — no Angular, no DOM, no I/O, no `Math.random`, no clock reads
(ADR-0001). Angular renders what this produces and dispatches actions into it; it never computes game
state itself.

```
npm run typecheck --workspace packages/engine
npm test         --workspace packages/engine
npm run scenarios                                # the scripted scenario runner, with its tables
```

## The shape of it

| File | What lives there |
|---|---|
| `types.ts` | The domain, as data. Nothing here has behaviour. |
| `ruleset.ts` | Balance constants, versioned — see ADR-0003 for why the version travels with them. |
| `fixture.ts` | The Phase 0 fixture: three Systems, three Commodities, deliberately lopsided. |
| `production.ts` | A tick of production: Stock, caps, Overflow sold for Credits. |
| `builds.ts` | Commissioning: Slots, Prerequisites, and fixing a Manifest. |
| `cascade.ts` | The Sourcing Cascade — Local Stock, Network Supply, Open Market. |
| `tick.ts` | The one-minute tick loop and Build completion (ADR-0004, ADR-0005). |
| `forecast.ts` | The tier-by-tier fill plan, its Credits, and the estimate that follows. |
| `log.ts` | The action log, replay, and the two-week offline clamp (ADR-0006). |

## Two things worth knowing before changing anything

**Time is a parameter, never a reading.** `advanceBy(state, ruleset, elapsedMs)` is the only way time
enters. A lint rule fails the build on `Math.random`, `Date.now`, or `new Date()` anywhere under
`src/`, because a leak is invisible until a phase 2 server tries to verify a log.

**The Forecast runs the real tick loop over a copy of the world.** It is not a second model of the
economy, so it cannot quietly disagree with what actually happens — `forecast.test.ts` holds that to
account. Cloning a whole `GameState` per Forecast is affordable precisely because the state is plain
data and the loop is cheap; if that ever stops being true, the fix is a cheaper clone, not a separate
estimator.
