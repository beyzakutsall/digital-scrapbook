import { describe, expect, it } from 'vitest';
import { findHolder, followAttached, pinnedTo } from './attach';
import type { ImageLayer, Layer, ShapeLayer } from '../model/types';

const paper = (id: string, x: number, y: number, w = 400, h = 300, rotation = 0): ShapeLayer => ({
  id, name: id, kind: 'shape', shape: 'rect', fill: '#fff', stroke: 'none', strokeWidth: 0, radius: 0, seed: 1,
  w, h, t: { x, y, rotation, scale: 1 }, opacity: 1, blend: 'normal',
});
const clip = (id: string, x: number, y: number, attachTo?: string): ImageLayer => ({
  id, name: id, kind: 'image', assetId: 'fx-clip', fastener: 'clip', w: 40, h: 110,
  t: { x, y, rotation: 10, scale: 1 }, opacity: 1, blend: 'normal', attachTo,
});

describe('attached fasteners', () => {
  it('follow a paper that moves', () => {
    const layers: Layer[] = [paper('p', 500, 500), clip('c', 520, 360, 'p')];
    const f = followAttached(layers, 'p', layers[0].t, { ...layers[0].t, x: 600, y: 450 });
    expect(f.c).toMatchObject({ x: 620, y: 310, rotation: 10 });
  });

  it('turn with a paper that turns, keeping their grip point', () => {
    const layers: Layer[] = [paper('p', 0, 0), clip('c', 100, 0, 'p')];
    const f = followAttached(layers, 'p', layers[0].t, { ...layers[0].t, rotation: 90 });
    expect(f.c.x).toBeCloseTo(0, 9);
    expect(f.c.y).toBeCloseTo(100, 9);
    expect(f.c.rotation).toBe(100);
    expect(f.c.scale).toBe(1);
  });

  it('stay put when nothing changed, and skip layers moved by the same gesture', () => {
    const layers: Layer[] = [paper('p', 0, 0), clip('c', 100, 0, 'p')];
    expect(followAttached(layers, 'p', layers[0].t, { ...layers[0].t })).toEqual({});
    expect(followAttached(layers, 'p', layers[0].t, { ...layers[0].t, x: 5 }, new Set(['c']))).toEqual({});
  });

  it('grip the topmost paper under them, not one above them', () => {
    const layers: Layer[] = [paper('under', 500, 500), paper('note', 520, 480, 200, 200, 20), clip('c', 560, 420), paper('above', 560, 420)];
    expect(findHolder(layers, 'c')?.id).toBe('note');
    expect(findHolder([paper('far', 0, 0, 10, 10), clip('c', 500, 500)], 'c')).toBeNull();
    // tape and writing lying on the paper are not what the clip grips
    const tapeOnNote = { ...paper('tape', 560, 420, 300, 80), shape: 'tape' as const };
    expect(findHolder([paper('note', 560, 420), tapeOnNote, clip('c', 560, 420)], 'c')?.id).toBe('note');
  });

  it('lists what is pinned to a set of layers', () => {
    const layers: Layer[] = [paper('p', 0, 0), clip('a', 1, 1, 'p'), clip('b', 2, 2, 'q'), clip('c', 3, 3, 'p')];
    expect(pinnedTo(layers, ['p'])).toEqual(['a', 'c']);
    expect(pinnedTo(layers, ['p', 'a'])).toEqual(['c']);
  });
});
