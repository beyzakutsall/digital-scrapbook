// Pure geometry for non-destructive cutting: outlines are stored in unit coordinates of
// the layer box, the blade's edge is applied when drawing, and nothing is ever baked
// into the picture unless the user asks to flatten it.

import type { Blade, CutPath, CutSpec, LayerHole, Transform } from '../model/types';

interface LayerBox { cut?: CutSpec; holes?: LayerHole[] }
import { rng } from './geometry';
import { unitPath } from './windows';

export type V = [number, number];
interface Box { w: number; h: number; t: Transform }

export const pairs = (flat: number[]): V[] => {
  const out: V[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
};
export const flatten = (pts: V[], digits = 4): number[] => {
  const k = 10 ** digits;
  return pts.flatMap(([x, y]) => [Math.round(x * k) / k, Math.round(y * k) / k]);
};

/** Page point → unit coordinates of the layer box (inverse of its transform). */
export function pageToUnit(l: Box, [px, py]: V): V {
  const a = (-l.t.rotation * Math.PI) / 180;
  const dx = px - l.t.x, dy = py - l.t.y;
  let x = (dx * Math.cos(a) - dy * Math.sin(a)) / l.t.scale;
  const y = (dx * Math.sin(a) + dy * Math.cos(a)) / l.t.scale;
  if (l.t.flipX) x = -x;
  return [x / l.w + 0.5, y / l.h + 0.5];
}

/** Unit coordinates of the layer box → page point. */
export function unitToPage(l: Box, [ux, uy]: V): V {
  let x = (ux - 0.5) * l.w * l.t.scale;
  const y = (uy - 0.5) * l.h * l.t.scale;
  if (l.t.flipX) x = -x;
  const a = (l.t.rotation * Math.PI) / 180;
  return [l.t.x + x * Math.cos(a) - y * Math.sin(a), l.t.y + x * Math.sin(a) + y * Math.cos(a)];
}

/** Evenly spaced points along a polyline. */
export function resample(pts: V[], step: number, closed: boolean): V[] {
  if (pts.length < 2) return pts.slice();
  const src = closed ? [...pts, pts[0]] : pts;
  const out: V[] = [src[0]];
  let carry = 0;
  for (let i = 1; i < src.length; i++) {
    const [ax, ay] = src[i - 1], [bx, by] = src[i];
    const L = Math.hypot(bx - ax, by - ay);
    if (L === 0) continue;
    let d = step - carry;
    while (d <= L) {
      out.push([ax + ((bx - ax) * d) / L, ay + ((by - ay) * d) / L]);
      d += step;
    }
    carry = L - (d - step);
  }
  if (closed && out.length > 1) {
    const [fx, fy] = out[0], [lx, ly] = out[out.length - 1];
    if (Math.hypot(fx - lx, fy - ly) < step * 0.5) out.pop();
  }
  return out;
}

/** The blade's edge along a closed outline: offsets along the normal. Units are those of `poly`. */
export function bladeEdge(poly: V[], blade: Blade, size: number, seed: number): V[] {
  if (blade === 'straight' || poly.length < 3) return poly;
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

/** Ramer–Douglas–Peucker on an open polyline. */
function rdp(pts: V[], tol: number): V[] {
  if (pts.length < 3) return pts.slice();
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const L = Math.hypot(bx - ax, by - ay);
  let best = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const d = L === 0 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L;
    if (d > best) { best = d; at = i; }
  }
  if (best <= tol) return [pts[0], pts[pts.length - 1]];
  const left = rdp(pts.slice(0, at + 1), tol);
  return [...left.slice(0, -1), ...rdp(pts.slice(at), tol)];
}

/** Fewer points, same shape: for editing handles. Closed outlines stay closed. */
export function simplify(pts: V[], tol: number, max = 40): V[] {
  if (pts.length <= 4) return pts.slice();
  let t = tol;
  let out = rdp([...pts, pts[0]], t).slice(0, -1);
  while (out.length > max) {
    t *= 1.5;
    out = rdp([...pts, pts[0]], t).slice(0, -1);
  }
  return out.length >= 3 ? out : pts.slice(0, 3);
}

export function signedArea(poly: V[]) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export function pointIn(poly: V[], [x, y]: V) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A loop drawn on the page → an outline in the layer's unit box. */
export function loopToCut(l: Box, pagePts: V[], blade: Blade, seed: number): CutPath {
  const unit = pagePts.map((p) => pageToUnit(l, p));
  // drop points closer than ~1.5 px of the layer: the outline stays light in the saved file
  const step = 1.5 / Math.max(l.w, l.h);
  const pts: V[] = [];
  for (const p of unit) {
    const q = pts[pts.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > step) pts.push(p);
  }
  return { pts: flatten(pts), blade, seed };
}

const num = (n: number) => (Math.round(n * 10000) / 10000).toString();
const pathD = (pts: V[]) => pts.length ? `M${pts.map(([x, y]) => `${num(x)},${num(y)}`).join(' L')} Z` : '';

/** The outline with its blade applied, as an objectBoundingBox path (aspect-correct teeth). */
export function cutPathD(c: CutPath, w: number, h: number): string {
  const px = pairs(c.pts).map(([x, y]): V => [x * w, y * h]);
  const edged = bladeEdge(px, c.blade, 14, c.seed);
  return pathD(edged.map(([x, y]): V => [x / w, y / h]));
}

/** Moves and scales an SVG path: x → ox + x·sx, y → oy + y·sy (absolute and relative commands). */
export function mapPath(d: string, ox: number, oy: number, sx: number, sy: number): string {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: string[] = [];
  let cmd = '';
  let k = 0; // index within the current command's parameter group
  const arity: Record<string, number> = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, A: 7, H: 1, V: 1, Z: 0 };
  for (const tk of tokens) {
    if (/[a-zA-Z]/.test(tk)) {
      cmd = tk;
      k = 0;
      out.push(tk);
      continue;
    }
    const v = Number(tk);
    const up = cmd.toUpperCase();
    const abs = cmd === up;
    const n = arity[up] || 2;
    const i = k % n;
    k++;
    let r = v;
    if (up === 'A') {
      if (i === 0) r = v * sx;
      else if (i === 1) r = v * sy;
      else if (i === 5) r = abs ? ox + v * sx : v * sx;
      else if (i === 6) r = abs ? oy + v * sy : v * sy;
    } else if (up === 'H') r = abs ? ox + v * sx : v * sx;
    else if (up === 'V') r = abs ? oy + v * sy : v * sy;
    else r = i % 2 === 0 ? (abs ? ox + v * sx : v * sx) : (abs ? oy + v * sy : v * sy);
    out.push(num(r));
  }
  return out.join(' ');
}

