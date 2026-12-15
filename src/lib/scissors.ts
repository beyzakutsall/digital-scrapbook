// Scissors, craft knife and tearing for anything on the page: photos, paper, stickers,
// writing, drawings. Nothing is baked: each cut is an outline stored on the layer, so it
// can be reshaped later and one undo takes it back. Photos can be flattened on request.

import { useStore } from '../state/store';
import { cloneLayer, uid } from '../model/factory';
import type { Blade, CutPath, ImageLayer, Layer, LayerHole } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { loadImage } from './assets';
import { replaceLayerAsset, saveDerived } from './assetOps';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';
import { bladeEdge, bounds, loopToCut, pairs, tearCoreD, tearSplit, type V } from './cutpath';
import { tr } from '../i18n/tr';

export type { Blade };

const addKeep = (l: Layer, c: CutPath): Layer['cut'] => ({ keep: [...(l.cut?.keep ?? []), c], tears: l.cut?.tears });

/** Scissors: keep what is inside the loop. */
export function scissorCut(l: Layer, pagePath: V[], blade: Blade) {
  if (pagePath.length < 6) return;
  const st = useStore.getState();
  const c = loopToCut(l, pagePath, blade, Math.floor(Math.random() * 1e9));
  if (pairs(c.pts).length < 3) return;
  st.updateLayer(l.id, { cut: addKeep(l, c) } as Partial<Layer>);
  play('snip', { pitch: 0.9 });
  haptic('success');
  st.notify(tr.cut.done);
}

/** Craft knife: the loop comes out as a new piece and leaves a window behind. */
export function knifeCut(l: Layer, pagePath: V[]) {
  if (pagePath.length < 6) return;
  const st = useStore.getState();
  const c = loopToCut(l, pagePath, 'straight', Math.floor(Math.random() * 1e9));
  const pts = pairs(c.pts);
  if (pts.length < 3) return;
  const b = bounds(pts);
  const hole: LayerHole = { id: uid(), shape: 'free', x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0, pts: c.pts };
  const piece = cloneLayer(l);
  piece.name = `${l.name} ${tr.cut.pieceSuffix}`;
  piece.cut = addKeep(l, c);
  piece.lift = Math.max(l.lift ?? 0, 6);
  piece.attachTo = undefined;
  // nudge the piece out of its window so you can see both
  piece.t = { ...piece.t, x: piece.t.x + 24, y: piece.t.y - 18, rotation: piece.t.rotation + 4 };
  st.mutate((j) => {
    const layers = j.pages[st.pageIndex].layers;
    const i = layers.findIndex((x) => x.id === l.id);
    if (i < 0) return;
    layers[i] = { ...layers[i], holes: [...(layers[i].holes ?? []), hole] } as Layer;
    layers.splice(i + 1, 0, piece);
  });
  st.select([piece.id]);
  play('snip', { pitch: 1.15 });
  haptic('success');
  st.notify(tr.cut.knifeDone);
}

/** Tear in two along the line drawn across it: two pieces with a white paper core on the torn edge. */
export function tearAny(l: Layer, a: V, b: V) {
  const st = useStore.getState();
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 10) return;
  const seed = Math.floor(Math.random() * 1e9);
  const { one, two, line, normal } = tearSplit(l, a, b, seed);
  const copy = cloneLayer(l);
  copy.name = `${l.name} ${tr.cut.tornSuffix}`;
  copy.attachTo = undefined;
  const tears = l.cut?.tears ?? [];
  const keep = l.cut?.keep ?? [];
  // the side that tore towards you shows a broad core; the other only a sliver
  const first: Layer['cut'] = { keep: [...keep, { pts: one, blade: 'straight', seed }], tears: [...tears, { pts: line, seed, core: 1 }] };
  const second: Layer['cut'] = { keep: [...keep, { pts: two, blade: 'straight', seed: seed + 1 }], tears: [...tears, { pts: line, seed: seed + 1, core: 0.4 }] };
  // pull the halves a little apart, along the tear's normal in page space
  const k = l.t.flipX ? -1 : 1;
  const [nx, ny] = [normal[0] * k, normal[1]];
  const ang = (l.t.rotation * Math.PI) / 180;
  const pnx = nx * Math.cos(ang) - ny * Math.sin(ang), pny = nx * Math.sin(ang) + ny * Math.cos(ang);
  const gap = 22;
  st.mutate((j) => {
    const layers = j.pages[st.pageIndex].layers;
    const i = layers.findIndex((x) => x.id === l.id);
    if (i < 0) return;
    const cur = layers[i];
    layers[i] = { ...cur, cut: first, t: { ...cur.t, x: cur.t.x + pnx * gap, y: cur.t.y + pny * gap, rotation: cur.t.rotation + 2.5 } } as Layer;
    layers.splice(i + 1, 0, { ...copy, cut: second, t: { ...cur.t, x: cur.t.x - pnx * gap, y: cur.t.y - pny * gap, rotation: cur.t.rotation - 2.5 } } as Layer);
  });
  play('tear');
  haptic('medium');
  st.notify(tr.cut.tearDone);
}

