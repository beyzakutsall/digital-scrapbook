// Postage stamps from your own photos: the picture inside a paper border, the edge
// perforated with little round bites, a value in the corner and, if wanted, a postmark
// struck across one corner. Used by the stamp punch (live in its window, and once more
// at full size when the punch comes down).

export type StampShape = 'square' | 'portrait' | 'landscape' | 'round';

export interface StampOpts {
  shape: StampShape;
  /** A white paper border between the perforation and the picture. */
  margin: boolean;
  /** A thin line around the picture. */
  frame: boolean;
  /** Printed value, e.g. "25 kr" ('' = none). */
  value: string;
  /** Text in the postmark ('' = no postmark). */
  postmark: string;
  ink: string;
  paper: string;
  seed: number;
}

/** Which part of the photo is used: centre in image fractions, zoom ≥ 1 (1 = as much as fits). */
export interface Crop { cx: number; cy: number; zoom: number }

export const STAMP_ASPECT: Record<StampShape, number> = { square: 1, portrait: 0.8, landscape: 1.25, round: 1 };

export function stampSize(shape: StampShape, long: number) {
  const a = STAMP_ASPECT[shape];
  return a >= 1 ? { w: long, h: Math.round(long / a) } : { w: Math.round(long * a), h: long };
}

function perforation(W: number, H: number, shape: StampShape) {
  const m = Math.min(W, H);
  const p = m / 12.5;                      // hole spacing
  const r = p * 0.34;                      // hole radius
  return { p, r, m, round: shape === 'round' };
}

/** The picture's place inside a stamp of W × H pixels. */
export function photoRect(W: number, H: number, o: Pick<StampOpts, 'shape' | 'margin'>) {
  const { r, m } = perforation(W, H, o.shape);
  const inset = o.margin ? Math.max(r * 2.1, m * 0.085) : r * 1.05;
  return { x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset };
}

