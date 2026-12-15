// Scissors and tearing for photos/stickers on the page. Cuts follow the path drawn on
// the page (with straight, pinking, wavy or deckle blades); tearing splits a picture in
// two along a ragged line with a white paper core showing on the torn edge.

import { useStore } from '../state/store';
import { uid } from '../model/factory';
import type { ImageLayer } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { loadImage } from './assets';
import { replaceLayerAsset, saveDerived } from './assetOps';
import { rng } from '../ink/draw';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

export type Blade = 'straight' | 'pinking' | 'wavy' | 'deckle';
type V = [number, number];

async function source(l: ImageLayer) {
  const meta = await assetsRepo.get(l.assetId);
  const blob = await assetsRepo.blob(l.assetId, meta?.mime ?? 'image/png');
  if (!meta || !blob) throw new Error('image missing');
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    return { meta, img, W: img.naturalWidth, H: img.naturalHeight };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Page point → pixel of the layer's image. */
function toImage(l: ImageLayer, W: number, H: number, [px, py]: V): V {
  const a = (-l.t.rotation * Math.PI) / 180;
  const dx = px - l.t.x, dy = py - l.t.y;
  let x = (dx * Math.cos(a) - dy * Math.sin(a)) / l.t.scale;
  const y = (dx * Math.sin(a) + dy * Math.cos(a)) / l.t.scale;
  if (l.t.flipX) x = -x;
  return [((x + l.w / 2) / l.w) * W, ((y + l.h / 2) / l.h) * H];
}

/** Evenly spaced points along a polyline. */
function resample(pts: V[], step: number, closed: boolean): V[] {
  const src = closed ? [...pts, pts[0]] : pts;
  const out: V[] = [src[0]];
  let carry = 0;
  for (let i = 1; i < src.length; i++) {
    const [ax, ay] = src[i - 1], [bx, by] = src[i];
    const L = Math.hypot(bx - ax, by - ay);
    let d = step - carry;
    while (d <= L) {
      out.push([ax + ((bx - ax) * d) / L, ay + ((by - ay) * d) / L]);
      d += step;
    }
    carry = L - (d - step);
  }
  return out;
}

/** The blade's edge: offsets along the normal of a closed path. */
function bladeEdge(poly: V[], blade: Blade, size: number, seed: number): V[] {
  if (blade === 'straight') return poly;
  const step = blade === 'pinking' ? size * 0.9 : blade === 'wavy' ? size * 0.6 : size * 0.5;
  const pts = resample(poly, step, true);
  const r = rng(seed);
  return pts.map(([x, y], i) => {
    const [px, py] = pts[(i - 1 + pts.length) % pts.length], [nx, ny] = pts[(i + 1) % pts.length];
    let tx = nx - px, ty = ny - py;
    const L = Math.hypot(tx, ty) || 1;
    tx /= L; ty /= L;
    const off = blade === 'pinking' ? (i % 2 ? size * 0.55 : -size * 0.55)
      : blade === 'wavy' ? Math.sin(i * 0.9) * size * 0.6
        : (r() - 0.5) * size * 0.7;
    return [x - ty * off, y + tx * off];
  });
}

function bounds(poly: V[], W: number, H: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

function clipTo(img: HTMLImageElement, poly: V[], b: { x: number; y: number; w: number; h: number }, after?: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = b.w;
  c.height = b.h;
  const g = c.getContext('2d')!;
  g.translate(-b.x, -b.y);
  g.beginPath();
  poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.save();
  g.clip();
  g.drawImage(img, 0, 0);
  after?.(g);
  g.restore();
  return new Promise<Blob>((res) => c.toBlob((bl) => res(bl!), 'image/png'));
}

/** Cut out the part of the picture inside the drawn loop. */
export async function cutLayer(l: ImageLayer, pagePath: V[], blade: Blade) {
  if (pagePath.length < 6) return;
  const st = useStore.getState();
  st.checkpoint();
  const { meta, img, W, H } = await source(l);
  const pxPerUnit = W / l.w / l.t.scale;
  const poly = bladeEdge(pagePath.map((p) => toImage(l, W, H, p)), blade, 14 * pxPerUnit, l.id.length * 97);
  const b = bounds(poly, W, H);
  if (b.w < 4 || b.h < 4) return;
  const blob = await clipTo(img, poly, b);
  const saved = await saveDerived(meta, blob, '(cut)', 'Cutouts');
  replaceLayerAsset(l, saved, { ...b, srcW: W, srcH: H });
  play('snip', { pitch: 0.9 });
  haptic('success');
  st.notify('Snip! ✂︎ The piece is saved in Cutouts too');
}

/** A ragged line between two points, across the whole picture. */
function tearLine(a: V, b: V, W: number, H: number, seed: number): V[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const ext = Math.hypot(W, H);
  const start: V = [a[0] - ux * ext, a[1] - uy * ext];
  const n = 90;
  const r = rng(seed);
  const amp = ext * 0.012;
  let wander = 0;
  const out: V[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (L + 2 * ext);
    wander = wander * 0.7 + (r() - 0.5) * amp;
    const jag = (r() - 0.5) * amp * 0.6;
    out.push([start[0] + ux * t - uy * (wander + jag), start[1] + uy * t + ux * (wander + jag)]);
  }
  return out;
}

/** Tear the picture in two along the line drawn across it. */
export async function tearLayer(l: ImageLayer, a: V, b: V) {
  const st = useStore.getState();
  const { meta, img, W, H } = await source(l);
  const A = toImage(l, W, H, a), B = toImage(l, W, H, b);
  if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 10) return;
  st.checkpoint();
  const line = tearLine(A, B, W, H, Date.now() & 0xffff);
  const ux = B[0] - A[0], uy = B[1] - A[1];
  const L = Math.hypot(ux, uy);
  const nx = -uy / L, ny = ux / L;              // normal: side 1
  const far = Math.hypot(W, H) * 3;
  const side = (s: number): V[] => [...line, [line[line.length - 1][0] + nx * far * s, line[line.length - 1][1] + ny * far * s], [line[0][0] + nx * far * s, line[0][1] + ny * far * s]];
  const core = (g: CanvasRenderingContext2D) => {
    // the white paper core shows along a torn edge, with fibres
    const wpx = Math.max(3, Math.hypot(W, H) * 0.006);
    g.strokeStyle = 'rgba(255,253,246,0.96)';
    g.lineWidth = wpx * 2;
    g.lineJoin = 'round';
    g.beginPath();
    line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = Math.max(1, wpx * 0.25);
    const r = rng(7);
    for (let i = 0; i < line.length; i += 1) {
      const [x, y] = line[i];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * wpx * 3, y + (r() - 0.5) * wpx * 3);
      g.stroke();
    }
  };
  const p1 = side(1), p2 = side(-1);
  const b1 = bounds(p1, W, H), b2 = bounds(p2, W, H);
  const [blob1, blob2] = await Promise.all([clipTo(img, p1, b1, core), clipTo(img, p2, b2)]);
  const [m1, m2] = await Promise.all([saveDerived(meta, blob1, '(torn)', 'Cutouts'), saveDerived(meta, blob2, '(torn)', 'Cutouts')]);
  // the second piece starts as a copy of the layer, then both are cropped into place
  const copy: ImageLayer = { ...structuredClone(l), id: uid(), name: `${l.name} (torn)` };
  st.mutate((j) => {
    const pg = j.pages[st.pageIndex];
    const i = pg.layers.findIndex((x) => x.id === l.id);
    pg.layers.splice(i + 1, 0, copy);
  }, false);
  replaceLayerAsset(l, m1, { ...b1, srcW: W, srcH: H });
  replaceLayerAsset(copy, m2, { ...b2, srcW: W, srcH: H });
  // pull the halves a little apart
  const a0 = (l.t.rotation * Math.PI) / 180;
  const pnx = (nx * Math.cos(a0) - ny * Math.sin(a0)) * (l.t.flipX ? -1 : 1), pny = nx * Math.sin(a0) + ny * Math.cos(a0);
  const gap = 26;
  const L1 = useStore.getState().findLayer(l.id)!, L2 = useStore.getState().findLayer(copy.id)!;
  st.updateLayer(l.id, { t: { ...L1.t, x: L1.t.x + pnx * gap, y: L1.t.y + pny * gap, rotation: L1.t.rotation + 3 } }, false);
  st.updateLayer(copy.id, { t: { ...L2.t, x: L2.t.x - pnx * gap, y: L2.t.y - pny * gap, rotation: L2.t.rotation - 3 } }, false);
  play('tear');
  haptic('medium');
  st.notify('Torn in two — both pieces are saved in Cutouts');
}
