// Procedural paper textures. Generated once per (texture, colour, seed) on a
// canvas tile and cached as an object URL, so they cost nothing at runtime and
// need no bundled image files.

import type { PaperTexture } from '../model/types';
import { rng } from './geometry';

const cache = new Map<string, string>();

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Value noise, smoothed — the base of fibres and blotches. */
function valueNoise(w: number, h: number, cell: number, r: () => number) {
  // `cell` must divide the tile size so the noise wraps without seams.
  const nx = Math.round(w / cell), ny = Math.round(h / cell);
  const gw = nx + 1;
  const grid = new Float32Array(gw * (ny + 1));
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) grid[y * gw + x] = r();
  for (let y = 0; y < ny; y++) grid[y * gw + nx] = grid[y * gw];
  for (let x = 0; x <= nx; x++) grid[ny * gw + x] = grid[x];
  const out = new Float32Array(w * h);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) {
    const gy = y / cell, y0 = Math.floor(gy), ty = s(gy - y0);
    for (let x = 0; x < w; x++) {
      const gx = x / cell, x0 = Math.floor(gx), tx = s(gx - x0);
      const a = grid[y0 * gw + x0], b = grid[y0 * gw + x0 + 1];
      const c = grid[(y0 + 1) * gw + x0], d = grid[(y0 + 1) * gw + x0 + 1];
      out[y * w + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

function makeTile(texture: PaperTexture, color: string, seed: number): HTMLCanvasElement {
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const [R, G, B] = hexToRgb(color);
  const r = rng(seed);
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const fine = valueNoise(size, size, 2, r);
  const mid = valueNoise(size, size, 16, r);
  const big = valueNoise(size, size, 128, r);

  for (let i = 0; i < size * size; i++) {
    let shade = 0;
    switch (texture) {
      case 'kraft':
        shade = (fine[i] - 0.5) * 26 + (mid[i] - 0.5) * 18 + (big[i] - 0.5) * 14;
        if (r() < 0.004) shade -= 40 * r(); // dark fibre flecks
        break;
      case 'watercolor':
        shade = (big[i] - 0.5) * 30 + (mid[i] - 0.5) * 10 + (fine[i] - 0.5) * 8;
        break;
      case 'vintage':
        shade = (fine[i] - 0.5) * 14 + (mid[i] - 0.5) * 16 + (big[i] - 0.5) * 34;
        break;
      case 'linen': {
        const x = i % size, y = (i / size) | 0;
        shade = (Math.sin(x * 1.7 + fine[i] * 3) + Math.sin(y * 1.7 + fine[i] * 3)) * 5 + (fine[i] - 0.5) * 12;
        break;
      }
      case 'cardstock':
        shade = (fine[i] - 0.5) * 12 + (mid[i] - 0.5) * 6;
        break;
      default:
        shade = (fine[i] - 0.5) * 7;
    }
    const o = i * 4;
    d[o] = R + shade;
    d[o + 1] = G + shade;
    d[o + 2] = B + shade * (texture === 'vintage' ? 1.25 : 1);
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Printed rulings sit on top of the fibre.
  ctx.save();
  if (texture === 'dotgrid') {
    ctx.fillStyle = 'rgba(70,70,90,0.28)';
    for (let y = 16; y < size; y += 32) for (let x = 16; x < size; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (texture === 'grid') {
    ctx.strokeStyle = 'rgba(80,120,170,0.22)';
    ctx.lineWidth = 1;
    for (let p = 0.5; p < size; p += 32) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
  } else if (texture === 'lined') {
    ctx.strokeStyle = 'rgba(80,120,170,0.28)';
    for (let y = 40.5; y < size; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    }
  } else if (texture === 'watercolor') {
    // soft pigment pools
    for (let k = 0; k < 6; k++) {
      const x = r() * size, y = r() * size, rad = 60 + r() * 140;
      // draw with wrap-around copies so the tile stays seamless
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, `rgba(${R * 0.85},${G * 0.88},${B * 0.95},0.10)`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
    }
  }
  ctx.restore();
  return cv;
}

export async function paperTileUrl(texture: PaperTexture, color: string, seed: number): Promise<string> {
  const key = `${texture}|${color}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = makeTile(texture, color, seed);
  const blob = await new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/png'));
  const url = URL.createObjectURL(blob);
  cache.set(key, url);
  return url;
}

export const PAPER_PRESETS: { texture: PaperTexture; color: string; label: string }[] = [
  { texture: 'plain', color: '#fbf8f1', label: 'Ivory' },
  { texture: 'kraft', color: '#c49a6c', label: 'Kraft' },
  { texture: 'watercolor', color: '#f6f1e7', label: 'Watercolour' },
  { texture: 'dotgrid', color: '#fbfaf6', label: 'Dot grid' },
  { texture: 'grid', color: '#fcfcf8', label: 'Grid' },
  { texture: 'lined', color: '#fdfcf7', label: 'Lined' },
  { texture: 'vintage', color: '#e8d9b5', label: 'Vintage' },
  { texture: 'linen', color: '#ece6da', label: 'Linen' },
  { texture: 'cardstock', color: '#2f3b35', label: 'Cardstock' },
];
