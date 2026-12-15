// On-device image operations: background removal (ISNet via ONNX/WASM, bundled
// in the APK so it works offline) and die-cut sticker generation.

import { loadImage } from './assets';
import { bgModelBase } from './bgModel';

let busy: Promise<unknown> = Promise.resolve();

/** Removes the background from an image. Runs fully on the tablet. */
export async function removeBackground(input: Blob, onProgress?: (pct: number) => void): Promise<Blob> {
  // Serialise calls: the model is big, two at once would double the memory.
  const run = busy.then(async () => {
    const { removeBackground: rb } = await import('@imgly/background-removal');
    const publicPath = await bgModelBase((p) => onProgress?.(p));
    return rb(input, {
      publicPath,
      model: 'small',
      output: { format: 'image/png', quality: 1 },
      progress: (key, cur, total) => {
        if (key.startsWith('fetch') && total) onProgress?.(Math.round((cur / total) * 100));
      },
    });
  });
  busy = run.catch(() => undefined);
  return run;
}

/** Trims fully transparent borders so the layer box hugs the subject. */
export function trimTransparent(cv: HTMLCanvasElement, pad = 0, threshold = 8): HTMLCanvasElement {
  return trimWithRect(cv, pad, threshold).canvas;
}

/** Like trimTransparent, but also reports the kept rectangle in source pixels. */
export function trimWithRect(cv: HTMLCanvasElement, pad = 0, threshold = 8) {
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const { width: w, height: h } = cv;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > threshold) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { canvas: cv, rect: { x: 0, y: 0, w, h } };
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(cv, -x0, -y0);
  return { canvas: out, rect: { x: x0, y: y0, w: out.width, h: out.height } };
}

export interface StickerOptions {
  border: number;       // px of white around the cut-out
  color: string;
  shadow: boolean;
  smooth: number;       // rounds the outline (px of blur before thresholding)
}

/** Makes a die-cut sticker: a smooth solid border traced around the alpha edge,
 *  plus an optional soft drop shadow, baked into a new transparent PNG. */
export async function makeSticker(src: Blob, opt: StickerOptions): Promise<Blob> {
  const url = URL.createObjectURL(src);
  try {
    const img = await loadImage(url);
    const b = Math.round(opt.border);
    const shadowPad = opt.shadow ? Math.round(b * 0.8 + 18) : 0;
    const pad = b + Math.round(opt.smooth) + shadowPad + 4;
    const W = img.naturalWidth + pad * 2, H = img.naturalHeight + pad * 2;

    // 1. dilate the alpha mask by drawing the image around a circle of radius b
    const mask = document.createElement('canvas');
    mask.width = W;
    mask.height = H;
    const m = mask.getContext('2d', { willReadFrequently: true })!;
    const steps = Math.max(16, Math.ceil(b * 2.5));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      m.drawImage(img, pad + Math.cos(a) * b, pad + Math.sin(a) * b);
    }
    m.drawImage(img, pad, pad);

    // 2. soften then threshold → rounded, gap-free outline
    if (opt.smooth > 0) {
      const tmp = document.createElement('canvas');
      tmp.width = W;
      tmp.height = H;
      const t = tmp.getContext('2d')!;
      t.filter = `blur(${opt.smooth}px)`;
      t.drawImage(mask, 0, 0);
      m.clearRect(0, 0, W, H);
      m.drawImage(tmp, 0, 0);
    }
    const id = m.getImageData(0, 0, W, H);
    const px = id.data;
    for (let i = 3; i < px.length; i += 4) px[i] = px[i] > 60 ? 255 : 0;
    m.putImageData(id, 0, 0);
    // tint the silhouette to the border colour
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = opt.color;
    m.fillRect(0, 0, W, H);

    // 3. compose: shadow, border, artwork
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const o = out.getContext('2d')!;
    if (opt.shadow) {
      o.save();
      o.shadowColor = 'rgba(40,25,10,0.35)';
      o.shadowBlur = 14 + b * 0.5;
      o.shadowOffsetY = 6 + b * 0.25;
      o.drawImage(mask, 0, 0);
      o.restore();
    } else {
      o.drawImage(mask, 0, 0);
    }
    o.drawImage(img, pad, pad);
    const trimmed = trimTransparent(out, 2);
    return await new Promise<Blob>((r) => trimmed.toBlob((bl) => r(bl!), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Dominant colours of an image (k-means on a thumbnail) — "palette from photo". */
export async function extractPalette(src: string, k = 6): Promise<string[]> {
  const img = await loadImage(src);
  const cv = document.createElement('canvas');
  const s = 64;
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, s, s);
  const d = ctx.getImageData(0, 0, s, s).data;
  const pts: number[][] = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) pts.push([d[i], d[i + 1], d[i + 2]]);
  if (!pts.length) return [];
  let cents = Array.from({ length: k }, (_, i) => pts[Math.floor((i / k) * pts.length)].slice());
  for (let it = 0; it < 10; it++) {
    const sums = cents.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let best = 0, bd = Infinity;
      cents.forEach((c, ci) => {
        const dd = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2;
        if (dd < bd) { bd = dd; best = ci; }
      });
      const sm = sums[best];
      sm[0] += p[0]; sm[1] += p[1]; sm[2] += p[2]; sm[3]++;
    }
    cents = sums.map((sm, i) => (sm[3] ? [sm[0] / sm[3], sm[1] / sm[3], sm[2] / sm[3]] : cents[i]));
  }
  const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  return [...new Set(cents.map(hex))];
}

export function canvasToBlob(cv: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((r) => cv.toBlob((b) => r(b!), type));
}
