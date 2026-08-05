import { amountOf } from '../src/state';
import { commodity } from '../src/ruleset';
import type { GameState, Ruleset } from '../src/types';

/**
 * Table rendering for the scripted scenario runner.
 *
 * The Bench is ugly on purpose, and so is this — its only job is to make a
 * fast-forwarded economy readable in a terminal.
 */
export function renderTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const widths = headers.map((header, column) =>
    Math.max(header.length, ...rows.map((row) => (row[column] ?? '').length)),
  );

  const line = (cells: readonly string[]): string =>
    cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join('  ').trimEnd();

  return [line(headers), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)].join(
    '\n',
  );
}

export function round(value: number, places = 1): string {
  return value.toFixed(places);
}

/**
 * Thousands separators, because six-figure Credit totals are the point of these
 * runs. Grouped by hand rather than through `toLocaleString`, so a run reads the
 * same on every machine.
 */
export function credits(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** What every System is producing and holding, at whatever tick the run stopped on. */
export function renderEconomy(state: GameState, ruleset: Ruleset): string {
  const rows = state.systems.flatMap((system) =>
    ruleset.commodities.map((entry) => [
      system.name,
      entry.name,
      round(amountOf(system.production, entry.id), 2),
      round(amountOf(system.stock, entry.id)),
      String(entry.stockCap),
      amountOf(system.stock, entry.id) >= entry.stockCap ? 'at cap' : '',
    ]),
  );

  return renderTable(['System', 'Commodity', 'Prod/tick', 'Stock', 'Cap', ''], rows);
}

/** Every Build's fill plan as it was actually filled, tier by tier. */
export function renderBuilds(state: GameState, ruleset: Ruleset): string {
  const rows = state.builds.flatMap((build) =>
    Object.keys(build.manifest).map((commodityId) => {
      const sourced = build.sourced[commodityId];
      return [
        build.id,
        build.typeId,
        commodity(ruleset, commodityId).name,
        round(sourced?.local ?? 0),
        round(sourced?.network ?? 0),
        round(sourced?.market ?? 0),
        build.completedAtTick === null ? 'in flight' : `done @ ${round(build.completedAtTick)}`,
      ];
    }),
  );

  return renderTable(
    ['Build', 'Type', 'Commodity', 'Local', 'Network', 'Market', 'Status'],
    rows,
  );
}
