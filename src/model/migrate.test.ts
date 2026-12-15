import { describe, expect, it } from 'vitest';
import { migrate, SCHEMA } from './migrate';
import type { ImageLayer, Journal, Layer } from './types';

const img = (id: string, assetId: string): ImageLayer => ({
  id, name: id, kind: 'image', assetId, w: 100, h: 80, t: { x: 50, y: 40, rotation: 5, scale: 1 }, opacity: 1, blend: 'normal',
  shadow: { x: 2, y: 3, blur: 6, color: 'rgba(0,0,0,.3)' },
});

const journal = (schema: number | undefined, layers: Layer[]): Journal => ({
  id: 'j', title: 'Old', schema, pageW: 1000, pageH: 1400,
  cover: { material: 'linen', color: '#ccc', title: 'Old', titleFont: 'Caveat', titleColor: '#333' },
  pages: [{ id: 'p', paper: { texture: 'plain', color: '#fff', edge: 'clean', seed: 1 }, layers }],
  createdAt: 1, updatedAt: 2,
});

describe('migrate', () => {
  it('brings a v1 journal to the current schema with layout and binding', () => {
    const j = migrate(journal(undefined, []));
    expect(j.schema).toBe(SCHEMA);
    expect(j.layout).toBe('single');
    expect(j.binding).toBe('stitched');
  });

  it('keeps every old layer exactly as it was, apart from naming fasteners', () => {
    const photo = img('a', 'asset-123');
    const before = journal(2, [photo, { ...img('g', 'x'), kind: 'group', children: [img('c', 'fx-clip')] } as unknown as Layer]);
    const j = migrate(structuredClone(before));
    expect(j.pages[0].layers[0]).toEqual(photo);
    const kid = (j.pages[0].layers[1] as unknown as { children: ImageLayer[] }).children[0];
    expect(kid.fastener).toBe('clip');
    expect({ ...kid, fastener: undefined }).toEqual({ ...img('c', 'fx-clip'), fastener: undefined });
    // nothing new appears on old layers
    for (const k of ['lift', 'mount', 'material', 'cut', 'holes', 'attachTo'] as const) expect(j.pages[0].layers[0][k]).toBeUndefined();
  });

  it('is idempotent and leaves current journals alone', () => {
    const j = migrate(journal(1, [img('a', 'fx-binder')]));
    expect(migrate(j)).toBe(j);
    expect((j.pages[0].layers[0] as ImageLayer).fastener).toBe('binder');
  });

  it('does not invent a fastener for ordinary asset ids', () => {
    const j = migrate(journal(2, [img('a', 'fx-12-abc'), img('b', 'photo-fx-clip')]));
    expect((j.pages[0].layers[0] as ImageLayer).fastener).toBeUndefined();
    expect((j.pages[0].layers[1] as ImageLayer).fastener).toBeUndefined();
  });
});
