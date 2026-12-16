// 3D models standing on the pages of the book stage: on the turning leaf (both sides), on
// the pages lying under it, or on the open spread at rest. Each sits on its paper like a
// lifted card (same surface frames), unfolds with the angle between its page and the page
// facing it, and casts real shadows — on the paper and, past the page edge, on the desk.

import * as THREE from 'three';
import type { Layer, ModelLayer, Page } from '../model/types';
import { modelTemplate } from '../models/loaders';
import { PosedModel } from '../models/posed';
import type { Surface } from './liftedLayers';

export interface ModelItem {
  layer: ModelLayer;
  side: 0 | 1;
  x: number;           // centre on its page, units from the page's left edge
  y: number;
  rot: number;
  scale: number;
}

/** The models of a spread (top-level model layers), by page. */
export function modelsOf(page: Page | undefined, pageW: number, pages: 1 | 2 = 2): ModelItem[] {
  if (!page) return [];
  const out: ModelItem[] = [];
  for (const l of page.layers as Layer[]) {
    if (l.kind !== 'model' || l.hidden) continue;
    const side: 0 | 1 = pages === 1 || l.t.x >= pageW ? 1 : 0;
    out.push({ layer: l, side, x: l.t.x - (pages === 2 ? side * pageW : 0), y: l.t.y, rot: l.t.rotation, scale: l.t.scale });
  }
  return out;
}

interface Entry { spec: ModelItem; posed: PosedModel | null }

export class ModelSet {
  group = new THREE.Group();
  private entries: Entry[];
  private dead = false;
  private k: number;
  private pageW: number;
  private pageH: number;

  constructor(items: ModelItem[], k: number, pageW: number, pageH: number, onReady?: () => void) {
    this.k = k;
    this.pageW = pageW;
    this.pageH = pageH;
    this.entries = items.map((spec) => ({ spec, posed: null }));
    for (const e of this.entries) {
      void modelTemplate(e.spec.layer).then((t) => {
        if (!t || this.dead) return;
        e.posed = new PosedModel(e.spec.layer, t);
        this.group.add(e.posed.root);
        onReady?.();
      });
    }
  }

  get size() {
    return this.entries.length;
  }

  /** Places and moves every model (call each frame). */
  place(surfaceFor: (side: 0 | 1) => Surface | null, openFor: (side: 0 | 1) => number, dt: number, tilt: { x: number; y: number }, playing = true) {
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    for (const e of this.entries) {
      const p = e.posed;
      if (!p) continue;
      const s = e.spec;
      const surf = surfaceFor(s.side);
      p.root.visible = !!surf;
      if (!surf) continue;
      const f = surf(s.x, s.y);
      m.makeBasis(f.x, f.y, f.z);
      rot.makeRotationZ((-s.rot * Math.PI) / 180);
      m.multiply(rot);
      const k = this.k * s.scale;
      m.scale(new THREE.Vector3(k, k, k));
      m.setPosition(f.p.clone().addScaledVector(f.z, 0.6));
      p.root.matrix.copy(m);
      p.root.matrixWorldNeedsUpdate = true;
      p.frame({ dt, open: openFor(s.side), tilt, playing, page: { w: this.pageW, h: this.pageH, x: s.x, y: s.y, rot: s.rot, scale: s.scale } });
    }
  }

  tap(layerId: string) {
    let hit = false;
    for (const e of this.entries) if (e.spec.layer.id === layerId && e.posed) { e.posed.tap(); hit = true; }
    return hit;
  }

  /** The model under a ray, by layer id. */
  pick(ray: THREE.Raycaster): { id: string; d: number } | null {
    let best: { id: string; d: number } | null = null;
    for (const e of this.entries) {
      if (!e.posed || !e.posed.root.visible) continue;
      const hit = ray.intersectObjects(e.posed.meshes, false)[0];
      if (hit && (!best || hit.distance < best.d)) best = { id: e.spec.layer.id, d: hit.distance };
    }
    return best;
  }

  /** Any model with an animation (the stage keeps drawing while there is one). */
  get animated() {
    return this.entries.some((e) => !!e.spec.layer.anim);
  }

  dispose() {
    this.dead = true;
    for (const e of this.entries) e.posed?.dispose();
    this.entries = [];
  }
}
