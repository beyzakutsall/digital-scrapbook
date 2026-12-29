import { describe, expect, it } from 'vitest';
import { clampCrop, cropRect, photoRect, stampSize, STAMP_ASPECT } from './stampCut';

describe('stamp punch geometry', () => {
  it('sizes stamps by their long side and shape', () => {
    expect(stampSize('square', 600)).toEqual({ w: 600, h: 600 });
    expect(stampSize('portrait', 600)).toEqual({ w: Math.round(600 * STAMP_ASPECT.portrait), h: 600 });
    expect(stampSize('landscape', 600)).toEqual({ w: 600, h: Math.round(600 / STAMP_ASPECT.landscape) });
  });

  it('keeps the picture inside the perforation, wider with a paper border', () => {
    const bare = photoRect(600, 600, { shape: 'square', margin: false });
    const border = photoRect(600, 600, { shape: 'square', margin: true });
    expect(bare.x).toBeGreaterThan(0);
    expect(border.x).toBeGreaterThan(bare.x);
    expect(border.x + border.w).toBeLessThan(600);
  });

  it('crops the largest window of the right shape at zoom 1, centred', () => {
    const r = cropRect(1200, 800, 1, { cx: 0.5, cy: 0.5, zoom: 1 });
    expect(r).toEqual({ x: 200, y: 0, w: 800, h: 800 });
    const z = cropRect(1200, 800, 1, { cx: 0.5, cy: 0.5, zoom: 2 });
    expect(z.w).toBe(400);
    expect(z.x).toBe(400);
  });

  it('never lets the crop leave the photo', () => {
    const c = clampCrop(1200, 800, 1, { cx: 0, cy: 1, zoom: 2 });
    const r = cropRect(1200, 800, 1, c);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y + r.h).toBeLessThanOrEqual(800);
    expect(r.x).toBe(0);
    expect(r.y).toBe(400);
  });
});
