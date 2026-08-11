# Game

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.1.3.

## Development server

From the repo root:

```bash
npm start
```

Or from this directory (`apps/game`):

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files — including changes to `packages/engine`, whose TypeScript source is consumed directly through the workspace symlink (ADR-0001).

Two screens live here:

| Route | What it is |
|---|---|
| `/bench` | The Phase 0a Bench — time-warp, fixture loader, raw state. Dev-only, ugly on purpose, and **absent from production builds by construction**. |
| `/demo` | The Phase 0b Demo — real wall-clock time, persistence, export save. This is what a production build serves at `/`. See [docs/phase-0b-demo.md](../../docs/phase-0b-demo.md). |

The Demo runs on real time and has no way to skip it, which is deliberate: the wait is the thing being measured. Use the Bench when you need to see an outcome now.

> **`ng serve` only works from `apps/game`.** `angular.json` lives here, not at the repo root, so
> running `ng` commands from the root fails with *"This command is not available when running the
> Angular CLI outside a workspace."* That is the expected layout, not a broken install — use
> `npm start` / `npm run build` from the root, which delegate into this workspace.
>
> On Windows, run `ng` from **PowerShell**. The global `ng` shim is mangled under Git Bash and fails
> with `node/bin/node: line 1: This: command not found`.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

(Or `npm run build` from the repo root, which builds every workspace that defines a build script.)

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
