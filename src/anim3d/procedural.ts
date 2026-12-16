// Ready-made moves for a 3D model: spin, float, sway, spring, pulse, orbit. Each is a pure
// function of the time it has been running (seconds), so it can be scrubbed, chained and
// started late. They write into a pose that is added up across all running moves.

import type { Move3D, Move3DKind } from '../model/types';

export interface Pose3 {
  /** Turn about the model's own up axis (radians). */
  spin: number;
  /** Rocking about the model's front-back axis (radians). */
  rock: number;
  /** Offset on the page: x right, y up, z out of the paper (page units). */
  dx: number;
  dy: number;
  dz: number;
  /** Uniform scale factor. */
  scale: number;
}

export const restPose = (): Pose3 => ({ spin: 0, rock: 0, dx: 0, dy: 0, dz: 0, scale: 1 });

export const MOVE_LABELS: Record<Move3DKind, string> = {
  spin: 'Dönme', float: 'Süzülme', sway: 'Sallanma', spring: 'Yay', pulse: 'Nabız', orbit: 'Yörünge',
};

/** Defaults that look right on a page-sized model. */
export const MOVE_DEFAULTS: Record<Move3DKind, { speed: number; amount: number }> = {
  spin: { speed: 0.25, amount: 360 },
  float: { speed: 0.5, amount: 30 },
  sway: { speed: 0.6, amount: 12 },
  spring: { speed: 0.5, amount: 25 },
  pulse: { speed: 1, amount: 8 },
  orbit: { speed: 0.2, amount: 60 },
};

/** How long one pass of a move lasts (used when moves are chained). */
export const moveDuration = (m: Move3D) => 1 / Math.max(0.01, m.speed);

const TAU = Math.PI * 2;

/**
 * Adds one move at time `t` (seconds since it started; < 0 = not started) to the pose.
 * `once` makes repeating moves settle back to rest after one pass.
 */
export function applyMove(p: Pose3, m: Move3D, t: number, once = false) {
  if (t < 0) return;
  const f = Math.max(0.01, m.speed);
  const cycles = t * f;
  if (once && cycles >= 1 && m.kind !== 'spring') return;
  const ph = cycles * TAU;
  switch (m.kind) {
    case 'spin':
      // a full turn per cycle, or a back-and-forth turn of `amount` degrees
      p.spin += m.amount >= 360 ? ph : ((m.amount * Math.PI) / 180) * Math.sin(ph);
      break;
    case 'float':
      p.dz += m.amount * (0.5 - 0.5 * Math.cos(ph));
      p.dy += m.amount * 0.15 * Math.sin(ph * 0.5);
      break;
    case 'sway':
      p.rock += ((m.amount * Math.PI) / 180) * Math.sin(ph);
      break;
    case 'spring': {
      // a damped bounce at the start of every cycle
      const local = once ? t : (cycles % 1) / f;
      const k = Math.exp(-4 * local) * Math.sin(local * TAU * 2.2);
      p.scale *= 1 + (m.amount / 100) * k;
      p.dz += m.amount * 0.6 * Math.max(0, k);
      break;
    }
    case 'pulse':
      p.scale *= 1 + (m.amount / 100) * (0.5 - 0.5 * Math.cos(ph));
      break;
    case 'orbit':
      p.dx += m.amount * Math.sin(ph);
      p.dy += m.amount * 0.5 * (Math.cos(ph) - 1);
      break;
  }
}
