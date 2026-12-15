// Page-turn kinematics, independent of three.js so it can be unit-tested.
//
// World axes (units = CSS px of the displayed book): x across the spread (gutter at 0,
// right page toward +x), y up the page, z toward the reader. A leaf is hinged on the
// gutter (the y axis). Its cross-section is a curve whose direction angle φ changes
// linearly along the paper (constant curvature), which integrates in closed form.
//   a      overall turn angle: 0 = lying on the right, π = lying on the left
//   κ      bend: the free edge trails behind the spine while the page is in the air
//   twist  corner pull: rows nearer the grabbed corner lead, giving a diagonal fold

export interface CurlParams {
  a: number;
  bend: number;   // max extra curvature (radians across the page), e.g. 0.9
  twist: number;  // -1..1, sign = which corner (top +, bottom -)
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Curvature terms for the row at normalised height yn (-0.5 bottom … 0.5 top). */
function rowTerms(p: CurlParams, yn: number) {
  const lift = Math.sin(p.a);                       // 0 when flat, 1 mid-turn
  const kappa = p.bend * lift;
  const phi0 = p.a + kappa * 0.5 + p.twist * 0.35 * lift * (yn + 0.5);
  const c = -kappa - p.twist * 0.7 * lift * (yn + 0.5);  // dφ/ds × width
  return { phi0, c };
}

/** Position of the point at fraction u (0 spine … 1 free edge) of a row, for page width w. */
export function curlPoint(p: CurlParams, u: number, yn: number, w: number): [number, number] {
  const { phi0, c } = rowTerms(p, yn);
  const s = u * w;
  const k = c / w;
  if (Math.abs(k) < 1e-6) return [Math.cos(phi0) * s, Math.sin(phi0) * s];
  return [
    (Math.sin(phi0 + k * s) - Math.sin(phi0)) / k,
    -(Math.cos(phi0 + k * s) - Math.cos(phi0)) / k,
  ];
}

/** Angle of the paper at the spine (used to hinge pop-ups to the turning leaf). */
export function spineAngle(p: CurlParams) {
  return rowTerms(p, 0).phi0;
}

/** The turn angle that puts the free edge (middle row) at screen x = target. */
export function angleForEdgeX(target: number, w: number, bend: number): number {
  let lo = 0, hi = Math.PI;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const [x] = curlPoint({ a: mid, bend, twist: 0 }, 1, 0, w);
    if (x > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---- pop-up silhouettes -----------------------------------------------------------

export type Silhouette = 'vase' | 'heart' | 'round' | 'tall' | 'bowl';

const PROFILES: Record<Silhouette, [number, number][]> = {
  // [u along the gutter 0 = bottom … 1 = top, radius fraction]
  vase: [[0, 0.5], [0.12, 0.82], [0.32, 1], [0.55, 0.86], [0.74, 0.52], [0.86, 0.42], [0.94, 0.5], [1, 0.62]],
  tall: [[0, 0.55], [0.2, 0.72], [0.5, 0.7], [0.8, 0.6], [0.92, 0.55], [1, 0.7]],
  bowl: [[0, 0.35], [0.2, 0.75], [0.5, 0.98], [0.8, 1], [1, 0.95]],
  round: [[0, 0.1], [0.1, 0.6], [0.3, 0.92], [0.5, 1], [0.7, 0.92], [0.9, 0.6], [1, 0.1]],
  heart: [[0, 0.02], [0.15, 0.4], [0.4, 0.8], [0.62, 1], [0.78, 0.96], [0.88, 0.75], [0.95, 0.45], [1, 0.0]],
};

/** Radius fraction (0..1) of a silhouette at height u (0 bottom … 1 top), smooth. */
export function profile(shape: Silhouette, u: number): number {
  const pts = PROFILES[shape] ?? PROFILES.vase;
  const x = clamp01(u);
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const t = (x - x0) / (x1 - x0 || 1);
      const s = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * s;
    }
  }
  return pts[pts.length - 1][1];
}
