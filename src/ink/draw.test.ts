import { describe, expect, it } from 'vitest';
import { rng, strokesNear } from './draw';
import type { Stroke } from '../model/types';

const st = (id: string, pts: number[], size = 4): Stroke => ({ id, pen: 'gel', color: '#000', size, opacity: 1, pts, seed: 1 });

describe('eraser hit-test', () => {
  const a = st('a', [0, 0, 0.5, 100, 0, 0.5]);
  const b = st('b', [0, 50, 0.5, 100, 50, 0.5]);
  it('finds a stroke passing under the eraser', () => {
    expect(strokesNear([a, b], 50, 3, 2)).toEqual(['a']);
  });
  it('counts the stroke width', () => {
    expect(strokesNear([st('w', [0, 0, 0.5, 100, 0, 0.5], 20)], 50, 11, 2)).toEqual(['w']);
  });
  it('handles a single dot', () => {
    expect(strokesNear([st('d', [10, 10, 0.5])], 11, 10, 1)).toEqual(['d']);
  });
});

describe('seeded random', () => {
  it('is repeatable', () => {
    const r1 = rng(42), r2 = rng(42);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
});
