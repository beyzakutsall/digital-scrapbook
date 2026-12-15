import { describe, expect, it } from 'vitest';
import { angleForEdgeX, curlPoint, profile } from './curl';

const W = 600;

describe('page curl', () => {
  it('lies flat on the right at a = 0', () => {
    const [x, z] = curlPoint({ a: 0, bend: 0.9, twist: 0 }, 1, 0, W);
    expect(x).toBeCloseTo(W, 5);
    expect(z).toBeCloseTo(0, 5);
  });

  it('lies flat on the left at a = π', () => {
    const [x, z] = curlPoint({ a: Math.PI, bend: 0.9, twist: 0 }, 1, 0, W);
    expect(x).toBeCloseTo(-W, 3);
    expect(Math.abs(z)).toBeLessThan(1e-6 * W + 1e-3);
  });

  it('keeps the paper length (no stretching) mid-turn', () => {
    const p = { a: 1.3, bend: 0.9, twist: 0.6 };
    let len = 0;
    let prev = curlPoint(p, 0, 0.3, W);
    for (let i = 1; i <= 200; i++) {
      const q = curlPoint(p, i / 200, 0.3, W);
      len += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      prev = q;
    }
    expect(len).toBeCloseTo(W, 0);
  });

  it('the free edge trails the spine while in the air', () => {
    const a = 0.6;
    const [, z] = curlPoint({ a, bend: 0.9, twist: 0 }, 1, 0, W);
    expect(z).toBeLessThan(W * Math.sin(a)); // lower than a stiff board would be
  });

  it('finds the turn angle for a finger position', () => {
    for (const target of [W * 0.8, 0, -W * 0.6]) {
      const a = angleForEdgeX(target, W, 0.9);
      const [x] = curlPoint({ a, bend: 0.9, twist: 0 }, 1, 0, W);
      expect(x).toBeCloseTo(target, 0);
    }
  });
});

describe('silhouettes', () => {
  it('stay within 0..1 and are continuous', () => {
    for (const s of ['vase', 'heart', 'round', 'tall', 'bowl'] as const) {
      let prev = profile(s, 0);
      for (let i = 1; i <= 100; i++) {
        const v = profile(s, i / 100);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(Math.abs(v - prev)).toBeLessThan(0.15);
        prev = v;
      }
    }
  });
});
