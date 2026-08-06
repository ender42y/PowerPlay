# Handoff — 2026-08-06

PowerPlay is **paused, not abandoned**, and is being picked up on a different machine. This file
carries the context that lived only in a local assistant-memory store and would otherwise be lost;
everything else worth knowing is already in `CONTEXT.md`, `ROADMAP.md`, `docs/adr/`, and
`docs/phase-0-findings.md`.

## Where the work stopped

| | |
|---|---|
| Last engine commit | `c82f6ef` — Phase 0 simulation engine, tests green |
| Last commit | `a4e0aab` — `apps/game` scaffolded on Angular 22.1 (CLI 22.1.3), Node 24.19 |
| Phase | 0a, the Bench — scaffolded but **not started** |
| Verified? | No. `ng build` and the test suites have never been run successfully on this machine |

The scaffold is wired but unproven: `@powerplay/game` in npm workspaces, depending on
`@powerplay/engine` so the engine's TS source resolves through the workspace symlink with no build
step between them (ADR-0001). `strict: true` was added by hand — the Angular 22 scaffold omits it and
the engine is strict. The welcome placeholder is reduced to `<router-outlet />`.

**First thing to do on the new machine:** run `npm install`, then
`npm run build --workspace @powerplay/game` and `npm test --workspaces`. Both are expected to pass
there. If they do, the scaffold is good and Phase 0a can begin at the Bench.

## Why it stopped: ThreatLocker

The original machine (SPI domain) runs **ThreatLocker** application allowlisting. It denies loading
*any* N-API native addon — every `.node` DLL fails with `Error: Access is denied.` from
`process.dlopen`, regardless of directory, so copying elsewhere does not help. Confirmed against
`@oxc-parser`, `@rolldown`, and `lightningcss`.

This is what breaks `ng build`: Angular 22's pipeline moved from esbuild-only to **rolldown +
oxc-parser**, both native addons. Angular ≤21 and the engine's own toolchain were unaffected because
`esbuild` ships a standalone `esbuild.exe` — a separate process, not a DLL — which ThreatLocker
permits.

Two traps if this is ever diagnosed again:

- The error text blames [npm's optional-dependency bug](https://github.com/npm/cli/issues/4828) and
  tells you to delete `node_modules` and reinstall. **That is a red herring.** The binaries are
  present, correctly versioned, and have clean ACLs with no mark-of-the-web. Reinstalling changes
  nothing.
- Windows Defender is not the cause (Normal mode, no ASR rules, no detections) and Smart App Control
  is off. The only corroborating signal is ThreatLocker's own AMSI provider in the Code Integrity
  event log.

The fix, if the project ever returns to a locked-down machine, is an IT-side ThreatLocker rule
allowing `.node` files under the dev tree's `node_modules`.

## Known issue carried forward

The root `package.json` pins TypeScript `^5.6.3` / vitest `^2.1.5`; the Angular scaffold wants
TypeScript `~6.0.2` / vitest `^4.0.8`. npm nested both rather than reconciling them. Since
`apps/game` compiles the engine's raw `.ts`, **one TypeScript across the monorepo is the right end
state** — align the root versions upward once builds can actually be verified on the new machine.

## Environment note (machine-specific, may not transfer)

On the original machine `nvm-windows` lived at `%APPDATA%\nvm` and owned `C:\Program Files\nodejs`
as a symlink, but a standalone `OpenJS.NodeJS.22` winget/MSI install had replaced that path with a
**real directory**, making nvm inert — `nvm use` silently did nothing and `nvm list` did not show
the running version. The repair (uninstall via winget, delete the leftover directory, `nvm use`)
requires an **elevated** shell; unelevated it fails with MSI `Error 1730` surfacing as winget exit
48/1603, which looks like a file lock but is not. General lesson: if `nvm use` appears to do nothing,
check `(Get-Item 'C:\Program Files\nodejs').LinkType`.
