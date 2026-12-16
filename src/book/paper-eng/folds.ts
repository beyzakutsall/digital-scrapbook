// Kinematic fold solver for pieces that live in the gutter. Pages turn about the gutter
// (the y axis): the right page lies along +x, the left page leaves the gutter at angle φL
// (π = book open flat, 0 = closed). Each structure is rigid paper joined by creases, so its
// shape follows from the book angle alone — no physics, no springs, just geometry.
//
// Coordinates: x across the book, z out of the page towards the reader, y up the page.

export interface P2 { x: number; z: number }

const rot = (a: number) => ({ x: Math.cos(a), z: Math.sin(a) });

/** Book openness 0..1 from the two page angles. */
export const openness = (phiR: number, phiL: number) => Math.max(0, Math.min(1, (phiL - phiR) / Math.PI));

/**
 * A box pleat seen from above the gutter (one horizontal slice): two walls glued to the
 * pages at distance `a` from the gutter, `d` tall, joined by a front face of width 2a with a
 * crease down its middle. Open flat it is a box standing out of the page (walls upright,
 * front parallel to the paper); as the book closes the walls stay parallel to the middle of
 * the opening and the front folds at its crease, so it lies flat when the book shuts.
 *
 * Returns the five corners of the slice in order: left base, left top, crease, right top,
 * right base.
 */
export function boxPleat(phiR: number, phiL: number, a: number, d: number): [P2, P2, P2, P2, P2] {
  const mid = (phiR + phiL) / 2;            // the bisector of the opening
  const beta = (phiL - phiR) / 2;           // half the opening
  const u = rot(mid);                       // out along the bisector
  const v = rot(mid - Math.PI / 2);         // across it, towards the right page
  const along = (s: number, t: number): P2 => ({ x: u.x * s + v.x * t, z: u.z * s + v.z * t });
  const cb = Math.cos(beta), sb = Math.sin(beta);
  const baseR = along(a * cb, a * sb), baseL = along(a * cb, -a * sb);
  const topR = along(a * cb + d, a * sb), topL = along(a * cb + d, -a * sb);
  const crease = along(2 * a * cb + d, 0);
  return [baseL, topL, crease, topR, baseR];
}

/** The angle (radians) between the two halves of a creased front: π = flat, 0 = folded shut. */
export function creaseAngle(phiR: number, phiL: number) {
  const beta = Math.max(0, (phiL - phiR) / 2);
  // each half leans from its top corner to the crease: direction (a cos β, ∓a sin β)
  return 2 * (Math.PI / 2 - Math.atan2(Math.cos(beta), Math.sin(beta)));
}

/**
 * Layers of a shadow box or tunnel book: they stand parallel to the page, spaced out
 * towards the reader as the book opens, and collapse onto the page as it closes.
 * `depth` is the full depth of the box open flat; returns the height of each layer.
 */
export function layerDepths(n: number, depth: number, open: number): number[] {
  const e = open * open * (3 - 2 * open);
  return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1)) * depth * e));
}

/**
 * An accordion side wall (bellows) between two layers at heights z0 and z1: a zigzag
 * of `folds` panels of fixed width `w`. As the gap shrinks the zigzag folds in sideways.
 * Returns the outward offset of each fold line.
 */
export function bellows(z0: number, z1: number, folds: number, w: number): { z: number; out: number }[] {
  const gap = Math.abs(z1 - z0);
  const step = gap / folds;
  const out = Math.sqrt(Math.max(0, w * w - step * step));
  return Array.from({ length: folds + 1 }, (_, i) => ({ z: z0 + (i * (z1 - z0)) / folds, out: i % 2 ? out : 0 }));
}

/** Progress of one card in a chain that turns one after another over 0..1. */
export function staged(progress: number, index: number, count: number, overlap = 0.35) {
  const span = 1 / (count - (count - 1) * overlap);
  const start = index * span * (1 - overlap);
  return Math.max(0, Math.min(1, (progress - start) / span));
}
