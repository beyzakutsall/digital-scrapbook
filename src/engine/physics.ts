// Tiny physics/math kit shared by behaviours and modules.

/** Damped spring toward `target`. stiffness/damping in "per second" units. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  stiffness: number;
  damping: number;
  constructor(v = 0, stiffness = 170, damping = 22) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.value = v;
    this.target = v;
  }
  step(dt: number) {
    // semi-implicit Euler in small sub-steps keeps it stable at low frame rates
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const f = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += f * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
  get settled() {
    return Math.abs(this.value - this.target) < 1e-3 && Math.abs(this.velocity) < 1e-3;
  }
  snap(v: number) {
    this.value = this.target = v;
    this.velocity = 0;
  }
}

export type Pt = [number, number];

/** Centripetal Catmull-Rom spline through points, sampled by arc length. */
export class Spline {
  private lut: { t: number; x: number; y: number; len: number }[] = [];
  length = 0;
  private pts: Pt[];
  constructor(pts: Pt[]) {
    this.pts = pts;
    if (pts.length < 2) {
      const p = pts[0] ?? [0, 0];
      this.lut = [{ t: 0, x: p[0], y: p[1], len: 0 }];
      return;
    }
    const N = 40 * (pts.length - 1);
    let px = pts[0][0], py = pts[0][1], len = 0;
    for (let i = 0; i <= N; i++) {
      const [x, y] = this.raw(i / N);
      len += Math.hypot(x - px, y - py);
      this.lut.push({ t: i / N, x, y, len });
      px = x;
      py = y;
    }
    this.length = len;
  }
  private raw(u: number): Pt {
    const p = this.pts;
    const segs = p.length - 1;
    const f = Math.min(segs - 1e-9, u * segs);
    const i = Math.floor(f), t = f - i;
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    const t2 = t * t, t3 = t2 * t;
    const c = (a: number, b: number, cc: number, d: number) =>
      0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
    return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
  }
  /** Point and tangent angle (deg) at fraction `s` of the total length. */
  at(s: number): { x: number; y: number; angle: number } {
    const L = this.lut;
    if (L.length === 1) return { x: L[0].x, y: L[0].y, angle: 0 };
    const target = Math.max(0, Math.min(1, s)) * this.length;
    let lo = 0, hi = L.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (L[m].len < target) lo = m;
      else hi = m;
    }
    const a = L[lo], b = L[hi];
    const k = b.len - a.len > 0 ? (target - a.len) / (b.len - a.len) : 0;
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    };
  }
  /** Closest arc-length fraction to a point (for dragging along a path). */
  project(x: number, y: number): number {
    let best = 0, bd = Infinity;
    for (const e of this.lut) {
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e.len; }
    }
    return this.length ? best / this.length : 0;
  }
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a || 1));
  return t * t * (3 - 2 * t);
};
