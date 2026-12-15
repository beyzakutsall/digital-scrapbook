import { describe, expect, it } from 'vitest';
import {
  bladeEdge, cutPathD, holeD, holesClipD, loopToCut, mapPath, pageToUnit, pairs, pointIn, signedArea, simplify,
  tearCoreD, tearSplit, unitToPage, type V,
} from './cutpath';

const box = { w: 400, h: 200, t: { x: 500, y: 300, rotation: 30, scale: 1.5 } };

describe('unit ↔ page', () => {
  it('round-trips through a rotated, scaled, flipped layer', () => {
    for (const flipX of [false, true]) {
      const l = { ...box, t: { ...box.t, flipX } };
      for (const u of [[0, 0], [1, 1], [0.25, 0.8], [-0.2, 1.3]] as V[]) {
        const back = pageToUnit(l, unitToPage(l, u));
        expect(back[0]).toBeCloseTo(u[0], 9);
        expect(back[1]).toBeCloseTo(u[1], 9);
      }
    }
  });
  it('maps the layer centre to (0.5, 0.5)', () => {
    expect(pageToUnit(box, [500, 300])).toEqual([0.5, 0.5]);
  });
});

describe('cut outlines', () => {
  const loop: V[] = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    return unitToPage(box, [0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3]);
  });

  it('stores a drawn loop in unit coordinates', () => {
    const c = loopToCut(box, loop, 'straight', 7);
    const pts = pairs(c.pts);
    expect(pts.length).toBeGreaterThan(20);
    for (const [x, y] of pts) expect(Math.hypot(x - 0.5, y - 0.5)).toBeCloseTo(0.3, 3);
  });

  it('draws pinking teeth on both sides of the line', () => {
    const sq: V[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
    const e = bladeEdge(sq, 'pinking', 14, 1);
    expect(e.length).toBeGreaterThan(20);
    const outside = e.filter(([x, y]) => x < 0 || x > 100 || y < 0 || y > 100).length;
    const inside = e.filter(([x, y]) => x > 0 && x < 100 && y > 0 && y < 100).length;
    expect(outside).toBeGreaterThan(5);
    expect(inside).toBeGreaterThan(5);
  });

  it('builds a valid objectBoundingBox path', () => {
    const d = cutPathD(loopToCut(box, loop, 'wavy', 3), 400, 200);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).not.toMatch(/NaN|Infinity/);
  });

  it('simplifies a dense outline to a handful of handles', () => {
    const dense: V[] = Array.from({ length: 400 }, (_, i) => {
      const a = (i / 400) * Math.PI * 2;
      return [Math.cos(a), Math.sin(a)];
    });
    const s = simplify(dense, 0.01, 40);
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.length).toBeGreaterThanOrEqual(8);
    expect(Math.abs(signedArea(s))).toBeGreaterThan(Math.PI * 0.9);
  });
});

describe('holes', () => {
  it('places a unit shape inside its rectangle, arcs included', () => {
    const d = holeD({ id: 'h', shape: 'circle', x: 0.2, y: 0.4, w: 0.5, h: 0.2 });
    const nums = d.match(/-?\d*\.?\d+/g)!.map(Number);
    // M 0.45 0.4 A 0.25 0.1 0 1 1 ...
    expect(nums.slice(0, 4)).toEqual([0.45, 0.4, 0.25, 0.1]);
    expect(d).toMatch(/^M/);
  });
  it('maps relative commands by scale only', () => {
    expect(mapPath('M1,1 l1,1 H2 v1', 10, 20, 2, 3)).toBe('M 12 23 l 2 3 H 14 v 3');
  });
  it('punches every hole out of an oversize box', () => {
    const d = holesClipD([
      { id: 'a', shape: 'rect', x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
      { id: 'b', shape: 'free', x: 0, y: 0, w: 1, h: 1, pts: [0.6, 0.6, 0.9, 0.6, 0.8, 0.9] },
    ]);
    expect(d.match(/M/g)!.length).toBe(3);
  });
});

describe('tearing', () => {
  it('splits a layer into two halves that both cover their side', () => {
    const l = { w: 300, h: 200, t: { x: 150, y: 100, rotation: 0, scale: 1 } };
    const { one, two, line } = tearSplit(l, [150, -10], [150, 210], 42);
    const p1 = pairs(one), p2 = pairs(two);
    // the line runs top to bottom, so one half holds the left, the other the right
    const left: V = [0.1, 0.5], right: V = [0.9, 0.5];
    expect(pointIn(p1, left) !== pointIn(p2, left)).toBe(true);
    expect(pointIn(p1, right) !== pointIn(p2, right)).toBe(true);
    expect(pointIn(p1, left)).not.toBe(pointIn(p1, right));
    expect(pairs(line).length).toBeGreaterThan(50);
  });
  it('makes a fibrous core band of varying width', () => {
    const { line } = tearSplit({ w: 300, h: 200, t: { x: 150, y: 100, rotation: 0, scale: 1 } }, [0, 100], [300, 100], 9);
    const a = tearCoreD(line, 300, 200, 9), b = tearCoreD(line, 300, 200, 10);
    expect(a.band).toMatch(/^M.*Z$/);
    expect(a.fibres.length).toBeGreaterThan(0);
    expect(a.band).not.toBe(b.band);
  });
});
