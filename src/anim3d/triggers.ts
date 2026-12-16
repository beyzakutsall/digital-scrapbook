// When a model's animation runs: as the book opens past an angle, all the time, after a
// tap (taps come from the page through a small message bus), or following the tablet's tilt.

import type { Anim3D } from '../model/types';

const tapListeners = new Set<(layerId: string) => void>();

/** A tap on a model on the page (the DOM page sits over the 3D one, so it relays taps). */
export function tapModel(layerId: string) {
  for (const f of tapListeners) f(layerId);
}

export function onModelTap(fn: (layerId: string) => void): () => void {
  tapListeners.add(fn);
  return () => { tapListeners.delete(fn); };
}

export interface TriggerInput {
  dt: number;
  /** How far the book is open around this model, 0..1 (1 = 180°). */
  open: number;
  tilt: { x: number; y: number };
}

/** Keeps the running time of one model's animation according to its trigger. */
export class TriggerClock {
  /** Seconds since the animation (re)started; -1 = not running. */
  t = -1;
  private tapped = false;
  private a: Anim3D;
  constructor(a: Anim3D) {
    this.a = a;
  }

  set(a: Anim3D) {
    if (a.trigger !== this.a.trigger) this.t = -1;
    this.a = a;
  }

  tap() {
    this.tapped = true;
  }

  /** Advances the clock; returns the time to show (or -1 for the resting pose). */
  step(i: TriggerInput): number {
    const a = this.a;
    switch (a.trigger) {
      case 'loop':
        this.t = Math.max(0, this.t) + i.dt;
        break;
      case 'open': {
        const deg = i.open * 180;
        if (deg >= a.openAt) this.t = Math.max(0, this.t) + i.dt;
        else if (deg < a.openAt - 10) this.t = -1;   // closed again: rewinds
        break;
      }
      case 'tap':
        if (this.tapped) {
          this.tapped = false;
          this.t = 0;
        } else if (this.t >= 0) this.t += i.dt;
        break;
      case 'tilt': {
        // runs while the tablet is tilted, faster the more it leans
        const lean = Math.min(1, Math.hypot(i.tilt.x, i.tilt.y) * 2.2);
        this.t = Math.max(0, this.t) + i.dt * lean;
        break;
      }
    }
    return this.t;
  }
}