function rand(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** The crop rectangle (image pixels) for a picture area of aspect `aspect`. */
export function cropRect(iw: number, ih: number, aspect: number, c: Crop) {
  const cw0 = Math.min(iw, ih * aspect), ch0 = cw0 / aspect;
  const cw = cw0 / Math.max(1, c.zoom), ch = ch0 / Math.max(1, c.zoom);
  const cx = Math.min(iw - cw / 2, Math.max(cw / 2, c.cx * iw));
  const cy = Math.min(ih - ch / 2, Math.max(ch / 2, c.cy * ih));
  return { x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch };
}

/** Keeps a crop centre where the crop still lies inside the photo. */
export function clampCrop(iw: number, ih: number, aspect: number, c: Crop): Crop {
  const r = cropRect(iw, ih, aspect, c);
  return { ...c, cx: (r.x + r.w / 2) / iw, cy: (r.y + r.h / 2) / ih };
}

type Img = CanvasImageSource & { naturalWidth?: number; width: number; height: number };
const dims = (img: Img) => ({ w: (img as HTMLImageElement).naturalWidth || img.width, h: (img as HTMLImageElement).naturalHeight || img.height });

/** Draws the finished stamp (transparent outside its perforated edge) into `g` at 0,0. */
export function drawStamp(g: CanvasRenderingContext2D, img: Img | null, crop: Crop, o: StampOpts, W: number, H: number) {
  const { p, r, m, round } = perforation(W, H, o.shape);
  const rnd = rand(o.seed);
  g.save();
  g.clearRect(0, 0, W, H);
  const outline = new Path2D();
  if (round) outline.arc(W / 2, H / 2, m / 2 - r * 0.2, 0, Math.PI * 2);
  else outline.rect(0, 0, W, H);
  // paper
  g.fillStyle = o.paper;
  g.fill(outline);
  g.save();
  g.clip(outline);
  for (let i = 0; i < (W * H) / 160; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,100,80,0.06)';
    g.fillRect(rnd() * W, rnd() * H, 1 + rnd(), 1 + rnd());
  }
  // the picture
  const pr = photoRect(W, H, o);
  const area = new Path2D();
  if (round) area.arc(W / 2, H / 2, pr.w / 2, 0, Math.PI * 2);
  else area.rect(pr.x, pr.y, pr.w, pr.h);
  g.save();
  g.clip(area);
  if (img) {
    const d = dims(img);
    const c = cropRect(d.w, d.h, pr.w / pr.h, crop);
    g.drawImage(img, c.x, c.y, c.w, c.h, pr.x, pr.y, pr.w, pr.h);
  } else {
    g.fillStyle = '#d9d2c7';
    g.fillRect(pr.x, pr.y, pr.w, pr.h);
  }
  // printed on paper: a touch of warmth and a fine dot screen
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgba(255,246,232,0.35)';
  g.fillRect(pr.x, pr.y, pr.w, pr.h);
  g.globalCompositeOperation = 'source-over';
  g.restore();
  if (o.frame) {
    g.strokeStyle = 'rgba(40,30,25,0.35)';
    g.lineWidth = Math.max(1, m * 0.006);
    g.stroke(area);
    if (o.margin && !round) {
      g.strokeStyle = 'rgba(40,30,25,0.18)';
      g.strokeRect(pr.x - m * 0.025, pr.y - m * 0.025, pr.w + m * 0.05, pr.h + m * 0.05);
    }
  }
  // the value, printed in a corner of the picture
  const value = o.value.trim();
  if (value) {
    const fs = m * 0.1;
    g.font = `700 ${fs}px 'Playfair Display', Georgia, serif`;
    g.textBaseline = 'alphabetic';
    const tw = g.measureText(value).width;
    const vx = round ? W / 2 - tw / 2 : pr.x + pr.w - tw - m * 0.04;
    const vy = round ? pr.y + pr.h - m * 0.12 : pr.y + pr.h - m * 0.04;
    g.lineJoin = 'round';
    g.lineWidth = fs * 0.22;
    g.strokeStyle = 'rgba(255,253,246,0.92)';
    g.strokeText(value, vx, vy);
    g.fillStyle = '#2c2420';
    g.fillText(value, vx, vy);
  }
  g.restore();
  // postmark: rings, words and wavy lines in ink, a little patchy like a real strike
  const pm = o.postmark.trim();
  if (pm) {
    const ink = document.createElement('canvas');
    ink.width = W;
    ink.height = H;
    const k = ink.getContext('2d')!;
    const R = m * 0.27;
    const cx = W - R * 1.08, cy = R * 1.12;
    k.strokeStyle = o.ink;
    k.fillStyle = o.ink;
    k.lineWidth = m * 0.012;
    k.beginPath(); k.arc(cx, cy, R, 0, Math.PI * 2); k.stroke();
    k.beginPath(); k.arc(cx, cy, R * 0.78, 0, Math.PI * 2); k.stroke();
    k.font = `600 ${R * 0.22}px 'Courier Prime', monospace`;
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText(pm, cx, cy);
    // little words round the ring
    const ring = 'SCRAPBOOK · POSTA ·';
    k.font = `600 ${R * 0.15}px 'Courier Prime', monospace`;
    for (let i = 0; i < ring.length; i++) {
      const a = -Math.PI / 2 - 1.2 + (i / ring.length) * 2.4;
      k.save();
      k.translate(cx + Math.cos(a) * R * 0.89, cy + Math.sin(a) * R * 0.89);
      k.rotate(a + Math.PI / 2);
      k.fillText(ring[i], 0, 0);
      k.restore();
    }
    // cancel lines running off to the left
    k.lineWidth = m * 0.011;
    for (let i = 0; i < 4; i++) {
      const y = cy - R * 0.55 + i * R * 0.37;
      k.beginPath();
      for (let x = cx - R * 1.05; x > -m * 0.1; x -= 4) {
        const yy = y + Math.sin(x / (m * 0.05)) * m * 0.018;
        if (x > cx - R * 1.1) k.moveTo(x, yy); else k.lineTo(x, yy);
      }
      k.stroke();
    }
    // patchy ink
    k.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < (W * H) / 90; i++) {
      k.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.6})`;
      k.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
    }
    g.save();
    g.clip(outline);
    g.globalAlpha = 0.78;
    g.globalCompositeOperation = 'multiply';
    g.drawImage(ink, 0, 0);
    g.restore();
  }
  // perforation: round bites out of the edge
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  const hole = (x: number, y: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  if (round) {
    const R = m / 2 - r * 0.2;
    const n = Math.max(12, Math.round((2 * Math.PI * R) / p));
    for (let i = 0; i < n; i++) hole(W / 2 + Math.cos((i / n) * Math.PI * 2) * R, H / 2 + Math.sin((i / n) * Math.PI * 2) * R);
  } else {
    const nx = Math.max(3, Math.round(W / p)), ny = Math.max(3, Math.round(H / p));
    for (let i = 0; i <= nx; i++) { hole((i / nx) * W, 0); hole((i / nx) * W, H); }
    for (let i = 1; i < ny; i++) { hole(0, (i / ny) * H); hole(W, (i / ny) * H); }
  }
  g.restore();
}

/** The finished stamp as a PNG. */
export async function stampPng(img: Img, crop: Crop, o: StampOpts, long = 900) {
  const { w, h } = stampSize(o.shape, long);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawStamp(c.getContext('2d')!, img, crop, o, w, h);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('stamp failed');
  return { blob, w, h };
}

export const today = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};
