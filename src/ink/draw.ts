// Ink renderer. A stroke is drawn as a mask in its own little canvas (shape of the pen:
// pressure outline, nib, dashes, spray…), then coloured (one colour or a rainbow that
// follows the stroke), given its finish (grain, gloss, glitter, metal, glow) and laid
// onto the page. Works the same for the live stroke under the pen and for saved ink.

import { getStroke } from 'perfect-freehand';
import type { Stroke } from '../model/types';
import { penDef } from './pens';

type P3 = [number, number, number];

export interface Geom {
  pts: P3[];          // smoothed centre line
  len: number[];      // distance along the line at each point
  outline: Path2D;
  minX: number; minY: number; maxX: number; maxY: number;
}

// ---- helpers ------------------------------------------------------------------------

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function triples(s: Stroke): P3[] {
  const out: P3[] = [];
  for (let i = 0; i + 2 < s.pts.length + 1; i += 3) out.push([s.pts[i], s.pts[i + 1], s.pts[i + 2] ?? 0.5]);
  return out;
}

/** Light smoothing of the raw input for the centre line (nib, dashes, rainbow). */
function smooth(raw: P3[], amount: number): P3[] {
  if (raw.length < 3) return raw.map((p) => [...p] as P3);
  const out: P3[] = [[...raw[0]] as P3];
  let [x, y] = raw[0];
  const k = 1 - Math.min(0.85, amount);
  for (let i = 1; i < raw.length; i++) {
    x += (raw[i][0] - x) * k;
    y += (raw[i][1] - y) * k;
    out.push([x, y, raw[i][2]]);
  }
  out.push([...raw[raw.length - 1]] as P3);
  return out;
}

