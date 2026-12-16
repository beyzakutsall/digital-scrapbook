// One model placed on a page, ready to move. Its groups, from the outside in:
//   root    — put on the paper by the caller (page frame, layer rotation, px per unit)
//   unfold  — flattens it into the page as the book closes, pulls edge-crossers back in
//   anim    — the running moves and the drawn path (page units, x right, y up, z out)
//   rock    — sway, about the model's base
//   fit     — the model's size on the page and the lift above the paper
//   turn    — the turn the user gave it (rot3)
//   spin    — spin about the model's own up axis
// Units inside `root` are page units.

import * as THREE from 'three';
import type { Anim3D, ModelLayer } from '../model/types';
import { instance, type ModelTemplate } from './loaders';
import { ClipPlayer } from '../anim3d/clips';
import { applyMove, moveDuration, restPose, type Pose3 } from '../anim3d/procedural';
import { samplePath, type PathSampler } from '../anim3d/motionPath';
import { TriggerClock } from '../anim3d/triggers';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FrameInput {
  dt: number;
  open: number;            // 0 closed … 1 lying open
  tilt: { x: number; y: number };
  playing: boolean;
  /** The page the model is on (units) and where its centre sits on it (y down). */
  page?: { w: number; h: number; x: number; y: number; rot: number; scale: number };
}

/** How big the model comes out on the page (page units), before the layer's own scale. */
export function fitOf(l: Pick<ModelLayer, 'w' | 'h' | 'rot3'>, box: THREE.Box3) {
  const e = new THREE.Euler((l.rot3.x * Math.PI) / 180, (l.rot3.y * Math.PI) / 180, (l.rot3.z * Math.PI) / 180);
  const b = box.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e));
  const size = b.getSize(new THREE.Vector3());
  const s = Math.min(l.w / Math.max(1e-3, size.x), l.h / Math.max(1e-3, size.y));
  const c = b.getCenter(new THREE.Vector3());
  return { s, euler: e, center: c, minZ: b.min.z, size: size.multiplyScalar(s) };
}

export class PosedModel {
  root = new THREE.Group();
  private unfoldG = new THREE.Group();
  private animG = new THREE.Group();
  private rockG = new THREE.Group();
  private rockInner = new THREE.Group();
  private fitG = new THREE.Group();
  private turnG = new THREE.Group();
  private spinG = new THREE.Group();
  private model: THREE.Object3D;
  private clip: ClipPlayer | null = null;
  private clock: TriggerClock | null = null;
  private path: PathSampler | null = null;
  private pathKey = '';
  private clipKey = '';
  private layer: ModelLayer;
  /** Fitted size in page units (x, y, z). */
  size = new THREE.Vector3();

  private t: ModelTemplate;

  constructor(layer: ModelLayer, t: ModelTemplate) {
    this.t = t;
    this.layer = layer;
    this.model = instance(t);
    this.spinG.add(this.model);
    this.turnG.add(this.spinG);
    this.fitG.add(this.turnG);
    this.rockInner.add(this.fitG);
    this.rockG.add(this.rockInner);
    this.animG.add(this.rockG);
    this.unfoldG.add(this.animG);
    this.root.add(this.unfoldG);
    this.root.matrixAutoUpdate = false;
    this.update(layer);
  }

