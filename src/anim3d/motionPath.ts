// A path drawn with the S Pen: the model follows it smoothly (Catmull–Rom through the
// drawn points, evened out by length so the speed stays steady). Points are page units
// from the layer centre (x right, y down as drawn on the page) plus a height.

export interface PathSampler {
  length: number;
  at(u: number): { x: number; y: number; z: number; dx: number; dy: number };
}

export function samplePath(pts: number[]): PathSampler | null {
  const P: [number, number, number][] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) P.push([pts[i], pts[i + 1], pts[i + 2]]);
  if (P.length < 2) return null;
  // Catmull–Rom, densely sampled
  const dense: [number, number, number][] = [];
  const get = (i: number) => P[Math.max(0, Math.min(P.length - 1, i))];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let s = 0; s < 8; s++) {
      const t = s / 8, t2 = t * t, t3 = t2 * t;
      const c = (a: number, b: number, cc: number, d: number) =>
        0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      dense.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  dense.push(P[P.length - 1]);
  const acc = [0];
  for (let i = 1; i < dense.length; i++) {
    acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1], dense[i][2] - dense[i - 1][2]));
  }
  const length = acc[acc.length - 1];
  return {
    length,
    at(u: number) {
      const d = Math.max(0, Math.min(1, u)) * length;
      let lo = 0, hi = acc.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (acc[mid] < d) lo = mid;
        else hi = mid;
      }
      const span = acc[hi] - acc[lo] || 1;
      const f = (d - acc[lo]) / span;
      const a = dense[lo], b = dense[hi];
      return {
        x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f,
        dx: b[0] - a[0], dy: b[1] - a[1],
      };
    },
  };
}

/** Thins a freshly drawn path: keeps points at least `step` apart. */
export function thinPath(pts: number[], step = 12): number[] {
  const out: number[] = [];
  let lx = Infinity, ly = Infinity;
  for (let i = 0; i + 2 < pts.length; i += 3) {
    const last = i + 3 >= pts.length;
    if (Math.hypot(pts[i] - lx, pts[i + 1] - ly) >= step || last) {
      out.push(Math.round(pts[i] * 10) / 10, Math.round(pts[i + 1] * 10) / 10, Math.round(pts[i + 2] * 10) / 10);
      lx = pts[i];
      ly = pts[i + 1];
    }
  }
  return out;
}
