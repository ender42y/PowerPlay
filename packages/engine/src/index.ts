/**
 * The PowerPlay simulation.
 *
 * A deterministic, framework-free library (ADR-0001): no Angular, no DOM, no
 * I/O, no `Math.random`, no clock reads. Angular renders what this produces and
 * dispatches actions into it; it never computes game state itself.
 */
export * from './types';
export * from './geometry';
export * from './ruleset';
export * from './fixture';
export * from './state';
export * from './production';
export * from './builds';
export * from './cascade';
export * from './tick';
export * from './forecast';
export * from './log';