function pathFromOutline(o: number[][]): Path2D {
  const p = new Path2D();
  if (o.length < 2) return p;
  p.moveTo(o[0][0], o[0][1]);
  for (let i = 1; i < o.length; i++) {
    const [x0, y0] = o[i];
    const [x1, y1] = o[(i + 1) % o.length];
    p.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  p.closePath();
  return p;
}

const geomCache = new Map<string, Geom>();

export function strokeGeom(s: Stroke, live = false): Geom {
  if (!live) {
    const hit = geomCache.get(s.id);
    if (hit) return hit;
  }
  const d = penDef(s.pen);
  const raw = triples(s);
  const simulate = raw.every((p) => p[2] === 0.5);
  const size = s.size;
  const outline = getStroke(raw, {
    size: s.pen === 'calligraphy' || s.pen === 'stitch' ? size * 0.9 : s.pen === 'spray' ? size : size,
    thinning: d.thinning,
    smoothing: d.smoothing,
    streamline: d.streamline,
    simulatePressure: simulate,
    start: { taper: d.taperStart ? d.taperStart * size : 0, cap: !d.flatCap },
    end: { taper: d.taperEnd ? d.taperEnd * size : 0, cap: !d.flatCap },
    last: !live,
  });
  const pts = smooth(raw, d.streamline * 0.8);
  const len: number[] = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of outline.length ? outline : pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const g: Geom = { pts, len, outline: pathFromOutline(outline), minX, minY, maxX, maxY };
  if (!live) {
    if (geomCache.size > 4000) geomCache.clear();
    geomCache.set(s.id, g);
  }
  return g;
}

// ---- paper grain for pencil / crayon / chalk -----------------------------------------

const grains = new Map<string, HTMLCanvasElement>();
function grain(kind: 'pencil' | 'crayon' | 'chalk'): HTMLCanvasElement {
  let c = grains.get(kind);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = rng(kind.length * 977);
  const n = kind === 'pencil' ? 3800 : kind === 'crayon' ? 1500 : 2300;
  for (let i = 0; i < n; i++) {
    const x = r() * 128, y = r() * 128;
    const a = kind === 'pencil' ? 0.25 + r() * 0.6 : 0.55 + r() * 0.45;
    g.fillStyle = `rgba(0,0,0,${a})`;
    if (kind === 'pencil') g.fillRect(x, y, 1, 1);
    else {
      g.beginPath();
      g.arc(x, y, kind === 'crayon' ? 0.6 + r() * 1.6 : 0.5 + r() * 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (kind !== 'chalk') {
    // paper tooth: faint diagonal streaks
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 40; i++) {
      const x = r() * 128, y = r() * 128;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 6 + r() * 8, y - 3 - r() * 4);
      g.stroke();
    }
  }
  grains.set(kind, c);
  return c;
}

// ---- colour ----------------------------------------------------------------------------

function hexToRgb(h: string): [number, number, number] {
  const m = h.replace('#', '');
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m.padEnd(6, '0');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function mix(a: string, b: string, t: number) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}

const RAINBOW = ['#ff4b4b', '#ff9a3d', '#ffd93d', '#5fd068', '#3fa9f5', '#5b6cff', '#b05bff'];

/** Colour at distance d along a rainbow stroke. */
function rainbowAt(s: Stroke, d: number, time: number) {
  if (s.rainbow === 'palette' && s.palette?.length) {
    const pal = s.palette;
    const f = (d / 260 + time * 0.5) % pal.length;
    const i = Math.floor(f);
    return mix(pal[i], pal[(i + 1) % pal.length], f - i);
  }
  const hue = ((s.hue ?? 0) + d * 0.55 + (s.rainbow === 'live' ? time * 90 : 0)) % 360;
  return `hsl(${hue.toFixed(1)}, 88%, 58%)`;
}

/** Fills the current mask (source-in) with the stroke's colour(s). */
function paint(g: CanvasRenderingContext2D, s: Stroke, geo: Geom, time: number) {
  g.globalCompositeOperation = 'source-in';
  if (!s.rainbow) {
    g.fillStyle = s.color;
    g.fillRect(geo.minX - 400, geo.minY - 400, geo.maxX - geo.minX + 800, geo.maxY - geo.minY + 800);
    return;
  }
  const pts = geo.pts;
  const wide = s.size * 3 + 24;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (s.rainbow === 'bands') {
    // a ribbon: concentric bands, red outside → violet in the middle
    g.fillStyle = RAINBOW[0];
    g.fillRect(geo.minX - 400, geo.minY - 400, geo.maxX - geo.minX + 800, geo.maxY - geo.minY + 800);
    g.globalCompositeOperation = 'source-atop';
    for (let b = 1; b < RAINBOW.length; b++) {
      g.strokeStyle = RAINBOW[b];
      g.lineWidth = Math.max(0.6, s.size * (1.05 - b * 0.15));
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (pts.length === 1) g.lineTo(pts[0][0] + 0.01, pts[0][1]);
      g.stroke();
    }
    return;
  }
  // first colour fills the mask (source-in wipes everything else, so only once),
  // then each stretch of the line is painted over it with source-atop
  g.fillStyle = rainbowAt(s, 0, time);
  g.fillRect(geo.minX - 400, geo.minY - 400, geo.maxX - geo.minX + 800, geo.maxY - geo.minY + 800);
  if (pts.length < 2) return;
  g.globalCompositeOperation = 'source-atop';
  g.lineWidth = wide;
  for (let i = 1; i < pts.length; i++) {
    g.strokeStyle = rainbowAt(s, geo.len[i], time);
    g.beginPath();
    g.moveTo(pts[i - 1][0], pts[i - 1][1]);
    g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }
}

function centreLine(g: CanvasRenderingContext2D, pts: P3[], dx = 0, dy = 0) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
  if (pts.length === 1) g.lineTo(pts[0][0] + dx + 0.01, pts[0][1] + dy);
}

// ---- the mask: the pen's shape -----------------------------------------------------------

function shape(g: CanvasRenderingContext2D, s: Stroke, geo: Geom) {
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  const r = rng(s.seed);
  switch (s.pen) {
    case 'calligraphy': {
      // a broad nib held at 40°: thick on down-strokes, hairline across
      const a = (-40 * Math.PI) / 180;
      const pts = geo.pts;
      for (let i = 1; i < pts.length; i++) {
        const w0 = (s.size / 2) * (0.75 + 0.5 * pts[i - 1][2]);
        const w1 = (s.size / 2) * (0.75 + 0.5 * pts[i][2]);
        const nx = Math.cos(a), ny = Math.sin(a);
        g.beginPath();
        g.moveTo(pts[i - 1][0] + nx * w0, pts[i - 1][1] + ny * w0);
        g.lineTo(pts[i][0] + nx * w1, pts[i][1] + ny * w1);
        g.lineTo(pts[i][0] - nx * w1, pts[i][1] - ny * w1);
        g.lineTo(pts[i - 1][0] - nx * w0, pts[i - 1][1] - ny * w0);
        g.closePath();
        g.fill();
      }
      if (pts.length === 1) g.fill(geo.outline);
      return;
    }
    case 'stitch': {
      g.lineWidth = s.size;
      g.lineCap = 'round';
      g.setLineDash([s.size * 2.6, s.size * 1.9]);
      centreLine(g, geo.pts);
      g.stroke();
      g.setLineDash([]);
      return;
    }
    case 'spray': {
      const pts = geo.pts;
      const step = Math.max(1.5, s.size / 8);
      let next = 0;
      for (let i = 1; i < pts.length || i === 1; i++) {
        const a = pts[i - 1], b = pts[Math.min(i, pts.length - 1)];
        const segLen = Math.max(0.001, Math.hypot(b[0] - a[0], b[1] - a[1]));
        const start = geo.len[i - 1] ?? 0;
        while (next <= start + segLen) {
          const t = Math.min(1, (next - start) / segLen);
          const cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t;
          const p = a[2] + (b[2] - a[2]) * t;
          for (let k = 0; k < 9; k++) {
            // gaussian-ish scatter
            const rad = (r() + r() + r()) / 3 * s.size * 0.5 * (0.6 + p * 0.8);
            const ang = r() * Math.PI * 2;
            g.globalAlpha = 0.35 + r() * 0.65;
            g.beginPath();
            g.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 0.5 + r() * s.size * 0.035, 0, Math.PI * 2);
            g.fill();
          }
          next += step;
        }
        if (pts.length < 2) break;
      }
      g.globalAlpha = 1;
      return;
    }
    case 'watercolor': {
      // soft, uneven wash with pigment pooling at the edge
      g.globalAlpha = 0.45;
      g.filter = `blur(${Math.max(0.5, s.size * 0.06)}px)`;
      for (let k = 0; k < 3; k++) {
        g.save();
        g.translate((r() - 0.5) * s.size * 0.12, (r() - 0.5) * s.size * 0.12);
        g.fill(geo.outline);
        g.restore();
      }
      g.filter = 'none';
      g.globalAlpha = 0.5;
      g.lineWidth = Math.max(0.8, s.size * 0.07);
      g.stroke(geo.outline);
      g.globalAlpha = 1;
      return;
    }
    default:
      g.fill(geo.outline);
  }
}

