/**
 * Galactic geometry.
 *
 * ADR-0002 fixes the convention: bearing 0 is north (+Y) and increases
 * clockwise, matching how a player reads the star map. That makes the offset
 * `x = d * sin(theta)`, `y = d * cos(theta)` — note the swap against the usual
 * maths convention. Every bearing calculation goes through `offsetFrom` so that
 * swap exists in exactly one place.
 */
export interface Position {
  readonly x: number;
  readonly y: number;
}

/** Angles are radians at the call site; degrees only ever enter through here. */
export function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** The position `distance` light years from `origin` along `bearing` radians. */
export function offsetFrom(origin: Position, bearing: number, distance: number): Position {
  return {
    x: origin.x + distance * Math.sin(bearing),
    y: origin.y + distance * Math.cos(bearing),
  };
}

/** Straight-line separation in light years. */
export function distanceLy(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
