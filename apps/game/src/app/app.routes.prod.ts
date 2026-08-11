import { Routes } from '@angular/router';

/**
 * Production routes — the Demo, and nothing else.
 *
 * The Bench is absent by construction: there is no import of it anywhere in this
 * module graph, so no Bench chunk is emitted at all. That is stronger than a
 * flag, which would leave the dynamic import in the graph and ship a
 * downloadable chunk regardless (see `app.routes.ts`).
 */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./demo/demo').then((m) => m.Demo),
    title: 'PowerPlay',
  },
  { path: '**', redirectTo: '' },
];
