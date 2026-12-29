// Procedural paper (and a few fabrics). Each texture is built once per (texture, seed) as
// a relief map — pulp, fibres, weave, creases — lit from the top left like the rest of
// the page, plus its own tones and printing (rulings, checks, old handwriting…). The
// colour is applied on top, so changing it is cheap. Tiles wrap without seams and are
// cached as object URLs: nothing is bundled and nothing costs anything at runtime.

import type { PaperTexture } from '../model/types';
import { rng } from './geometry';

/** Tile size in pixels (shown at this many page units). */
export const PAPER_TILE = 1024;
const N = PAPER_TILE;

const cache = new Map<string, string>();

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Value noise, smoothed and wrapping (`cell` must divide the tile size). */
function valueNoise(cell: number, r: () => number) {
  const n = Math.round(N / cell);
  const grid = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) grid[i] = r();
  const out = new Float32Array(N * N);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) {
    const gy = y / cell, y0 = Math.floor(gy), ty = s(gy - y0), y1 = (y0 + 1) % n, yy = y0 % n;
    for (let x = 0; x < N; x++) {
      const gx = x / cell, x0 = Math.floor(gx), tx = s(gx - x0), x1 = (x0 + 1) % n, xx = x0 % n;
      const a = grid[yy * n + xx], b = grid[yy * n + x1], c = grid[y1 * n + xx], d = grid[y1 * n + x1];
      out[y * N + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

function fbm(r: () => number, octaves: [number, number][]) {
  const out = new Float32Array(N * N);
  for (const [cell, w] of octaves) {
    const v = valueNoise(cell, r);
    for (let i = 0; i < out.length; i++) out[i] += (v[i] - 0.5) * w;
  }
  return out;
}

const wrap = (v: number) => ((v % N) + N) % N;
const at = (x: number, y: number) => wrap(Math.round(y)) * N + wrap(Math.round(x));

/** Adds wandering fibres to a height (and optionally a tone) map. */
function fibres(h: Float32Array, tone: Float32Array | null, r: () => number, count: number, len: [number, number], amp: number, toneAmp = 0) {
  for (let f = 0; f < count; f++) {
    let x = r() * N, y = r() * N, a = r() * Math.PI * 2;
    const L = len[0] + r() * (len[1] - len[0]);
    const bend = (r() - 0.5) * 0.12;
    const t0 = (r() - 0.5) * 2 * toneAmp;
    const k = amp * (0.5 + r());
    for (let s = 0; s < L; s++) {
      a += bend + (r() - 0.5) * 0.08;
      x += Math.cos(a);
      y += Math.sin(a);
      const i = at(x, y);
      h[i] += k;
      h[at(x + 1, y)] += k * 0.35;
      h[at(x, y + 1)] += k * 0.35;
      if (tone) tone[i] += t0;
    }
  }
}

interface Structure { light: Float32Array; tone: Float32Array; ink: HTMLCanvasElement | null; base?: [number, number, number] }
const structures = new Map<string, Structure>();

/** The relief, tones and printing of a texture, without its colour. */
function structure(texture: PaperTexture, seed: number): Structure {
  const key = `${texture}|${seed}`;
  const hit = structures.get(key);
  if (hit) return hit;
  const r = rng(seed * 7 + 3);
  let h = fbm(r, [[4, 0.1], [8, 0.22], [32, 0.32], [128, 0.36]]);
  const tone = fbm(r, [[64, 0.5], [256, 0.6]]);
  let reliefK = 1.6, toneK = 0.05;
  let ink: HTMLCanvasElement | null = null;
  let base: [number, number, number] | undefined;
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  // draws a shape at the tile's edges too, so it wraps
  const wrapped = (_g: CanvasRenderingContext2D, x: number, y: number, pad: number, draw: (x: number, y: number) => void) => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      if (x + ox < -pad || x + ox > N + pad || y + oy < -pad || y + oy > N + pad) continue;
      draw(x + ox, y + oy);
    }
  };

  switch (texture) {
    case 'kraft':
      fibres(h, tone, r, 4200, [6, 40], 0.1, 0.1);
      toneK = 0.11;
      reliefK = 1.1;
      for (let k = 0; k < 900; k++) tone[at(r() * N, r() * N)] -= 0.4 * r();   // dark flecks
      break;
    case 'watercolor': {
      // cold-pressed: a bumpy tooth
      const tooth = valueNoise(16, r), tooth2 = valueNoise(8, r);
      for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.5 + Math.abs(tooth[i] - 0.5) * 1.3 + (tooth2[i] - 0.5) * 0.5;
      fibres(h, null, r, 500, [8, 24], 0.08);
      reliefK = 0.8;
      toneK = 0.04;
      break;
    }
    case 'vintage':
      fibres(h, tone, r, 1500, [6, 30], 0.08, 0.04);
      toneK = 0.09;
      reliefK = 0.7;
      break;
    case 'linen':
    case 'gingham': {
      // woven threads: warp and weft over and under, each thread a little uneven
      const p = texture === 'linen' ? 6 : 5;
      const slub = valueNoise(32, r), slub2 = valueNoise(32, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        const cx = Math.floor(x / p), cy = Math.floor(y / p);
        const fx = (x % p) / p, fy = (y % p) / p;
        const over = (cx + cy) % 2 === 0;
        const warp = Math.sin(fx * Math.PI) * (0.8 + slub[i] * 0.5), weft = Math.sin(fy * Math.PI) * (0.8 + slub2[i] * 0.5);
        h[i] = h[i] * 0.3 + (over ? warp * 0.9 + weft * 0.4 : weft * 0.9 + warp * 0.4);
        tone[i] += (slub[i] - 0.5) * 0.4;
      }
      reliefK = texture === 'linen' ? 0.5 : 0.5;
      toneK = 0.06;
      break;
    }
    case 'cardstock':
      fibres(h, null, r, 2200, [4, 16], 0.06);
      reliefK = 0.7;
      toneK = 0.03;
      break;
    case 'cork': {
      // pressed granules of different sizes and shades
      const g = new Float32Array(N * N);
      for (let k = 0; k < 9000; k++) {
        const x = r() * N, y = r() * N, rad = 2 + r() * r() * 9, t = (r() - 0.5) * 0.9, hh = 0.25 + r() * 0.3;
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
          const d = (dx * dx + dy * dy) / (rad * rad);
          if (d > 1) continue;
          const i = at(x + dx, y + dy);
          g[i] = Math.max(g[i], hh * (1 - d));
          tone[i] = tone[i] * 0.5 + t * 0.5;
        }
      }
      for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.3 + g[i];
      reliefK = 1.3;
      toneK = 0.4;
      break;
    }
    case 'crumpled': {
      // creases: straight-ish folds criss-crossing, sharp in the middle
      for (let c = 0; c < 70; c++) {
        const x0 = r() * N, y0 = r() * N, a = r() * Math.PI, w = 6 + r() * 26, s = (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.6);
        const ca = Math.cos(a), sa = Math.sin(a), L = 120 + r() * 500;
        const hit = new Set<number>();
        for (let t = -L; t <= L; t += 0.7) for (let q = -w; q <= w; q += 0.7) {
          const i = at(x0 + ca * t - sa * q, y0 + sa * t + ca * q);
          if (hit.has(i)) continue;
          hit.add(i);
          h[i] += s * (1 - Math.abs(q) / w) * (1 - Math.abs(t) / L);
        }
      }
      fibres(h, null, r, 800, [6, 24], 0.06);
      reliefK = 2.0;
      toneK = 0.05;
      break;
    }
    default:
      fibres(h, null, r, 1300, [6, 28], 0.06);
      reliefK = 0.55;
      toneK = 0.03;
  }

  // printing on the paper
  const rulings = (draw: (g: CanvasRenderingContext2D) => void) => {
    ink ??= canvas();
    draw(ink.getContext('2d')!);
  };
  if (texture === 'dotgrid') rulings((g) => {
    g.fillStyle = 'rgba(70,70,90,0.3)';
    for (let y = 16; y < N; y += 32) for (let x = 16; x < N; x += 32) {
      g.beginPath();
      g.arc(x + (r() - 0.5) * 0.4, y + (r() - 0.5) * 0.4, 1.5 + r() * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  });
  if (texture === 'grid') rulings((g) => {
    for (let p = 0.5; p < N; p += 32) {
      g.strokeStyle = `rgba(80,120,170,${(p - 0.5) % 160 === 0 ? 0.32 : 0.2})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, N); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(N, p); g.stroke();
    }
  });
  if (texture === 'lined') rulings((g) => {
    g.strokeStyle = 'rgba(80,120,170,0.3)';
    g.lineWidth = 1.2;
    for (let y = 32.5; y < N; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(N, y); g.stroke(); }
  });
  if (texture === 'watercolor') rulings((g) => {
    for (let k = 0; k < 9; k++) {
      const x = r() * N, y = r() * N, rad = 80 + r() * 220;
      wrapped(g, x, y, rad, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        gr.addColorStop(0, 'rgba(120,90,70,0.045)');
        gr.addColorStop(0.7, 'rgba(120,90,70,0.025)');
        gr.addColorStop(0.96, 'rgba(110,80,60,0.03)');   // the dried rim of a pool
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      });
    }
  });
  if (texture === 'vintage') rulings((g) => {
    // foxing: small rust spots, and a few soft tea stains
    for (let k = 0; k < 22; k++) {
      const x = r() * N, y = r() * N, rad = 1 + r() * r() * 6;
      wrapped(g, x, y, rad * 3, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad * 2.5);
        gr.addColorStop(0, `rgba(140,85,35,${0.1 + r() * 0.15})`);
        gr.addColorStop(1, 'rgba(140,85,35,0)');
        g.fillStyle = gr;
        g.fillRect(px - rad * 3, py - rad * 3, rad * 6, rad * 6);
      });
    }
    // soft blotches of age (several overlapping, so no tidy rings)
    for (let k = 0; k < 3; k++) {
      const x0 = r() * N, y0 = r() * N;
      for (let j = 0; j < 5; j++) {
        const x = x0 + (r() - 0.5) * 120, y = y0 + (r() - 0.5) * 120, rad = 50 + r() * 110;
        wrapped(g, x, y, rad, (px, py) => {
          const gr = g.createRadialGradient(px, py, 0, px, py, rad);
          gr.addColorStop(0, 'rgba(150,100,45,0.035)');
          gr.addColorStop(0.85, 'rgba(150,100,45,0.025)');
          gr.addColorStop(1, 'rgba(150,100,45,0)');
          g.fillStyle = gr;
          g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        });
      }
    }
  });
  if (texture === 'gingham') {
    base = [247, 243, 236];
    rulings((g) => {
      // the coloured threads: bands across and down, darker where they cross
      const p = 64, band = 32;
      g.fillStyle = 'rgba(0,0,0,0.5)';   // drawn as "colour amount", see tile()
      for (let x = 0; x < N; x += p) g.fillRect(x, 0, band, N);
      for (let y = 0; y < N; y += p) g.fillRect(0, y, N, band);
    });
  }
  if (texture === 'stripes') {
    base = [248, 244, 238];
    rulings((g) => {
      g.fillStyle = 'rgba(0,0,0,0.85)';
      for (let x = 0; x < N; x += 64) g.fillRect(x, 0, 32, N);
    });
  }
  if (texture === 'script') rulings((g) => {
    // an old letter: lines of joined-up handwriting in faded ink
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const xh = 9, slant = 0.28;
    for (let line = 0; line < N / 46; line++) {
      const y0 = line * 46 + 32 + (r() - 0.5) * 3;
      let x = (r() - 0.5) * 60;
      g.strokeStyle = `rgba(${55 + r() * 20},${36 + r() * 12},${26 + r() * 10},${0.5 + r() * 0.2})`;
      while (x < N + 60) {
        const letters = 1 + Math.floor(r() * 8);
        g.lineWidth = 1.1 + r() * 0.9;
        g.beginPath();
        let px = x, py = y0;
        const P = (dx: number, dy: number) => [px + dx - dy * slant, py + dy] as const;
        g.moveTo(...P(0, 0));
        const dots: [number, number][] = [], bars: [number, number][] = [];
        for (let l = 0; l < letters; l++) {
          const k = r();
          if (k < 0.16) {               // e: a little loop
            g.bezierCurveTo(...P(3, -2), ...P(7, -xh * 0.8), ...P(4, -xh * 0.9));
            g.bezierCurveTo(...P(1, -xh * 0.8), ...P(1, 0), ...P(8, 0));
            px += 8;
          } else if (k < 0.3) {         // o
            g.bezierCurveTo(...P(2, -xh), ...P(9, -xh), ...P(8, -xh * 0.4));
            g.bezierCurveTo(...P(7, 0), ...P(2, 0), ...P(4, -xh * 0.9));
            g.quadraticCurveTo(...P(8, -xh), ...P(11, -xh * 0.7));
            px += 11;
          } else if (k < 0.44) {        // l, h, k, b: a tall loop
            const t = 2 + r() * 1.3;
            g.bezierCurveTo(...P(4, -xh * t), ...P(9, -xh * t * 1.05), ...P(5, -xh * t));
            g.bezierCurveTo(...P(2, -xh * t * 0.8), ...P(3, 0), ...P(9, 0));
            px += 9;
          } else if (k < 0.64) {        // m, n, u: arches
            const n = 1 + Math.floor(r() * 2);
            for (let a = 0; a < n; a++) { g.quadraticCurveTo(...P(3, -xh * 1.25), ...P(6, 0)); px += 6; }
            g.quadraticCurveTo(...P(2, -1), ...P(4, -2));
            px += 4;
          } else if (k < 0.74) {        // g, y: a loop below the line
            g.bezierCurveTo(...P(2, -xh), ...P(8, -xh), ...P(6, 0));
            g.bezierCurveTo(...P(6, xh * 1.6), ...P(0, xh * 1.6), ...P(4, 2));
            g.quadraticCurveTo(...P(7, 0), ...P(10, -2));
            px += 10;
          } else if (k < 0.84) {        // i (dotted later)
            g.quadraticCurveTo(...P(2, -xh), ...P(3, -xh));
            g.quadraticCurveTo(...P(3, 0), ...P(7, -1));
            dots.push([px + 3 - (-xh * 1.7) * slant, py - xh * 1.7]);
            px += 7;
          } else if (k < 0.92) {        // t (crossed later)
            g.lineTo(...P(4, -xh * 1.8));
            g.lineTo(...P(4, -1));
            g.quadraticCurveTo(...P(6, 0), ...P(8, -2));
            bars.push([px + 4 - (-xh * 1.2) * slant, py - xh * 1.2]);
            px += 8;
          } else {                      // a, d: a bowl and a stem
            g.bezierCurveTo(...P(-1, -xh), ...P(6, -xh * 1.1), ...P(6, -xh * 0.6));
            g.bezierCurveTo(...P(4, 0), ...P(0, -1), ...P(3, -xh * 0.7));
            const tall = r() < 0.4 ? 2.2 : 1;
            g.lineTo(...P(7, -xh * tall));
            g.lineTo(...P(7, -1));
            g.quadraticCurveTo(...P(8, 0), ...P(10, -1));
            px += 10;
          }
          py = y0 + (r() - 0.5) * 0.8;
        }
        g.stroke();
        for (const [dx, dy] of dots) { g.beginPath(); g.arc(dx, dy, 0.9, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = g.strokeStyle;
        for (const [bx, by] of bars) { g.beginPath(); g.moveTo(bx - 4, by); g.lineTo(bx + 5, by - 0.5); g.stroke(); }
        x = px + 8 + r() * 12;
      }
    }
    // wrap: copy the right overhang to the left
    const c2 = canvas(), g2 = c2.getContext('2d')!;
    g2.drawImage(g.canvas, 0, 0);
    g.drawImage(c2, -N, 0);
  });

  // light the relief from the top left
  const L = [-0.42, -0.55, 0.72];
  const ll = Math.hypot(L[0], L[1], L[2]);
  const light = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const gx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
    const gy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const nx = -gx * reliefK, ny = -gy * reliefK, nz = 1;
    const nl = Math.hypot(nx, ny, nz);
    light[i] = (nx * L[0] + ny * L[1] + nz * L[2]) / (nl * ll) - L[2] / ll;
  }
  for (let i = 0; i < tone.length; i++) tone[i] *= toneK;
  h = new Float32Array(0);
  const s: Structure = { light, tone, ink, base };
  structures.set(key, s);
  if (structures.size > 8) structures.delete(structures.keys().next().value!);
  return s;
}

function makeTile(texture: PaperTexture, color: string, seed: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d')!;
  const st = structure(texture, seed);
  const tint = hexToRgb(color);
  // checks and stripes: the colour is the print, the paper or cloth stays pale
  const printed = texture === 'gingham' || texture === 'stripes';
  const [R, G, B] = printed ? st.base! : tint;
  const img = ctx.createImageData(N, N);
  const d = img.data;
  let amount: Uint8ClampedArray | null = null;
  if (printed && st.ink) amount = st.ink.getContext('2d')!.getImageData(0, 0, N, N).data;
  const lum = (0.3 * R + 0.59 * G + 0.11 * B) / 255;
  const lk = 95 + 70 * (1 - lum);         // dark papers show their relief a little more
  for (let i = 0; i < N * N; i++) {
    let r = R, g = G, b = B;
    if (amount) {
      const a = amount[i * 4 + 3] / 255;
      r = R + (tint[0] - R) * a; g = G + (tint[1] - G) * a; b = B + (tint[2] - B) * a;
    }
    const t = 1 + st.tone[i];
    const l = st.light[i] * lk;
    const o = i * 4;
    d[o] = r * t + l;
    d[o + 1] = g * t + l;
    d[o + 2] = b * t * (texture === 'vintage' ? 0.97 : 1) + l;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (st.ink && !printed) ctx.drawImage(st.ink, 0, 0);
  return cv;
}

export async function paperTileUrl(texture: PaperTexture, color: string, seed: number): Promise<string> {
  const key = `${texture}|${color}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = makeTile(texture, color, seed);
  const blob = await new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/jpeg', 0.9));
  const url = URL.createObjectURL(blob);
  cache.set(key, url);
  return url;
}

export const PAPER_PRESETS: { texture: PaperTexture; color: string; label: string }[] = [
  { texture: 'plain', color: '#fbf8f1', label: 'Fildişi' },
  { texture: 'kraft', color: '#c49a6c', label: 'Kraft' },
  { texture: 'watercolor', color: '#f6f1e7', label: 'Suluboya' },
  { texture: 'dotgrid', color: '#fbfaf6', label: 'Noktalı' },
  { texture: 'grid', color: '#fcfcf8', label: 'Kareli' },
  { texture: 'lined', color: '#fdfcf7', label: 'Çizgili' },
  { texture: 'vintage', color: '#e8d9b5', label: 'Eskitme' },
  { texture: 'linen', color: '#ece6da', label: 'Keten' },
  { texture: 'cardstock', color: '#2f3b35', label: 'Karton' },
  { texture: 'script', color: '#efe4cf', label: 'Eski mektup' },
  { texture: 'gingham', color: '#8aa27c', label: 'Pötikare' },
  { texture: 'stripes', color: '#e7aab8', label: 'Çizgili kumaş' },
  { texture: 'crumpled', color: '#d8c7ad', label: 'Buruşuk' },
  { texture: 'cork', color: '#b88a5c', label: 'Mantar pano' },
];
