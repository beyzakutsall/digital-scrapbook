// Paper-engineered pop-ups for the 3D stage: the box pleat (a box with walls glued to both
// pages and a creased front), and the shadow box / accordion tunnel (cut-out layers
// standing one behind the other inside a frame of walls or folding bellows). Shapes come
// from the fold solver; every face is lit, so each side of a box has its own tone, and
// tilting the tablet turns the whole structure a little to show its depth.

import * as THREE from 'three';
import type { Popup, PopupPiece } from '../../model/types';
import { bellows, boxPleat, layerDepths, openness } from './folds';

export interface PopupTexturesLike { get(assetId: string): THREE.Texture | null }

/** What the stage needs from any pop-up. */
export interface Rig {
  group: THREE.Group;
  readonly targets: THREE.Object3D[];
  readonly reach: number;
  open: number;
  poke(mesh: THREE.Object3D): void;
  layout(phiR: number, phiL: number, dt: number, tilt: { x: number; y: number }, wedge?: unknown): void;
  dispose(): void;
  /** Which piece (index into spec.pieces) a mesh shows, for dragging pieces in the editor. */
  pieceOf?(mesh: THREE.Object3D): number;
}

/** A quad whose four corners are set each frame (uv 0..1 or a slice of it). */
function quad(mat: THREE.Material, u0 = 0, u1 = 1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u0, 0, u1, 0, u1, 1, u0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function setQuad(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const g = m.geometry as THREE.BufferGeometry;
  const p = g.attributes.position as THREE.BufferAttribute;
  p.setXYZ(0, a.x, a.y, a.z);
  p.setXYZ(1, b.x, b.y, b.z);
  p.setXYZ(2, c.x, c.y, c.z);
  p.setXYZ(3, d.x, d.y, d.z);
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

const paperMat = (color: string, tex?: THREE.Texture | null) =>
  new THREE.MeshLambertMaterial({ color, map: tex ?? null, side: THREE.DoubleSide });

// ---------------------------------------------------------------------------------------

/** A box standing across the gutter; its front art runs over both halves of the crease. */
export class BoxPleatRig implements Rig {
  group = new THREE.Group();
  open = 1;
  private faces: THREE.Mesh[];
  private spec: Popup;
  private k: number;
  private h: number;
  private wobble = 0;
  private vel = 0;

  constructor(spec: Popup, pageH: number, k: number, textures: PopupTexturesLike) {
    this.spec = spec;
    this.k = k;
    this.h = pageH;
    const p = spec.params as { color?: string; wall?: string };
    const art = spec.pieces[0] ? textures.get(spec.pieces[0].assetId) : null;
    const wall = paperMat(p.wall ?? '#e9dcc6');
    const front = paperMat(art ? '#ffffff' : (p.color ?? '#d65a4a'), art);
    this.faces = [quad(wall), quad(front, 0, 0.5), quad(front, 0.5, 1), quad(wall)];
    for (const f of this.faces) this.group.add(f);
  }

  get targets() {
    return this.faces;
  }

  get reach() {
    const p = this.spec.params as { a?: number; d?: number };
    return (2 * (p.a ?? 90) + (p.d ?? 120)) * this.k;
  }

  poke() {
    this.vel += 3;
  }

  pieceOf() {
    return 0;
  }

  layout(phiR: number, phiL: number, dt: number, tilt: { x: number; y: number }) {
    const p = this.spec.params as { a?: number; d?: number; h?: number };
    const k = this.k;
    this.open = openness(phiR, phiL);
    this.vel += (-40 * this.wobble - 4 * this.vel) * dt;
    this.wobble += this.vel * dt;
    const a = (p.a ?? 90) * k, d = (p.d ?? 120) * k, h = (p.h ?? 160) * k;
    const y0 = this.h / 2 - this.spec.y * k, y1 = y0 + h;
    const pts = boxPleat(phiR, phiL, a, d).map((q) => [q.x, q.z] as const);
    const v = (i: number, y: number) => new THREE.Vector3(pts[i][0], y, pts[i][1] + 0.6);
    for (let i = 0; i < 4; i++) setQuad(this.faces[i], v(i, y0), v(i + 1, y0), v(i + 1, y1), v(i, y1));
    // the box leans a touch with the tablet, so its sides catch the light
    this.group.rotation.set(-tilt.y * 0.22, tilt.x * 0.3 + this.wobble * 0.05, 0);
    this.group.visible = this.open > 0.01;
  }

  dispose() {
    disposeGroup(this.group);
  }
}

// ---------------------------------------------------------------------------------------

/**
 * Cut-out layers standing one behind another in a frame. `params.x` places the box on a
 * page (page units from the gutter, + right page, − left page); the first piece is the
 * back, the last the front. With `bellows` the sides fold like an accordion (tunnel book).
 */
export class ShadowBoxRig implements Rig {
  group = new THREE.Group();
  open = 1;
  private box = new THREE.Group();
  private layers: { mesh: THREE.Mesh; spec: PopupPiece }[] = [];
  private walls: THREE.Mesh[] = [];
  private spec: Popup;
  private k: number;
  private h: number;
  private swing = 0;
  private vel = 0;

  constructor(spec: Popup, pageH: number, k: number, textures: PopupTexturesLike) {
    this.spec = spec;
    this.k = k;
    this.h = pageH;
    const p = spec.params as { wall?: string; bellows?: boolean };
    for (const piece of spec.pieces) {
      const tex = textures.get(piece.assetId);
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
      this.box.add(mesh);
      this.layers.push({ mesh, spec: piece });
    }
    const wall = paperMat(p.wall ?? '#efe4d0');
    const sides = p.bellows ? 2 * 4 * 2 : 4;   // bellows: 4 panels on each side, left and right
    for (let i = 0; i < sides + (p.bellows ? 2 : 0); i++) {
      const m = quad(wall);
      this.walls.push(m);
      this.box.add(m);
    }
    this.group.add(this.box);
  }

  get targets() {
    return this.layers.map((l) => l.mesh);
  }

  get reach() {
    const p = this.spec.params as { x?: number; w?: number };
    return (Math.abs(p.x ?? 0) + (p.w ?? 500) / 2) * this.k;
  }

  pieceOf(mesh: THREE.Object3D) {
    return this.layers.findIndex((l) => l.mesh === mesh);
  }

  poke() {
    this.vel += 2.5;
  }

  layout(phiR: number, phiL: number, dt: number, tilt: { x: number; y: number }) {
    const p = this.spec.params as { x?: number; w?: number; h?: number; depth?: number; bellows?: boolean };
    const k = this.k;
    this.open = openness(phiR, phiL);
    this.vel += (-30 * this.swing - 3 * this.vel) * dt;
    this.swing += this.vel * dt;
    const x = (p.x ?? 0) * k, w = (p.w ?? 500) * k, h = (p.h ?? 600) * k, depth = (p.depth ?? 160) * k;
    const yc = this.h / 2 - this.spec.y * k;
    // a box on the left page turns with it
    this.group.rotation.set(0, x < 0 ? Math.PI - phiL : -phiR, 0);
    this.box.position.set(x, yc, 0.6);
    // tilting the tablet turns the box so the layers slide against each other
    this.box.rotation.set(-tilt.y * 0.35, tilt.x * 0.4 + this.swing * 0.04, 0);
    const zs = layerDepths(this.layers.length, depth, this.open);
    this.layers.forEach((l, i) => {
      const s = l.spec;
      l.mesh.scale.set(s.w * k, s.h * k, 1);
      l.mesh.position.set(s.x * k, -s.y * k, zs[i] + 0.5 + i * 0.3);
      l.mesh.rotation.set(0, 0, ((s.rot ?? 0) * Math.PI) / 180);
      l.mesh.visible = this.open > 0.01;
    });
    const top = zs[zs.length - 1] ?? 0;
    const V = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
    const hw = w / 2, hh = h / 2;
    let i = 0;
    // top and bottom walls
    setQuad(this.walls[i++], V(-hw, hh, 0), V(hw, hh, 0), V(hw, hh, top), V(-hw, hh, top));
    setQuad(this.walls[i++], V(-hw, -hh, 0), V(hw, -hh, 0), V(hw, -hh, top), V(-hw, -hh, top));
    if (p.bellows) {
      // accordion sides: zigzag panels that fold out as the box flattens
      const folds = bellows(0, top, 4, depth / 4 + 2 * k);
      for (const side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const a = folds[f], b = folds[f + 1];
          const xa = side * (hw + a.out), xb = side * (hw + b.out);
          setQuad(this.walls[i++], V(xa, -hh, a.z), V(xb, -hh, b.z), V(xb, hh, b.z), V(xa, hh, a.z));
        }
      }
      // (spare quads stay collapsed)
      while (i < this.walls.length) setQuad(this.walls[i++], V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0));
    } else {
      setQuad(this.walls[i++], V(-hw, -hh, 0), V(-hw, hh, 0), V(-hw, hh, top), V(-hw, -hh, top));
      setQuad(this.walls[i++], V(hw, -hh, 0), V(hw, hh, 0), V(hw, hh, top), V(hw, -hh, top));
    }
    for (const m of this.walls) m.visible = this.open > 0.01;
  }

  dispose() {
    disposeGroup(this.group);
  }
}

function disposeGroup(g: THREE.Group) {
  const seen = new Set<THREE.Material>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | undefined;
    if (mat && !seen.has(mat)) {
      seen.add(mat);
      mat.dispose();
    }
  });
}
