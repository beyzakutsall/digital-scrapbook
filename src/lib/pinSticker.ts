// Pins into stickers. A pin of scrapbook elements usually comes either as a PNG that is
// already cut out, or as a sheet of many little things on a plain background. This
// takes the background away (a flood fill for plain ones, the on-device model for
// photos), splits a sheet into its separate pieces, and saves each one as a sticker.

import type { AssetMeta } from '../model/types';
import { uid } from '../model/factory';
import { assetsRepo } from '../storage/repo';
import { loadImage } from './assets';
import { makeSticker, removeBackground, trimWithRect } from './imageOps';
import { bumpAssets } from './assetOps';

export type BgKind = 'alpha' | 'flat' | 'photo';

const MAX = 2400;

async function toCanvas(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What sort of background a picture has: none, one plain colour, or a real scene. */
export function backgroundKind(d: ImageData): { kind: BgKind; bg: [number, number, number] } {
  const { width: W, height: H, data } = d;
  let clear = 0, n = 0;
  const ring: number[][] = [];
  const take = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    n++;
    if (data[o + 3] < 200) clear++;
    else ring.push([data[o], data[o + 1], data[o + 2]]);
  };
  const step = Math.max(1, Math.floor(Math.min(W, H) / 200));
  for (let x = 0; x < W; x += step) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y += step) { take(0, y); take(W - 1, y); }
  if (clear / n > 0.5) return { kind: 'alpha', bg: [255, 255, 255] };
  // the most common edge colour, and how many edge pixels are close to it
  const med = [0, 1, 2].map((c) => ring.map((p) => p[c]).sort((a, b) => a - b)[ring.length >> 1] ?? 255) as [number, number, number];
  const near = ring.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) < 36).length;
  return { kind: near / Math.max(1, ring.length) > 0.82 ? 'flat' : 'photo', bg: med };
}

/** Clears a plain background reached from the edges, softening the boundary. */
export function clearFlat(d: ImageData, bg: [number, number, number], tol = 40) {
  const { width: W, height: H, data } = d;
  const dist = (o: number) => Math.abs(data[o] - bg[0]) + Math.abs(data[o + 1] - bg[1]) + Math.abs(data[o + 2] - bg[2]);
  const seen = new Uint8Array(W * H);
  const stack: number[] = [];
  const push = (i: number) => { if (!seen[i]) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  const bgMask = new Uint8Array(W * H);
  while (stack.length) {
    const i = stack.pop()!;
    const o = i * 4;
    if (data[o + 3] < 20 || dist(o) < tol) {
      bgMask[i] = 1;
      const x = i % W, y = (i / W) | 0;
      if (x > 0) push(i - 1);
      if (x < W - 1) push(i + 1);
      if (y > 0) push(i - W);
      if (y < H - 1) push(i + W);
    }
  }
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    if (bgMask[i]) { data[o + 3] = 0; continue; }
    // pixels on the boundary that are still close to the background fade out (anti-aliasing)
    const x = i % W, y = (i / W) | 0;
    const edge = (x > 0 && bgMask[i - 1]) || (x < W - 1 && bgMask[i + 1]) || (y > 0 && bgMask[i - W]) || (y < H - 1 && bgMask[i + W]);
    if (edge) {
      const a = Math.min(1, Math.max(0, (dist(o) - tol * 0.5) / (tol * 1.8)));
      if (a < 1) {
        // take the background colour back out of the blended pixel
        for (let c = 0; c < 3; c++) data[o + c] = Math.max(0, Math.min(255, Math.round((data[o + c] - bg[c] * (1 - a)) / Math.max(0.2, a))));
        data[o + 3] = Math.round(data[o + 3] * a);
      }
    }
  }
}

export interface Piece { x: number; y: number; w: number; h: number; label: number }

/**
 * Separate things on a cleared sheet: opaque areas that touch (after closing small gaps)
 * belong to one piece. Works on a small copy of the mask; returns boxes in full pixels.
 */
export function findPieces(d: ImageData, gap = 0.012): { pieces: Piece[]; labels: Int32Array; lw: number; lh: number; k: number } {
  const { width: W, height: H, data } = d;
  const k = Math.min(1, 500 / Math.max(W, H));
  const lw = Math.max(1, Math.round(W * k)), lh = Math.max(1, Math.round(H * k));
  const solid = new Uint8Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const sx = Math.min(W - 1, Math.floor(x / k)), sy = Math.min(H - 1, Math.floor(y / k));
    if (data[(sy * W + sx) * 4 + 3] > 40) solid[y * lw + x] = 1;
  }
  // close little gaps so a flower and its stem stay one piece
  const r = Math.max(1, Math.round(Math.max(lw, lh) * gap));
  const grown = new Uint8Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    if (!solid[y * lw + x]) continue;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < lw && yy < lh && dx * dx + dy * dy <= r * r) grown[yy * lw + xx] = 1;
    }
  }
  const labels = new Int32Array(lw * lh).fill(-1);
  const pieces: Piece[] = [];
  const minArea = lw * lh * 0.0008;
  for (let i = 0; i < lw * lh; i++) {
    if (!grown[i] || labels[i] >= 0) continue;
    const id = pieces.length;
    let x0 = lw, y0 = lh, x1 = 0, y1 = 0, area = 0;
    const st = [i];
    labels[i] = id;
    while (st.length) {
      const j = st.pop()!;
      const x = j % lw, y = (j / lw) | 0;
      if (solid[j]) { area++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      for (const n of [j - 1, j + 1, j - lw, j + lw]) {
        if (n < 0 || n >= lw * lh || labels[n] >= 0 || !grown[n]) continue;
        if ((n === j - 1 && x === 0) || (n === j + 1 && x === lw - 1)) continue;
        labels[n] = id;
        st.push(n);
      }
    }
    pieces.push({ x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k, label: area >= minArea ? id : -1 });
  }
  return { pieces: pieces.filter((p) => p.label >= 0 && p.w > 16 && p.h > 16), labels, lw, lh, k };
}