  /** Meshes, for picking. */
  get meshes() {
    const out: THREE.Object3D[] = [];
    this.model.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o); });
    return out;
  }

  get layerId() {
    return this.layer.id;
  }

  /** Picks up changes to the layer (pose, size, animation). */
  update(l: ModelLayer) {
    this.layer = l;
    const f = fitOf(l, this.t.box);
    this.size.copy(f.size);
    this.turnG.rotation.copy(f.euler);
    this.fitG.scale.setScalar(f.s);
    this.fitG.position.set(-f.center.x * f.s, -f.center.y * f.s, -f.minZ * f.s + (l.z ?? 0));
    // sway pivots at the bottom of the model
    this.rockG.position.set(0, -f.size.y / 2, 0);
    this.rockInner.position.set(0, f.size.y / 2, 0);
    const a = l.anim;
    const ck = `${a?.clip ?? ''}|${a?.clipSpeed ?? 1}`;
    if (ck !== this.clipKey) {
      this.clip?.dispose();
      this.clip = a?.clip ? new ClipPlayer(this.model, this.t.animations, a.clip, a.clipSpeed ?? 1) : null;
      this.clipKey = ck;
    }
    const pk = JSON.stringify(a?.path?.pts ?? null);
    if (pk !== this.pathKey) {
      this.path = a?.path ? samplePath(a.path.pts) : null;
      this.pathKey = pk;
    }
    if (a) {
      if (!this.clock) this.clock = new TriggerClock(a);
      else this.clock.set(a);
    } else this.clock = null;
  }

  tap() {
    this.clock?.tap();
  }

  /** Total length of one run of the animation (seconds). */
  private chainParts(a: Anim3D) {
    const parts: { kind: 'clip' | 'move' | 'path'; i: number; d: number }[] = [];
    if (this.clip?.active) parts.push({ kind: 'clip', i: 0, d: this.clip.duration });
    a.moves.forEach((m, i) => parts.push({ kind: 'move', i, d: moveDuration(m) + m.delay }));
    if (this.path && a.path) parts.push({ kind: 'path', i: 0, d: Math.max(0.3, a.path.duration) });
    return parts;
  }

  /** Moves the model for this frame. */
  frame(i: FrameInput) {
    const l = this.layer;
    const a = l.anim;
    const pose: Pose3 = restPose();
    let px = 0, py = 0, pz = 0, face = 0;
    const t = a && i.playing && this.clock ? this.clock.step(i) : -1;
    if (a && t >= 0) {
      const once = !a.repeat && a.trigger !== 'loop';
      const doPath = (tt: number) => {
        if (!this.path || !a.path) return;
        const d = Math.max(0.3, a.path.duration);
        const u = once ? Math.min(1, tt / d) : (tt / d) % 1;
        const p = this.path.at(u);
        px = p.x;
        py = p.y;
        pz = p.z;
        if (a.path.face && (p.dx || p.dy)) face = Math.atan2(-p.dy, p.dx);
      };
      if (a.order === 'chain') {
        const parts = this.chainParts(a);
        const total = parts.reduce((s, p) => s + p.d, 0);
        if (total > 0) {
          let tt = once ? Math.min(t, total - 1e-3) : t % total;
          for (const p of parts) {
            if (tt < p.d) {
              if (p.kind === 'clip') this.clip?.seek(tt, false);
              else if (p.kind === 'move') applyMove(pose, a.moves[p.i], tt - a.moves[p.i].delay, true);
              else doPath(tt);
              break;
            }
            tt -= p.d;
          }
        }
      } else {
        this.clip?.seek(t, !once);
        for (const m of a.moves) applyMove(pose, m, t - m.delay, once);
        doPath(t);
      }
      if (a.trigger === 'tilt') {
        // the tablet's lean also steers the model directly
        pose.rock += i.tilt.x * 0.5;
        pose.spin += i.tilt.x * 0.8;
      }
    } else if (this.clip) this.clip.seek(0, false);

    // drawn paths are in page space (y down): turn them into the layer's frame
    const rot = ((i.page?.rot ?? 0) * Math.PI) / 180, sc = i.page?.scale ?? 1;
    const c = Math.cos(rot), s = Math.sin(rot);
    const lx = (px * c + py * s) / sc, ly = (px * s - py * c) / sc;
    this.animG.position.set(pose.dx + lx, pose.dy + ly, pose.dz + pz);
    this.animG.rotation.set(0, 0, face);
    this.animG.scale.setScalar(pose.scale);
    this.rockG.rotation.set(0, 0, pose.rock);
    this.spinG.rotation.set(0, pose.spin, 0);

    // unfold: flat in the page while the book is shut, standing when it lies open
    const e = smooth(0.04, 0.92, i.open);
    const flat = l.unfold ? Math.max(0.001, e) : 1;
    let ix = 1, ox = 0, oy = 0;
    if (l.outOfEdges && i.page) {
      // pieces reaching past the page fold back inside it as the book closes
      const pg = i.page;
      const hw = (this.size.x * pg.scale) / 2, hh = (this.size.y * pg.scale) / 2;
      const fs = Math.min(1, (pg.w * 0.96) / (2 * hw), (pg.h * 0.96) / (2 * hh));
      const cx = Math.min(Math.max(pg.x, fs * hw + pg.w * 0.02), pg.w * 0.98 - fs * hw);
      const cy = Math.min(Math.max(pg.y, fs * hh + pg.h * 0.02), pg.h * 0.98 - fs * hh);
      const k = 1 - e;
      ix = 1 + (fs - 1) * k;
      const dxp = (cx - pg.x) * k, dyp = (cy - pg.y) * k;     // page space, y down
      ox = (dxp * c + dyp * s) / sc;
      oy = (dxp * s - dyp * c) / sc;
    }
    this.unfoldG.position.set(ox, oy, 0);
    this.unfoldG.scale.set(ix, ix, flat * ix);
  }

  dispose() {
    this.clip?.dispose();
    // geometry and materials belong to the shared template (except for skinned clones)
  }
}
