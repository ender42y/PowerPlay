import { Routes } from '@angular/router';

/**
 * Development routes, which mount the Bench.
 *
 * The whole file is swapped for `app.routes.prod.ts` in a production build (see
 * `fileReplacements` in angular.json) rather than gating the Bench behind a
 * boolean here. A flag would leave the `import()` below in the production module
 * graph, and the bundler emits a chunk for a dynamic import even after it proves
 * the branch unreachable — so the Bench would still be written to `dist` and be
 * downloadable from a shipped build. Replacing the file means the import never
 * exists to be split out (ROADMAP: "flag-gated out of shipped builds").
 */
export const routes: Routes = [
  {
    path: 'bench',
    loadComponent: () => import('./bench/bench').then((m) => m.Bench),
    title: 'Bench — PowerPlay',
  },
  {
    // The Demo as it will actually ship, reachable in development so it can be
    // worked on. In a production build this is what `''` resolves to.
    path: 'demo',
    loadComponent: () => import('./demo/demo').then((m) => m.Demo),
    title: 'PowerPlay',
  },
  { path: '', pathMatch: 'full', redirectTo: 'bench' },
];