/** Removes the last cut (or every cut) from a layer: the original comes back whole. */
export function uncut(l: Layer, all = false) {
  const keep = all ? [] : (l.cut?.keep ?? []).slice(0, -1);
  useStore.getState().updateLayer(l.id, { cut: keep.length || (!all && l.cut?.tears?.length) ? { keep, tears: all ? undefined : l.cut?.tears } : undefined } as Partial<Layer>);
}

async function source(l: ImageLayer) {
  const meta = await assetsRepo.get(l.assetId);
  const blob = await assetsRepo.blob(l.assetId, meta?.mime ?? 'image/png');
  if (!meta || !blob) throw new Error(tr.cut.missingImage);
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    return { meta, img, W: img.naturalWidth, H: img.naturalHeight };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Bakes a photo's cuts, windows and torn edges into a new picture (saved in Cutouts). */
export async function flattenCut(l: ImageLayer) {
  if (!l.cut && !l.holes?.length) return;
  const st = useStore.getState();
  const { meta, img, W, H } = await source(l);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.save();
  const toPx = (pts: number[]): V[] => pairs(pts).map(([x, y]) => [x * W, y * H]);
  const px = W / l.w;
  for (const k of l.cut?.keep ?? []) {
    const poly = bladeEdge(toPx(k.pts), k.blade, 14 * px, k.seed);
    g.beginPath();
    poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.clip();
  }
  g.drawImage(img, 0, 0);
  for (const t of l.cut?.tears ?? []) {
    const core = tearCoreD(t.pts, W, H, t.seed, t.core ?? 1);
    g.fillStyle = l.material?.back ?? 'rgba(255,253,246,0.96)';
    g.fill(new Path2D(core.band));
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = Math.max(1, W * 0.0015);
    g.stroke(new Path2D(core.fibres));
  }
  g.restore();
  g.globalCompositeOperation = 'destination-out';
  for (const h of l.holes ?? []) {
    const pts = h.pts?.length ? toPx(h.pts) : ([[h.x, h.y], [h.x + h.w, h.y], [h.x + h.w, h.y + h.h], [h.x, h.y + h.h]] as V[]).map(([x, y]): V => [x * W, y * H]);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  }
  // crop to what is left
  const all = (l.cut?.keep ?? []).flatMap((k) => toPx(k.pts));
  const bb = all.length ? bounds(all) : { x0: 0, y0: 0, x1: W, y1: H };
  const x = Math.max(0, Math.floor(bb.x0)), y = Math.max(0, Math.floor(bb.y0));
  const w = Math.max(1, Math.min(W, Math.ceil(bb.x1)) - x), h = Math.max(1, Math.min(H, Math.ceil(bb.y1)) - y);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.drawImage(c, -x, -y);
  const blob = await new Promise<Blob>((res) => out.toBlob((bl) => res(bl!), 'image/png'));
  const saved = await saveDerived(meta, blob, tr.cut.cutSuffix, 'Cutouts');
  st.checkpoint();
  st.updateLayer(l.id, { cut: undefined, holes: undefined } as Partial<ImageLayer>, false);
  replaceLayerAsset({ ...l, cut: undefined, holes: undefined }, saved, { x, y, w, h, srcW: W, srcH: H });
  st.notify(tr.cut.flattened);
}