/** A hole's outline in unit coordinates of the layer box. */
export function holeD(hole: LayerHole): string {
  if (hole.shape === 'free' && hole.pts?.length) return pathD(pairs(hole.pts));
  return mapPath(unitPath(hole.shape === 'free' ? 'rect' : hole.shape), hole.x, hole.y, hole.w, hole.h);
}

/** The whole box with every hole punched out (use with clip-rule evenodd). */
export function holesClipD(holes: LayerHole[]): string {
  return `M-0.5,-0.5 L1.5,-0.5 L1.5,1.5 L-0.5,1.5 Z ${holes.map(holeD).join(' ')}`;
}

/** A ragged tear line between two points (layer px), run far past both ends. */
export function tearLine(a: V, b: V, w: number, h: number, seed: number): V[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const ext = Math.hypot(w, h);
  const start: V = [a[0] - ux * ext, a[1] - uy * ext];
  const n = 110;
  const r = rng(seed);
  const amp = Math.max(6, ext * 0.012);
  let wander = 0;
  const out: V[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (L + 2 * ext);
    wander = wander * 0.72 + (r() - 0.5) * amp;
    const jag = (r() - 0.5) * amp * 0.55;
    out.push([start[0] + ux * t - uy * (wander + jag), start[1] + uy * t + ux * (wander + jag)]);
  }
  return out;
}

