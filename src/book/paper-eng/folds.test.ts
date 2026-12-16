import { describe, expect, it } from 'vitest';
import { bellows, boxPleat, creaseAngle, layerDepths, openness, staged } from './folds';

const dist = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);

describe('box pleat', () => {
  const a = 60, d = 80;

  it('stands as a box with upright walls when the book is open flat', () => {
    const [bl, tl, c, tr, br] = boxPleat(0, Math.PI, a, d);
    expect(bl.x).toBeCloseTo(-a, 9); expect(bl.z).toBeCloseTo(0, 9);
    expect(br.x).toBeCloseTo(a, 9); expect(br.z).toBeCloseTo(0, 9);
    expect(tl.x).toBeCloseTo(-a, 9); expect(tl.z).toBeCloseTo(d, 9);
    expect(tr.x).toBeCloseTo(a, 9); expect(tr.z).toBeCloseTo(d, 9);
    expect(c.x).toBeCloseTo(0, 9); expect(c.z).toBeCloseTo(d, 9);
    expect(creaseAngle(0, Math.PI)).toBeCloseTo(Math.PI, 9);
  });

  it('keeps every panel its own size at any opening (rigid paper)', () => {
    for (const phiL of [Math.PI, 2.6, Math.PI / 2, 1, 0.3, 0.05]) {
      const [bl, tl, c, tr, br] = boxPleat(0, phiL, a, d);
      expect(dist(bl, tl)).toBeCloseTo(d, 9);
      expect(dist(br, tr)).toBeCloseTo(d, 9);
      expect(dist(tl, c)).toBeCloseTo(a, 9);
      expect(dist(tr, c)).toBeCloseTo(a, 9);
      // the walls are glued at distance a along their pages
      expect(Math.hypot(br.x, br.z)).toBeCloseTo(a, 9);
      expect(Math.hypot(bl.x, bl.z)).toBeCloseTo(a, 9);
      expect(Math.atan2(bl.z, bl.x)).toBeCloseTo(phiL, 6);
    }
  });

  it('is half folded at 90° and lies flat when the book closes', () => {
    expect(creaseAngle(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
    const shut = boxPleat(0, 0, a, d);
    for (const p of shut) expect(Math.abs(p.z)).toBeLessThan(1e-9);
  });
});

describe('layers and bellows', () => {
  it('spreads layers out as the book opens', () => {
    expect(layerDepths(5, 100, 1)).toEqual([0, 25, 50, 75, 100]);
    expect(layerDepths(5, 100, 0)).toEqual([0, 0, 0, 0, 0]);
    const half = layerDepths(3, 100, 0.5);
    expect(half[2]).toBeCloseTo(50, 9);
  });

  it('folds the bellows out sideways as the gap closes, never stretching them', () => {
    const open = bellows(0, 100, 4, 30);
    expect(open[1].out).toBeCloseTo(Math.sqrt(30 * 30 - 25 * 25), 9);
    const shut = bellows(0, 10, 4, 30);
    expect(shut[1].out).toBeGreaterThan(open[1].out);
    expect(bellows(0, 200, 4, 30)[1].out).toBe(0);
  });
});

describe('chains of cards', () => {
  it('turns cards one after another, each from 0 to 1', () => {
    expect(staged(0, 0, 4)).toBe(0);
    expect(staged(1, 3, 4)).toBe(1);
    expect(staged(0.2, 3, 4)).toBe(0);
    expect(staged(0.2, 0, 4)).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) expect(staged(1, i, 4)).toBe(1);
  });
  it('reads openness from the page angles', () => {
    expect(openness(0, Math.PI)).toBe(1);
    expect(openness(0, Math.PI / 2)).toBe(0.5);
  });
});
