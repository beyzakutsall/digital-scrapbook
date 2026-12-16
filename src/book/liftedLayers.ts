// Pieces that stand off the page in 3D: each is a rigid card floating at its height above
// the paper it is stuck to (a curling leaf or a page lying flat), with a soft shadow on
// that paper. Their pictures come from the layer rasterizer.

import * as THREE from 'three';
import type { Lifted } from './composer';
import { SUN } from './composer';
import { shadowMaterial } from './contactShadows';

/** Where a point of the paper is and which way it faces (world space, CSS px). */
export interface SurfaceFrame {
  p: THREE.Vector3;
  /** page-right direction, page-up direction, out of the paper */
  x: THREE.Vector3;
  y: THREE.Vector3;
  z: THREE.Vector3;
}

/** Maps a page-local point (units) to a frame on the surface it lies on. */
export type Surface = (x: number, y: number) => SurfaceFrame;

interface Card {
  spec: Lifted;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh | null;
  version: number;
}

export class LiftedSet {
  group = new THREE.Group();
  private cards: Card[] = [];
  private k: number;

  constructor(items: Lifted[], k: number) {
    this.k = k;
    for (const spec of items) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({
        transparent: true, alphaTest: 0.02, side: THREE.DoubleSide,
      }));
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.group.add(mesh);
      this.cards.push({ spec, mesh, shadow: null, version: -1 });
    }
    this.sync();
  }

  get size() {
    return this.cards.length;
  }

  /** Picks up pictures that arrived since last time. */
  sync() {
    for (const c of this.cards) {
      const r = c.spec.raster;
      if (!r || c.version === 1) continue;
      const tex = new THREE.CanvasTexture(r.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = c.mesh.material as THREE.MeshLambertMaterial;
      mat.map?.dispose();
      mat.map = tex;
      mat.needsUpdate = true;
      const l = c.spec.layer;
      const w = (l.w + 2 * r.pad) * this.k * c.spec.scale, h = (l.h + 2 * r.pad) * this.k * c.spec.scale;
      c.mesh.scale.set(w, h, 1);
      const lift = c.spec.lift;
      const blur = (1 + lift * 0.95) * r.scale * 0.6;
      c.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMaterial(r.canvas, blur, Math.max(0.2, 0.42 - lift * 0.004)));
      c.shadow.scale.set(w, h, 1);
      c.shadow.renderOrder = 2;
      this.group.add(c.shadow);
      c.version = 1;
    }
  }

  /** Places every card on its surface (call each frame while the paper moves). */
  place(surfaceFor: (side: 0 | 1) => Surface | null, tilt = { x: 0, y: 0 }) {
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    for (const c of this.cards) {
      const surf = surfaceFor(c.spec.side);
      const ready = c.version === 1;
      c.mesh.visible = !!surf && ready;
      if (c.shadow) c.shadow.visible = c.mesh.visible;
      if (!surf || !ready) continue;
      const f = surf(c.spec.x, c.spec.y);
      const lift = c.spec.lift * this.k;
      m.makeBasis(f.x, f.y, f.z);
      rot.makeRotationZ((-c.spec.rot * Math.PI) / 180);
      m.multiply(rot);
      // a pop-dot sways a touch against the paper when the tablet tilts
      const sway = c.spec.layer.mount === 'popDot' ? lift * 0.35 : 0;
      const pos = f.p.clone()
        .addScaledVector(f.z, lift + 0.6)
        .addScaledVector(f.x, tilt.x * sway)
        .addScaledVector(f.y, -tilt.y * sway);
      c.mesh.matrixAutoUpdate = false;
      c.mesh.matrix.copy(m).setPosition(pos).scale(c.mesh.scale);
      if (c.shadow) {
        // pushed away from the light by the height; leans further when the tablet tilts
        const dx = (SUN.x - tilt.x * 0.6) * lift, dy = (SUN.y - tilt.y * 0.6) * lift;
        const sp = f.p.clone().addScaledVector(f.z, 0.35).addScaledVector(f.x, dx).addScaledVector(f.y, -dy);
        c.shadow.matrixAutoUpdate = false;
        c.shadow.matrix.copy(m).setPosition(sp).scale(c.shadow.scale);
      }
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.MeshBasicMaterial | undefined;
      mat?.map?.dispose();
      mat?.dispose();
    });
  }
}

/** A page lying flat: left (x from −W to 0) or right (0 to W) of the gutter, at height z. */
export function flatSurface(side: 0 | 1, W: number, H: number, k: number, z = 0): Surface {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  return (x, y) => ({ p: new THREE.Vector3((side ? 0 : -W) + x * k, H / 2 - y * k, z), x: X, y: Y, z: Z });
}