/**
 * Tear a layer in two along the line a→b (page points): the outline each half keeps and the
 * ragged line itself, all in unit coordinates of the layer box.
 */
export function tearSplit(l: Box, a: V, b: V, seed: number) {
  const A = pageToUnit(l, a), B = pageToUnit(l, b);
  const line = tearLine([A[0] * l.w, A[1] * l.h], [B[0] * l.w, B[1] * l.h], l.w, l.h, seed);
  const dx = B[0] * l.w - A[0] * l.w, dy = B[1] * l.h - A[1] * l.h;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const far = Math.hypot(l.w, l.h) * 3;
  const first = line[0], last = line[line.length - 1];
  const side = (s: number): V[] => [...line, [last[0] + nx * far * s, last[1] + ny * far * s], [first[0] + nx * far * s, first[1] + ny * far * s]];
  const unit = (p: V[]) => flatten(p.map(([x, y]): V => [x / l.w, y / l.h]));
  return { one: unit(side(1)), two: unit(side(-1)), line: unit(line), normal: [nx, ny] as V };
}

/** The paper core along a tear: a band of varying width plus loose fibres (layer px path). */
export function tearCoreD(line: number[], w: number, h: number, seed: number, core = 1): { band: string; fibres: string } {
  const pts = pairs(line).map(([x, y]): V => [x * w, y * h]);
  if (pts.length < 2) return { band: '', fibres: '' };
  const r = rng(seed ^ 0x5bd1e995);
  const base = Math.max(3.5, Math.min(w, h) * 0.013) * core;
  const left: V[] = [], right: V[] = [];
  let wv = 1;
  const fib: string[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[Math.max(0, i - 1)], [nx, ny] = pts[Math.min(pts.length - 1, i + 1)];
    let tx = nx - px, ty = ny - py;
    const L = Math.hypot(tx, ty) || 1;
    tx /= L; ty /= L;
    wv = wv * 0.6 + (0.35 + r() * 1.5) * 0.4;
    const d = base * wv;
    const [x, y] = pts[i];
    left.push([x - ty * d, y + tx * d]);
    right.push([x + ty * d * 0.35, y - tx * d * 0.35]);
    if (r() < 0.55) {
      const fl = base * (1.2 + r() * 2.2), fa = (r() - 0.5) * 1.4;
      const fx = -ty * Math.cos(fa) + tx * Math.sin(fa), fy = tx * Math.cos(fa) + ty * Math.sin(fa);
      fib.push(`M${num(x)},${num(y)} l${num(fx * fl)},${num(fy * fl)}`);
    }
  }
  const band = `M${[...left, ...right.reverse()].map(([x, y]) => `${num(x)},${num(y)}`).join(' L')} Z`;
  return { band, fibres: fib.join(' ') };
}

/** Bounding box of unit points (for cropping when flattening). */
export function bounds(pts: V[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/** Keeps the outline points of a cut the same on the page after the picture's box changed. */
export function remapCut(l: Pick<LayerBox, 'cut' | 'holes'>, ux: number, uy: number, uw: number, uh: number): Pick<LayerBox, 'cut' | 'holes'> {
  const m = (pts: number[]) => flatten(pairs(pts).map(([x, y]): V => [(x - ux) / uw, (y - uy) / uh]));
  return {
    cut: l.cut ? { keep: l.cut.keep.map((k) => ({ ...k, pts: m(k.pts) })), tears: l.cut.tears?.map((t) => ({ ...t, pts: m(t.pts) })) } : undefined,
    holes: l.holes?.map((h) => ({ ...h, x: (h.x - ux) / uw, y: (h.y - uy) / uh, w: h.w / uw, h: h.h / uh, pts: h.pts ? m(h.pts) : undefined })),
  };
}
