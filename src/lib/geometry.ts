// Shape outlines, torn-paper edges and mask paths. All paths are generated in a
// 0..1 unit box (objectBoundingBox) so they scale with any layer size.

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export const newSeed = () => Math.floor(Math.random() * 1e9);

const f = (n: number) => n.toFixed(4);

export function heartPath() {
  return 'M0.5,0.92 C0.18,0.70 0.02,0.50 0.02,0.30 C0.02,0.13 0.15,0.03 0.29,0.03 C0.39,0.03 0.46,0.09 0.5,0.17 C0.54,0.09 0.61,0.03 0.71,0.03 C0.85,0.03 0.98,0.13 0.98,0.30 C0.98,0.50 0.82,0.70 0.5,0.92 Z';
}

export function starPath(points = 5, inner = 0.45) {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 0.5 : 0.5 * inner;
    const a = (Math.PI * i) / points - Math.PI / 2;
    pts.push(`${f(0.5 + r * Math.cos(a))},${f(0.52 + r * Math.sin(a))}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** Circle with a scalloped (bumpy) edge, like a cupcake liner label. */
export function scallopPath(bumps = 16) {
  let d = '';
  for (let i = 0; i < bumps; i++) {
    const a0 = (2 * Math.PI * i) / bumps;
    const a1 = (2 * Math.PI * (i + 1)) / bumps;
    const am = (a0 + a1) / 2;
    const x0 = 0.5 + 0.44 * Math.cos(a0), y0 = 0.5 + 0.44 * Math.sin(a0);
    const x1 = 0.5 + 0.44 * Math.cos(a1), y1 = 0.5 + 0.44 * Math.sin(a1);
    const cx = 0.5 + 0.53 * Math.cos(am), cy = 0.5 + 0.53 * Math.sin(am);
    d += (i === 0 ? `M${f(x0)},${f(y0)}` : '') + ` Q${f(cx)},${f(cy)} ${f(x1)},${f(y1)}`;
  }
  return `${d} Z`;
}

/** Organic blob from a seed. */
export function blobPath(seed: number, lobes = 7) {
  const r = rng(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < lobes; i++) {
    const a = (2 * Math.PI * i) / lobes;
    const rad = 0.36 + r() * 0.13;
    pts.push([0.5 + rad * Math.cos(a), 0.5 + rad * Math.sin(a)]);
  }
  let d = '';
  for (let i = 0; i < lobes; i++) {
    const p0 = pts[(i - 1 + lobes) % lobes], p1 = pts[i], p2 = pts[(i + 1) % lobes], p3 = pts[(i + 2) % lobes];
    if (i === 0) d += `M${f(p1[0])},${f(p1[1])}`;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return `${d} Z`;
}

/** Jagged line between two points: the building block of torn paper. */
function tornEdge(
  r: () => number, x0: number, y0: number, x1: number, y1: number, steps: number, amp: number, inward: [number, number],
) {
  const out: string[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const j = i === steps ? 0 : (r() - 0.3) * amp; // biased inward so it never exceeds the box
    out.push(`${f(x0 + (x1 - x0) * t + inward[0] * Math.abs(j))},${f(y0 + (y1 - y0) * t + inward[1] * Math.abs(j))}`);
  }
  return out;
}

/** Rectangle whose chosen sides look hand-torn. `sides` = [top,right,bottom,left]. */
export function tornRectPath(seed: number, amp = 0.025, sides: [boolean, boolean, boolean, boolean] = [true, true, true, true], steps = 48) {
  const r = rng(seed);
  const pts: string[] = ['0,0'];
  pts.push(...tornEdge(r, 0, 0, 1, 0, steps, sides[0] ? amp : 0, [0, 1]));
  pts.push(...tornEdge(r, 1, 0, 1, 1, steps, sides[1] ? amp : 0, [-1, 0]));
  pts.push(...tornEdge(r, 1, 1, 0, 1, steps, sides[2] ? amp : 0, [0, -1]));
  pts.push(...tornEdge(r, 0, 1, 0, 0, steps, sides[3] ? amp : 0, [1, 0]));
  return `M${pts.join(' L')} Z`;
}

/** Postage-stamp perforated edge. */
export function stampPath(holes = 14) {
  const r = 0.022;
  let d = 'M0,0';
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    for (let i = 0; i < holes; i++) {
      const t0 = (i + 0.3) / holes, t1 = (i + 0.7) / holes, tm = (i + 0.5) / holes;
      d += ` L${f(x0 + (x1 - x0) * t0)},${f(y0 + (y1 - y0) * t0)}`;
      d += ` Q${f(x0 + (x1 - x0) * tm + nx * r * 2)},${f(y0 + (y1 - y0) * tm + ny * r * 2)} ${f(x0 + (x1 - x0) * t1)},${f(y0 + (y1 - y0) * t1)}`;
    }
    d += ` L${f(x1)},${f(y1)}`;
  };
  edge(0, 0, 1, 0, 0, 1);
  edge(1, 0, 1, 1, -1, 0);
  edge(1, 1, 0, 1, 0, -1);
  edge(0, 1, 0, 0, 1, 0);
  return `${d} Z`;
}

/** Washi-tape strip: straight long sides, zig-zag torn short ends. */
export function tapePath(seed: number) {
  const r = rng(seed);
  const teeth = 7;
  let d = 'M0.02,0';
  d += ' L0.98,0';
  for (let i = 1; i <= teeth; i++) d += ` L${f(i % 2 ? 1 - r() * 0.03 : 0.985)},${f(i / teeth)}`;
  d += ' L0.02,1';
  for (let i = teeth - 1; i >= 0; i--) d += ` L${f(i % 2 ? r() * 0.03 : 0.015)},${f(i / teeth)}`;
  return `${d} Z`;
}

/** Ticket stub: rectangle with semicircle notches on the short sides. */
/**
 * Washi tape in layer pixels: straight long edges, two torn ends. Each end has its own random
 * stream, so no two ends (and no two tapes) ever tear the same way.
 */
export function tapePathPx(seed: number, w: number, h: number) {
  const end = (s: number, x0: number, dir: number) => {
    const r = rng(s);
    const teeth = 9 + Math.floor(r() * 7);
    const depth = Math.min(w * 0.08, h * (0.07 + r() * 0.06));
    const pts: string[] = [];
    let drift = (r() - 0.5) * depth;
    for (let i = 0; i <= teeth; i++) {
      drift = drift * 0.55 + (r() - 0.5) * depth * 0.9;
      const jag = (i % 2 ? 1 : -1) * r() * depth * 0.45;
      pts.push(`${(x0 + dir * (depth * 0.5 + drift + jag)).toFixed(1)},${((i / teeth) * h).toFixed(1)}`);
    }
    return pts;
  };
  const left = end(seed * 7 + 3, 0, 1);
  const right = end(seed * 13 + 11, w, -1);
  return `M${left[0]} L${right[0]} L${right.slice(1).join(' L')} L${left.slice().reverse().join(' L')} Z`;
}

export function ticketPath() {
  return 'M0,0 L1,0 L1,0.38 A0.12,0.12 0 0 0 1,0.62 L1,1 L0,1 L0,0.62 A0.12,0.12 0 0 0 0,0.38 Z';
}

export function roundedRectPath(rx: number, ry: number) {
  return `M${rx},0 L${1 - rx},0 Q1,0 1,${ry} L1,${1 - ry} Q1,1 ${1 - rx},1 L${rx},1 Q0,1 0,${1 - ry} L0,${ry} Q0,0 ${rx},0 Z`;
}

export function maskPath(mask: string, seed: number, w: number, h: number): string | null {
  switch (mask) {
    case 'circle': return 'M0.5,0 A0.5,0.5 0 1 1 0.4999,0 Z';
    case 'rounded': {
      const r = 0.08 * Math.min(w, h);
      return roundedRectPath(r / w, r / h);
    }
    case 'heart': return heartPath();
    case 'star': return starPath();
    case 'scallop': return scallopPath();
    case 'torn': return tornRectPath(seed, 0.035);
    case 'stamp': return stampPath();
    default: return null;
  }
}

/** Rotate a vector by degrees. */
export function rot(x: number, y: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