export interface PinOptions {
  /** Split a sheet of many things into separate stickers. */
  split: boolean;
  /** A white die-cut edge round each piece. */
  edge: boolean;
}

async function save(c: HTMLCanvasElement, name: string, folder: string, edge: boolean): Promise<AssetMeta> {
  let blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'));
  if (edge) {
    const s = Math.max(c.width, c.height) / 800;
    blob = await makeSticker(blob, { border: 12 * s, color: '#ffffff', shadow: false, smooth: 3 * s });
  }
  const url = URL.createObjectURL(blob);
  const img = await loadImage(url);
  URL.revokeObjectURL(url);
  const meta: AssetMeta = {
    id: uid(), name, mime: 'image/png', kind: 'image', w: img.naturalWidth, h: img.naturalHeight, folder,
    tags: ['pin-sticker'], source: 'pinterest', createdAt: Date.now(),
  };
  await assetsRepo.put(meta, blob);
  return meta;
}

/** Makes stickers out of a picture already in the inventory. Returns the new ones. */
export async function pinToStickers(meta: AssetMeta, opt: PinOptions, onStep?: (msg: string) => void): Promise<AssetMeta[]> {
  const src = await assetsRepo.blob(meta.id, meta.mime);
  if (!src) throw new Error('resim bulunamadı');
  let cv = await toCanvas(src);
  let g = cv.getContext('2d', { willReadFrequently: true })!;
  let d = g.getImageData(0, 0, cv.width, cv.height);
  const { kind, bg } = backgroundKind(d);
  if (kind === 'flat') {
    onStep?.('Düz arka plan siliniyor…');
    clearFlat(d, bg);
    g.putImageData(d, 0, 0);
  } else if (kind === 'photo') {
    onStep?.('Arka plan siliniyor…');
    const raw = await removeBackground(src, (p) => onStep?.(`Kesme modeli yükleniyor… ${p}%`));
    cv = await toCanvas(raw);
    g = cv.getContext('2d', { willReadFrequently: true })!;
    d = g.getImageData(0, 0, cv.width, cv.height);
  }
  const base = meta.name.replace(/\s*\(.*\)$/, '').slice(0, 40) || 'Pin';
  const out: AssetMeta[] = [];
  const found = opt.split ? findPieces(d) : null;
  if (found && found.pieces.length > 1) {
    onStep?.(`${found.pieces.length} parça ayrılıyor…`);
    const { labels, lw, lh, k } = found;
    let n = 0;
    for (const p of found.pieces.slice(0, 40)) {
      const pad = 4;
      const x = Math.max(0, Math.floor(p.x - pad)), y = Math.max(0, Math.floor(p.y - pad));
      const w = Math.min(cv.width - x, Math.ceil(p.w + 2 * pad)), h = Math.min(cv.height - y, Math.ceil(p.h + 2 * pad));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cg = c.getContext('2d', { willReadFrequently: true })!;
      cg.drawImage(cv, x, y, w, h, 0, 0, w, h);
      // keep only this piece where a neighbour reaches into the box
      const pd = cg.getImageData(0, 0, w, h);
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const lx = Math.min(lw - 1, Math.floor((x + xx) * k)), ly = Math.min(lh - 1, Math.floor((y + yy) * k));
        const l = labels[ly * lw + lx];
        if (l >= 0 && l !== p.label) pd.data[(yy * w + xx) * 4 + 3] = 0;
      }
      cg.putImageData(pd, 0, 0);
      const { canvas } = trimWithRect(c, 2, 12);
      out.push(await save(canvas, `${base} · ${++n}`, 'Stickers', opt.edge));
    }
  } else {
    const { canvas } = trimWithRect(cv, 2, 12);
    out.push(await save(canvas, `${base} (sticker)`, 'Stickers', opt.edge));
  }
  bumpAssets();
  return out;
}

/** After a pin arrives: make stickers of it if the settings say so (quietly on failure). */
export async function stickersFromPin(meta: AssetMeta, settings: { pinStickers: 'off' | 'cut' | 'sticker'; pinSplit: boolean }, onStep?: (msg: string) => void) {
  if (settings.pinStickers === 'off') return [];
  try {
    return await pinToStickers(meta, { split: settings.pinSplit, edge: settings.pinStickers === 'sticker' }, onStep);
  } catch (e) {
    console.warn('pin stickers', e);
    return [];
  }
}