// ---- finishes drawn over the colour --------------------------------------------------------

function finish(g: CanvasRenderingContext2D, s: Stroke, geo: Geom) {
  const r = rng(s.seed * 7 + 3);
  g.globalCompositeOperation = 'source-atop';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (s.pen) {
    case 'pencil':
    case 'crayon':
    case 'chalk': {
      const pat = g.createPattern(grain(s.pen), 'repeat')!;
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = pat;
      g.globalAlpha = s.pen === 'pencil' ? 0.75 : s.pen === 'crayon' ? 0.85 : 1;
      g.fillRect(geo.minX - 50, geo.minY - 50, geo.maxX - geo.minX + 100, geo.maxY - geo.minY + 100);
      g.globalAlpha = 1;
      break;
    }
    case 'gel': {
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = s.size * 0.16;
      centreLine(g, geo.pts, -s.size * 0.16, -s.size * 0.16);
      g.stroke();
      break;
    }
    case 'metallic': {
      g.strokeStyle = 'rgba(0,0,0,0.28)';
      g.lineWidth = s.size * 0.3;
      centreLine(g, geo.pts, s.size * 0.22, s.size * 0.22);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = s.size * 0.22;
      centreLine(g, geo.pts, -s.size * 0.17, -s.size * 0.17);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,240,0.95)';
      g.lineWidth = s.size * 0.07;
      centreLine(g, geo.pts, -s.size * 0.2, -s.size * 0.2);
      g.stroke();
      break;
    }
    case 'neon': {
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = s.size * 0.38;
      centreLine(g, geo.pts);
      g.stroke();
      break;
    }
    case 'glitter': {
      const n = Math.min(4000, Math.ceil(((geo.len[geo.len.length - 1] || 1) / s.size) * 7) + 6);
      for (let i = 0; i < n; i++) {
        const t = r() * (geo.pts.length - 1);
        const a = geo.pts[Math.floor(t)], b = geo.pts[Math.min(geo.pts.length - 1, Math.ceil(t))];
        const f = t - Math.floor(t);
        const x = a[0] + (b[0] - a[0]) * f + (r() - 0.5) * s.size * 0.9;
        const y = a[1] + (b[1] - a[1]) * f + (r() - 0.5) * s.size * 0.9;
        const big = r() < 0.12;
        g.fillStyle = big ? 'rgba(255,255,255,0.95)' : r() < 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.18)';
        if (big) {
          const q = s.size * 0.22;
          g.beginPath();
          g.moveTo(x, y - q); g.lineTo(x + q * 0.25, y - q * 0.25); g.lineTo(x + q, y); g.lineTo(x + q * 0.25, y + q * 0.25);
          g.lineTo(x, y + q); g.lineTo(x - q * 0.25, y + q * 0.25); g.lineTo(x - q, y); g.lineTo(x - q * 0.25, y - q * 0.25);
          g.closePath();
          g.fill();
        } else g.fillRect(x, y, s.size * 0.09 + 0.5, s.size * 0.09 + 0.5);
      }
      break;
    }
    default:
      break;
  }
  g.globalCompositeOperation = 'source-over';
}

