// Fasteners (paper clips, binder clips, pins…) hold on to a paper: when the paper moves,
// turns or grows, whatever is clipped to it comes along.

import type { Layer, Transform } from '../model/types';
import { pageToUnit, unitToPage } from './cutpath';

/** New transforms for the layers pinned to `id` after it moved from t0 to t1. */
export function followAttached(layers: Layer[], id: string, t0: Transform, t1: Transform, skip?: Set<string>): Record<string, Transform> {
  const out: Record<string, Transform> = {};
  if (t0.x === t1.x && t0.y === t1.y && t0.rotation === t1.rotation && t0.scale === t1.scale) return out;
  const a0 = (-t0.rotation * Math.PI) / 180, a1 = (t1.rotation * Math.PI) / 180;
  for (const l of layers) {
    if (l.attachTo !== id || skip?.has(l.id)) continue;
    const dx = l.t.x - t0.x, dy = l.t.y - t0.y;
    const rx = (dx * Math.cos(a0) - dy * Math.sin(a0)) / t0.scale;
    const ry = (dx * Math.sin(a0) + dy * Math.cos(a0)) / t0.scale;
    out[l.id] = {
      ...l.t,
      x: t1.x + (rx * Math.cos(a1) - ry * Math.sin(a1)) * t1.scale,
      y: t1.y + (rx * Math.sin(a1) + ry * Math.cos(a1)) * t1.scale,
      rotation: l.t.rotation + (t1.rotation - t0.rotation),
    };
  }
  return out;
}

const isFastener = (l: Layer) => l.kind === 'image' && !!l.fastener;
/** Things a clip can grip: paper, photos, cards — not writing, ink or tape lying on them. */
const grippable = (l: Layer) => !isFastener(l) && !l.hidden && l.kind !== 'ink' && l.kind !== 'text' && !(l.kind === 'shape' && l.shape === 'tape');

/**
 * The paper a fastener grips: the topmost layer below it that is under part of it (a clip
 * hangs half off the paper's edge, so a few points along it are tried, not just the middle).
 * Returns null when it was dropped on bare page.
 */
export function findHolder(layers: Layer[], fastenerId: string): Layer | null {
  const at = layers.findIndex((l) => l.id === fastenerId);
  if (at < 0) return null;
  const f = layers[at];
  const probes: [number, number][] = [];
  for (const u of [0.3, 0.5, 0.7]) for (const v of [0.2, 0.35, 0.5, 0.65, 0.8]) probes.push(unitToPage(f, [u, v]));
  for (let i = at - 1; i >= 0; i--) {
    const l = layers[i];
    if (!grippable(l)) continue;
    let hits = 0;
    for (const p of probes) {
      const [u, v] = pageToUnit(l, p);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) hits++;
    }
    if (hits >= 2) return l;
  }
  return null;
}

/** Ids of every layer pinned to one of `ids` (not already in `ids`). */
export function pinnedTo(layers: Layer[], ids: string[]): string[] {
  const set = new Set(ids);
  return layers.filter((l) => l.attachTo && set.has(l.attachTo) && !set.has(l.id)).map((l) => l.id);
}
