import { describe, expect, it } from 'vitest';
import { degreesToRadians, distanceLy, offsetFrom } from './geometry';

const HOME = { x: 0, y: 0 };

describe('offsetFrom', () => {
  // ADR-0002: 0 degrees is north (+Y), increasing clockwise.
  it('places a bearing of 0 degrees due north', () => {
    const point = offsetFrom(HOME, degreesToRadians(0), 3);

    expect(point.x).toBeCloseTo(0);
    expect(point.y).toBeCloseTo(3);
  });

  it('places a bearing of 90 degrees due east', () => {
    const point = offsetFrom(HOME, degreesToRadians(90), 3);

    expect(point.x).toBeCloseTo(3);
    expect(point.y).toBeCloseTo(0);
  });

  it('places a bearing of 180 degrees due south', () => {
    const point = offsetFrom(HOME, degreesToRadians(180), 3);

    expect(point.x).toBeCloseTo(0);
    expect(point.y).toBeCloseTo(-3);
  });

  it('offsets from a point other than the origin', () => {
    const point = offsetFrom({ x: 10, y: -4 }, degreesToRadians(90), 2);

    expect(point.x).toBeCloseTo(12);
    expect(point.y).toBeCloseTo(-4);
  });
});

describe('distanceLy', () => {
  it('measures a straight line between two positions', () => {
    expect(distanceLy({ x: 0, y: 0 }, { x: 3, y: 4 })).toBeCloseTo(5);
  });

  it('is zero for a position against itself', () => {
    expect(distanceLy({ x: 2, y: 7 }, { x: 2, y: 7 })).toBe(0);
  });
});
