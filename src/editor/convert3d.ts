// "3D pop-up'a çevir": turns a photo, a cut piece of paper, a drawing or words on the page
// into a 3D model layer in the same place. The layer is pictured (with its cuts, frame and
// filters) by the layer rasterizer, saved as a picture, and the model is built from it —
// a thick card (extrude), a layered V-fold, or (for several pieces) a free scene in depth.

import { useStore } from '../state/store';
import { modelLayer } from '../model/factory';
import type { Layer, ModelGen, SceneItem } from '../model/types';
import { rasterLayer } from '../book/LayerRasterizer';
import { assetsRepo } from '../storage/repo';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

export type ConvertKind = 'extrude' | 'vfold';

async function pictureOf(l: Layer): Promise<{ assetId: string; w: number; h: number }> {
  const scale = Math.min(2, 1600 / Math.max(l.w, l.h));
  const r = await rasterLayer({ ...l, behaviors: undefined }, scale, { urgent: true });
  const blob = await new Promise<Blob | null>((ok) => r.canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('picture failed');
  const id = `p3d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await assetsRepo.put({
    id, name: `${l.name} (3D)`, mime: 'image/png', kind: 'image', w: r.canvas.width, h: r.canvas.height, folder: 'Photos',
    tags: ['3d'], source: 'generated', createdAt: Date.now(),
  }, blob);
  return { assetId: id, w: l.w + 2 * r.pad, h: l.h + 2 * r.pad };
}

/** Replaces one layer with a 3D model of it. */
export async function convertTo3D(l: Layer, kind: ConvertKind) {
  const s = useStore.getState();
  const pic = await pictureOf(l);
  const edge = l.kind === 'shape' ? (l.material?.back ?? '#f3ead8') : '#f7f1e6';
  const gen: ModelGen = kind === 'extrude'
    ? { kind: 'extrude', assetId: pic.assetId, depth: l.kind === 'text' || l.kind === 'ink' ? 10 : 16, edge, aw: pic.w, ah: pic.h }
    : { kind: 'vfold', assetId: pic.assetId, layers: 3, spacing: 40, lean: 0, aw: pic.w, ah: pic.h };
  const m = modelLayer({ gen }, `${l.name} · 3D`, pic.w, pic.h, l.t.x, l.t.y);
  m.t = { ...l.t, flipX: false };
  m.z = Math.max(0, l.lift ?? 0);
  s.mutate((j) => {
    const page = j.pages[s.pageIndex];
    const i = page.layers.findIndex((x) => x.id === l.id);
    if (i >= 0) page.layers.splice(i, 1, m);
    else page.layers.push(m);
  });
  useStore.setState({ selection: [m.id] });
  play('unfold', { volume: 0.5 });
  haptic('light');
}

/** Several selected pieces become one free 3D scene, each at its own depth (front = top layer). */
export async function convertSceneTo3D(layers: Layer[]) {
  const s = useStore.getState();
  if (!layers.length) return;
  const page = s.page();
  const order = (id: string) => page?.layers.findIndex((x) => x.id === id) ?? 0;
  const sorted = [...layers].sort((a, b) => order(a.id) - order(b.id));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const l of sorted) {
    const hw = (l.w * l.t.scale) / 2, hh = (l.h * l.t.scale) / 2;
    minX = Math.min(minX, l.t.x - hw); maxX = Math.max(maxX, l.t.x + hw);
    minY = Math.min(minY, l.t.y - hh); maxY = Math.max(maxY, l.t.y + hh);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const items: SceneItem[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const l = sorted[i];
    const pic = await pictureOf({ ...l, t: { ...l.t, rotation: 0 } });
    items.push({ assetId: pic.assetId, x: l.t.x - cx, y: l.t.y - cy, z: i * 60, w: pic.w * l.t.scale, h: pic.h * l.t.scale, ry: 0 });
  }
  const gen: ModelGen = { kind: 'scene', items };
  const m = modelLayer({ gen }, '3D sahne', Math.round(maxX - minX), Math.round(maxY - minY), cx, cy);
  const ids = new Set(sorted.map((l) => l.id));
  s.mutate((j) => {
    const pg = j.pages[s.pageIndex];
    const at = Math.max(0, ...pg.layers.map((x, i) => (ids.has(x.id) ? i : -1)));
    pg.layers.splice(at + 1, 0, m);
    pg.layers = pg.layers.filter((x) => !ids.has(x.id));
  });
  useStore.setState({ selection: [m.id] });
  play('unfold', { volume: 0.5 });
}