// ---- public ------------------------------------------------------------------------------

let scratch: HTMLCanvasElement | null = null;
const MAX_SCRATCH = 4096;

/** Draws one stroke with ctx's current transform (layer units → device pixels). */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, time = 0, live = false) {
  if (s.pts.length < 3) return;
  const geo = strokeGeom(s, live);
  const m = Math.max(8, s.size * (s.pen === 'neon' ? 3 : 1.2));
  const minX = geo.minX - m, minY = geo.minY - m;
  const w = geo.maxX - geo.minX + 2 * m, h = geo.maxY - geo.minY + 2 * m;
  const T = ctx.getTransform();
  let res = Math.hypot(T.a, T.b) || 1;
  if (w * res > MAX_SCRATCH || h * res > MAX_SCRATCH) res = Math.min(MAX_SCRATCH / w, MAX_SCRATCH / h);
  const cw = Math.max(1, Math.ceil(w * res)), ch = Math.max(1, Math.ceil(h * res));
  scratch ??= document.createElement('canvas');
  if (scratch.width < cw || scratch.height < ch) {
    scratch.width = Math.max(cw, scratch.width);
    scratch.height = Math.max(ch, scratch.height);
  }
  const g = scratch.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.filter = 'none';
  g.clearRect(0, 0, cw + 2, ch + 2);
  g.setTransform(res, 0, 0, res, -minX * res, -minY * res);
  shape(g, s, geo);
  paint(g, s, geo, time);
  finish(g, s, geo);
  g.setTransform(1, 0, 0, 1, 0, 0);

  ctx.save();
  ctx.globalAlpha = s.opacity;
  if (s.pen === 'highlighter' || s.pen === 'watercolor') ctx.globalCompositeOperation = 'multiply';
  if (s.pen === 'neon') {
    ctx.save();
    ctx.filter = `blur(${(s.size * 0.9 * res).toFixed(1)}px)`;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(scratch, 0, 0, cw, ch, minX, minY, cw / res, ch / res);
    ctx.drawImage(scratch, 0, 0, cw, ch, minX, minY, cw / res, ch / res);
    ctx.restore();
  }
  if (s.pen === 'stitch') {
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 2 * res;
    ctx.shadowOffsetX = 1 * res;
    ctx.shadowOffsetY = 1.5 * res;
  }
  ctx.drawImage(scratch, 0, 0, cw, ch, minX, minY, cw / res, ch / res);
  ctx.restore();
}

/** Strokes (by id) that pass within r of (x, y) — for the eraser. */
export function strokesNear(strokes: Stroke[], x: number, y: number, r: number): string[] {
  const out: string[] = [];
  for (const s of strokes) {
    const rr = r + s.size / 2;
    const p = s.pts;
    let hit = false;
    for (let i = 0; i + 5 < p.length + 3 && !hit; i += 3) {
      const ax = p[i], ay = p[i + 1];
      const bx = p[i + 3] ?? ax, by = p[i + 4] ?? ay;
      const dx = bx - ax, dy = by - ay;
      const L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) <= rr) hit = true;
    }
    if (hit) out.push(s.id);
  }
  return out;
}

export const hasLive = (strokes: Stroke[]) => strokes.some((s) => s.rainbow === 'live');
