// three.js stage for the two-page book: the turning leaf (real curling paper with the
// page snapshots on both sides), the pages lying under it, soft shadows, and the paper
// pop-ups standing in the gutter (folded-page vase + bouquet, V-fold cards, tunnels).
//
// Units are CSS pixels of the book as shown; the camera is placed so the z = 0 plane
// lines up pixel-for-pixel with the DOM spread underneath. Between turns the DOM shows
// the live, interactive pages and this canvas only draws the pop-ups on top.

import * as THREE from 'three';
import { curlPoint, profile, spineAngle, type CurlParams, type Silhouette } from './curl';
import type { Popup, PopupPiece } from '../model/types';
import type { Lifted } from './composer';
import { LiftedSet, flatSurface, type Surface } from './liftedLayers';
import { BoxPleatRig, ShadowBoxRig, type Rig } from './paper-eng/rigs';
import { ModelSet, type ModelItem } from './modelSet';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const SEG_X = 44;
const SEG_Y = 14;
const ROWS = 24;

export interface PopupTextures {
  get(assetId: string): THREE.Texture | null;
}

function paperBookTexture(): THREE.CanvasTexture {
  // a page from an old novel: cream paper with rows of grey "text"
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f1e3';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = `rgba(120,100,70,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  g.fillStyle = 'rgba(60,50,40,0.42)';
  for (let y = 26; y < 500; y += 11) {
    let x = 18;
    while (x < 238) {
      const w = 6 + Math.random() * 26;
      if (x + w > 238) break;
      g.fillRect(x, y, w, 3);
      x += w + 4;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** One pop-up standing in the gutter. */
class PopupRig implements Rig {
  group = new THREE.Group();
  private strips: THREE.Mesh[] = [];
  private pieces: { mesh: THREE.Mesh; stem: THREE.Mesh | null; spec: PopupPiece; swing: number; vel: number }[] = [];
  private spec: Popup;
  private h: number;          // page height (px)
  private k: number;          // px per page unit
  private time = 0;
  open = 1;

  constructor(spec: Popup, pageH: number, k: number, paperTex: THREE.Texture, textures: PopupTextures) {
    this.spec = spec;
    this.h = pageH;
    this.k = k;
    const p = spec.params as { strips?: number; silhouette?: Silhouette; height?: number; radius?: number; color?: string };
    if (spec.type === 'vase') {
      const n = p.strips ?? 28;
      const mat = new THREE.MeshLambertMaterial({ map: paperTex, side: THREE.DoubleSide, color: p.color ?? '#ffffff' });
      const idx: number[] = [];
      for (let r = 0; r < ROWS; r++) {
        const a = r * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      for (let i = 0; i < n; i++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 6), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 4), 2));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        this.strips.push(m);
        this.group.add(m);
      }
    }
    for (const piece of spec.pieces) {
      const tex = textures.get(piece.assetId);
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(piece.w * k, piece.h * k), mat);
      mesh.castShadow = true;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.35 });
      let stem: THREE.Mesh | null = null;
      if (spec.type === 'vase') {
        stem = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#4f7a3a' }));
        stem.castShadow = true;
        this.group.add(stem);
      }
      this.group.add(mesh);
      this.pieces.push({ mesh, stem, spec: piece, swing: 0, vel: 0 });
    }
  }

  /** Hit-test target meshes for taps. */
  get targets() {
    return this.pieces.map((p) => p.mesh);
  }

  pieceOf(mesh: THREE.Object3D) {
    return this.pieces.findIndex((p) => p.mesh === mesh);
  }

  poke(mesh: THREE.Object3D) {
    const p = this.pieces.find((x) => x.mesh === mesh);
    if (p) p.vel += (Math.random() > 0.5 ? 1 : -1) * 5;
    else for (const q of this.pieces) q.vel += (Math.random() - 0.5) * 4;
  }

  /**
   * Lay the pop-up out between the two surfaces it is glued to: the right-hand page
   * leaves the gutter at angle φR and the left-hand page at φL (0 = flat right, π = flat left).
   */
  /** Largest distance of the fan from the gutter (px), for keeping it inside a curled leaf. */
  get reach() {
    const p = this.spec.params as { radius?: number };
    return (p.radius ?? 260) * this.k * 1.05;
  }

  layout(phiR: number, phiL: number, dt: number, tilt: { x: number; y: number },
    wedge?: { lo: (r: number) => number; hi: (r: number) => number }) {
    this.time += dt;
    const k = this.k;
    const open = Math.max(0, Math.min(1, (phiL - phiR) / Math.PI));
    this.open = open;
    const p = this.spec.params as { silhouette?: Silhouette; height?: number; radius?: number };
    const height = (p.height ?? 700) * k;
    const radius = (p.radius ?? 260) * k;
    const yBottom = this.h / 2 - this.spec.y * k;          // world y of the vase foot
    const mid = (phiR + phiL) / 2;
    const dir = (phi: number) => new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));

    // ---- the folded-page fan --------------------------------------------------------
    const sil = p.silhouette ?? 'vase';
    this.strips.forEach((m, i) => {
      // alternate strips are folded in a little, like the real folded-page vases
      const phi = phiR + ((i + 0.5) / this.strips.length) * (phiL - phiR);
      const d = dir(phi);
      const inset = i % 2 ? 0.93 : 1;
      const g = m.geometry as THREE.BufferGeometry;
      const pos = g.attributes.position as THREE.BufferAttribute;
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let r = 0; r <= ROWS; r++) {
        const u = r / ROWS;
        const rad = profile(sil, u) * radius * inset;
        const y = yBottom + u * height;
        pos.setXYZ(r * 2, 0, y, 0.6);
        pos.setXYZ(r * 2 + 1, d.x * rad, y, d.z * rad + 0.6);
        uv.setXY(r * 2, i / this.strips.length, u);
        uv.setXY(r * 2 + 1, i / this.strips.length + (rad / radius) * 0.35, u);
      }
      pos.needsUpdate = true;
      uv.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    });

    // ---- the pieces (flowers, cards) ------------------------------------------------
    const mouthY = yBottom + height;
    const mouthR = profile(p.silhouette ?? 'vase', 1) * radius;
    const outward = dir(mid);                 // "up out of the book" for this opening
    const lateral = dir(mid - Math.PI / 2);   // across the gutter
    const yaw = mid - Math.PI / 2;
    for (const strip of this.strips) strip.visible = open > 0.01;
    this.pieces.forEach((piece, index) => {
      const s = piece.spec;
      const delay = s.delay ?? 0;
      const grow = Math.max(0, Math.min(1, (open - delay) / Math.max(0.15, 1 - delay)));
      const ease = grow * grow * (3 - 2 * grow);
      // spring sway (+ taps)
      const stiffness = 30, damping = 3.2;
      piece.vel += (-stiffness * piece.swing - damping * piece.vel) * dt;
      piece.swing += piece.vel * dt;
      const ambient = Math.sin(this.time * (1.1 + (s.sway ?? 0.5)) + s.x * 0.01) * 0.04 * (s.sway ?? 0.5);
      const sway = piece.swing * 0.08 + ambient + tilt.x * 0.12;

      if (this.spec.type === 'vase') {
        // flower heads rise out of the vase mouth on their stems
        const base = outward.clone().multiplyScalar(mouthR * 0.45);
        base.y = mouthY - height * 0.18;
        let lx = (s.x * k) * (0.35 + 0.65 * ease) + Math.sin(sway) * 40 * k;
        const lz = (mouthR * 0.45 + (26 + 14 * index) * k) * (0.4 + 0.6 * ease);
        let scale = 0.25 + 0.75 * ease;
        if (wedge) {
          // keep the whole flower between the two sheets it is glued to (the leaf
          // curls): slide it across toward the middle, never forward, so the
          // front-to-back order of the bouquet stays; shrink it if the gap is too tight
          const r = Math.max(1, Math.hypot(lx, lz));
          const rr = ((s.rot ?? 0) * Math.PI) / 180;
          const half = 0.5 * (s.w * Math.abs(Math.cos(rr)) + s.h * Math.abs(Math.sin(rr))) * k * scale;
          const m = Math.min(1.2, Math.atan2(half, r)) + 0.04;
          const lo = wedge.lo(r), hi = wedge.hi(r);
          let d = Math.atan2(lx, lz);            // tip angle = mid − d
          if (hi - lo > 2 * m) d = Math.min(mid - (lo + m), Math.max(mid - (hi - m), d));
          else {
            d = mid - (lo + hi) / 2;
            scale *= Math.max(0.15, (hi - lo) / (2 * m));
          }
          lx = Math.tan(Math.max(-1.4, Math.min(1.4, d))) * lz;
        }
        const tip = lateral.clone().multiplyScalar(lx).addScaledVector(outward, lz);
        tip.y = mouthY + s.y * k * ease - tilt.y * 14 * k * ease;
        piece.mesh.position.copy(tip);
        piece.mesh.rotation.set(-0.12 - tilt.y * 0.1, -yaw + tilt.x * 0.15, (s.rot ?? 0) * Math.PI / 180 + sway, 'YXZ');
        piece.mesh.scale.setScalar(scale);
        piece.mesh.visible = ease > 0.02;
        if (piece.stem) {
          const len = base.distanceTo(tip);
          piece.stem.visible = piece.mesh.visible;
          piece.stem.scale.set(3.2 * k + 1, Math.max(1, len), 3.2 * k + 1);
          piece.stem.position.copy(base).add(tip).multiplyScalar(0.5);
          piece.stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(base).normalize());
        }
      } else if (this.spec.type === 'vfold' || this.spec.type === 'parallel') {
        // a card hinged on its bottom edge across the gutter, rising as the pages open
        const elev = (this.spec.type === 'vfold' ? 0.8 : 1.0) * open;
        const hy = yBottom + s.y * k;
        const pivot = new THREE.Vector3(s.x * k, hy, 1);
        piece.mesh.position.set(pivot.x, pivot.y + Math.cos(elev) * piece.spec.h * k * 0.5, Math.sin(elev) * piece.spec.h * k * 0.5 + 1);
        piece.mesh.rotation.set(elev, 0, sway * 0.5);
        piece.mesh.visible = open > 0.02;
      } else {
        // tunnel: layers float at their depth above the gutter
        const depth = (s.delay ?? 0.5) * 120 * k * open;
        piece.mesh.position.set(s.x * k + tilt.x * depth * 0.3, yBottom + s.y * k + tilt.y * depth * 0.3, depth + 1);
        piece.mesh.rotation.set(0, 0, (s.rot ?? 0) * Math.PI / 180 + sway * 0.3);
        piece.mesh.scale.setScalar(0.85 + 0.15 * open);
        piece.mesh.visible = open > 0.02;
      }
    });
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | undefined;
      mat?.dispose();
    });
  }
}

export interface FlipSetup {
  dir: 1 | -1;
  /** Page under the leaf on the left / right while it turns (null = nothing, e.g. before the cover). */
  left: HTMLCanvasElement | null;
  right: HTMLCanvasElement | null;
  front: HTMLCanvasElement;   // leaf side facing up when it lies on the right
  back: HTMLCanvasElement;    // leaf side facing up when it lies on the left
  /** Pop-ups glued between the left page and the leaf, and between the leaf and the right page. */
  popupsLeftOfLeaf: Popup[];
  popupsRightOfLeaf: Popup[];
  /** Pieces standing off: on the leaf's two sides and on the pages lying under it. */
  lifted?: { front: Lifted[]; back: Lifted[]; under: Lifted[] };
  /** 3D models: on the leaf's two sides and on the pages under it. */
  models?: { front: ModelItem[]; back: ModelItem[]; under: ModelItem[] };
}

/** A spread shown still in 3D (the editor's live preview). */
export interface StillSetup {
  left: HTMLCanvasElement | null;
  right: HTMLCanvasElement | null;
  lifted: Lifted[];
  popups: Popup[];
  models?: ModelItem[];
}

export class BookStage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 1, 20000);
  private W = 0;      // one page, px
  private H = 0;
  private k = 1;      // px per page unit
  private viewW = 0;
  private leftPage: THREE.Mesh;
  private leftHinge = new THREE.Group();
  private rightPage: THREE.Mesh;
  private liftFront: LiftedSet | null = null;
  private liftBack: LiftedSet | null = null;
  private liftUnder: LiftedSet | null = null;
  /** 3D models: on the two sides of the turning leaf, and on the pages lying flat. */
  private modelsFront: ModelSet | null = null;
  private modelsBack: ModelSet | null = null;
  private modelsFlat: ModelSet | null = null;
  private rings: THREE.Group | null = null;
  /** Still view (editor preview): left page angle and the orbiting camera. */
  private still = false;
  private phiL = Math.PI;
  private orbit = { yaw: 0, pitch: 0 };
  private D = 1000;
  private shadowCatcher: THREE.Mesh;
  private leaf: THREE.Group;
  private leafGeo: THREE.BufferGeometry;
  private leafFront: THREE.MeshLambertMaterial;
  private leafBack: THREE.MeshLambertMaterial;
  private sun: THREE.DirectionalLight;
  private ambient: THREE.AmbientLight;
  private paperTex = paperBookTexture();
  private rigsLeft: Rig[] = [];   // glued left page ↔ leaf (or the resting spread)
  private rigsRight: Rig[] = [];  // glued leaf ↔ right page
  private curl: CurlParams = { a: 0, bend: 0.9, twist: 0 };
  flipping = false;
  tilt = { x: 0, y: 0 };
  private textures: PopupTextures;

  constructor(canvas: HTMLCanvasElement, textures: PopupTextures, quality: 'high' | 'balanced' | 'battery') {
    this.textures = textures;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: quality !== 'battery', premultipliedAlpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = quality !== 'battery';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    // light tuned so a flat page lit by both comes out at its true colour
    this.ambient = new THREE.AmbientLight(0xffffff, 1.55);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.65);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.sun.shadow.radius = 6;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    // a soft room reflected in shiny 3D models (paper materials ignore it)
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();

    const basic = () => new THREE.MeshBasicMaterial({ transparent: true });
    this.leftPage = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basic());
    this.rightPage = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basic());
    // the shadow catcher only darkens: it must never hide the pages lying under it
    this.shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false }));
    this.shadowCatcher.receiveShadow = true;
    this.shadowCatcher.renderOrder = 1;
    this.shadowCatcher.position.z = 0.2;
    this.leftHinge.add(this.leftPage);
    this.scene.add(this.leftHinge, this.rightPage, this.shadowCatcher);

    this.leafGeo = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
    // alphaTest: windows cut in a page stay see-through while it turns
    this.leafFront = new THREE.MeshLambertMaterial({ side: THREE.FrontSide, alphaTest: 0.5 });
    this.leafBack = new THREE.MeshLambertMaterial({ side: THREE.BackSide, alphaTest: 0.5 });
    const front = new THREE.Mesh(this.leafGeo, this.leafFront);
    const back = new THREE.Mesh(this.leafGeo, this.leafBack);
    front.castShadow = back.castShadow = true;
    this.leaf = new THREE.Group();
    this.leaf.add(front, back);
    this.leaf.visible = false;
    this.scene.add(this.leaf);
  }

  /** Size of the canvas (CSS px), the book's page size (px) and px per page unit. */
  resize(viewW: number, viewH: number, pageW: number, pageH: number, k: number) {
    this.viewW = viewW;
    this.W = pageW;
    this.H = pageH;
    this.k = k;
    this.renderer.setSize(viewW, viewH, false);
    const D = Math.max(pageH, pageW) * 3.6;
    this.D = D;
    this.camera.fov = (2 * Math.atan(viewH / 2 / D) * 180) / Math.PI;
    this.camera.aspect = viewW / viewH;
    this.camera.position.set(0, 0, D);
    this.camera.near = D * 0.2;
    this.camera.far = D * 3;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0, 0);

    this.leftPage.scale.set(pageW, pageH, 1);
    this.leftPage.position.set(-pageW / 2, 0, 0);
    this.rightPage.scale.set(pageW, pageH, 1);
    this.rightPage.position.set(pageW / 2, 0, 0);
    this.shadowCatcher.scale.set(pageW * 2.2, pageH * 1.2, 1);

    this.sun.position.set(-pageW * 0.5, pageH * 0.7, D * 0.8);
    this.sun.target.position.set(0, 0, 0);
    // a flat page must come out at exactly its own colour: ambient + sun·cosθ = π (Lambert)
    const ndl = this.sun.position.clone().normalize().z;
    this.ambient.intensity = Math.PI - this.sun.intensity * ndl;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -pageW * 1.3;
    sc.right = pageW * 1.3;
    sc.top = pageH * 0.75;
    sc.bottom = -pageH * 0.75;
    sc.near = 1;
    sc.far = D * 2;
    sc.updateProjectionMatrix();

    // base leaf: x from the spine (0) to the free edge, y centred
    this.leafGeo.dispose();
    this.leafGeo = new THREE.PlaneGeometry(pageW, pageH, SEG_X, SEG_Y);
    this.leafGeo.translate(pageW / 2, 0, 0);
    (this.leaf.children[0] as THREE.Mesh).geometry = this.leafGeo;
    (this.leaf.children[1] as THREE.Mesh).geometry = this.leafGeo;
  }

  private tex(c: HTMLCanvasElement, mirror = false) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (mirror) {
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.x = -1;
      t.offset.x = 1;
    }
    return t;
  }

  private setPlane(m: THREE.Mesh, c: HTMLCanvasElement | null) {
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.map = c ? this.tex(c) : null;
    mat.needsUpdate = true;
    m.visible = !!c;
  }

  private setRigs(left: Popup[], right: Popup[]) {
    for (const r of [...this.rigsLeft, ...this.rigsRight]) {
      this.scene.remove(r.group);
      r.dispose();
    }
    const mk = (p: Popup): Rig => {
      const r = p.type === 'boxpleat' ? new BoxPleatRig(p, this.H, this.k, this.textures)
        : p.type === 'shadowbox' ? new ShadowBoxRig(p, this.H, this.k, this.textures)
          : new PopupRig(p, this.H, this.k, this.paperTex, this.textures);
      this.scene.add(r.group);
      return r;
    };
    this.rigsLeft = left.map(mk);
    this.rigsRight = right.map(mk);
  }

  private setLifted(front: Lifted[], back: Lifted[], under: Lifted[]) {
    for (const s of [this.liftFront, this.liftBack, this.liftUnder]) {
      if (!s) continue;
      this.scene.remove(s.group);
      s.dispose();
    }
    const mk = (items: Lifted[]) => {
      if (!items.length) return null;
      const set = new LiftedSet(items, this.k);
      this.scene.add(set.group);
      return set;
    };
    this.liftFront = mk(front);
    this.liftBack = mk(back);
    this.liftUnder = mk(under);
  }

  private setModels(front: ModelItem[], back: ModelItem[], flat: ModelItem[]) {
    for (const s of [this.modelsFront, this.modelsBack, this.modelsFlat]) {
      if (!s) continue;
      this.scene.remove(s.group);
      s.dispose();
    }
    const mk = (items: ModelItem[]) => {
      if (!items.length) return null;
      const set = new ModelSet(items, this.k, this.W / this.k, this.H / this.k);
      this.scene.add(set.group);
      return set;
    };
    this.modelsFront = mk(front);
    this.modelsBack = mk(back);
    this.modelsFlat = mk(flat);
  }

  /** Starts a model's tap animation (taps come through the DOM page). */
  tapModel(layerId: string) {
    for (const s of [this.modelsFlat, this.modelsFront, this.modelsBack]) if (s?.tap(layerId)) return true;
    return false;
  }

  /** The model under a client point (by layer id). */
  pickModel(clientX: number, clientY: number, rect: DOMRect): string | null {
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    let best: { id: string; d: number } | null = null;
    for (const s of [this.modelsFlat, this.modelsFront, this.modelsBack]) {
      const h = s?.pick(ray);
      if (h && (!best || h.d < best.d)) best = h;
    }
    return best?.id ?? null;
  }

  /** Resting state: only the pop-ups and 3D models of the open spread are drawn (DOM shows the pages). */
  showResting(popups: Popup[], models: ModelItem[] = []) {
    this.flipping = false;
    this.still = false;
    this.leaf.visible = false;
    this.leftPage.visible = this.rightPage.visible = false;
    this.setRigs(popups, []);
    this.setLifted([], [], []);
    this.setModels([], [], models);
    this.setOrbit(0, 0);
    this.setBookAngle(Math.PI);
  }

  /** The editor's live 3D preview: both pages, pieces at their heights, pop-ups standing. */
  showStill(s: StillSetup) {
    this.flipping = false;
    this.still = true;
    this.leaf.visible = false;
    this.setPlane(this.leftPage, s.left);
    this.setPlane(this.rightPage, s.right);
    this.setRigs(s.popups, []);
    this.setLifted([], [], s.lifted);
    this.setModels([], [], s.models ?? []);
  }

  /** Angle of the left page in the still view (π = book lying open flat). */
  setBookAngle(phiL: number) {
    this.phiL = Math.max(Math.PI / 2, Math.min(Math.PI, phiL));
    this.leftHinge.rotation.y = Math.PI - this.phiL;
  }

  /** Orbits the camera around the book (radians); 0, 0 = straight down onto the pages. */
  setOrbit(yaw: number, pitch: number) {
    this.orbit = { yaw, pitch };
    const D = this.D * (yaw || pitch ? 1.12 : 1);
    this.camera.position.set(D * Math.sin(yaw) * Math.cos(pitch), -D * Math.sin(pitch), D * Math.cos(yaw) * Math.cos(pitch));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
  }

  get isStill() {
    return this.still;
  }

  get orbitAngles() {
    return this.orbit;
  }

  /** Re-reads page pictures that were still filling in. */
  refresh() {
    for (const m of [this.leftPage, this.rightPage]) {
      const t = (m.material as THREE.MeshBasicMaterial).map;
      if (t) t.needsUpdate = true;
    }
    for (const mat of [this.leafFront, this.leafBack]) if (mat.map) mat.map.needsUpdate = true;
    this.liftFront?.sync();
    this.liftBack?.sync();
    this.liftUnder?.sync();
  }

  /** A point on the turning leaf and its directions. u: 0 at the spine … 1 at the edge. */
  private leafPoint(u: number, y: number) {
    const [x, z] = curlPoint(this.curl, u, y / this.H, this.W);
    return new THREE.Vector3(x, y, z + 0.8 + Math.sin(this.curl.a) * 2);
  }

  private leafSurface(back: boolean): Surface {
    return (px, py) => {
      const k = this.k, W = this.W;
      const y = this.H / 2 - py * k;
      const du = 0.004, dy = this.H * 0.004;
      const u = Math.min(1 - du, Math.max(du, back ? (W - px * k) / W : (px * k) / W));
      const p = this.leafPoint(u, y);
      const tu = this.leafPoint(u + du, y).sub(this.leafPoint(u - du, y)).normalize();
      const ty = this.leafPoint(u, y + dy).sub(this.leafPoint(u, y - dy)).normalize();
      const n = new THREE.Vector3().crossVectors(tu, ty).normalize();
      const X = back ? tu.negate() : tu;
      const Z = back ? n.negate() : n;
      return { p, x: X, y: new THREE.Vector3().crossVectors(Z, X), z: Z };
    };
  }

  /** Flat pages, the left one turned up on its hinge in the still view. */
  private pageSurface(side: 0 | 1): Surface {
    const flat = flatSurface(side, this.W, this.H, this.k, 0.3);
    if (side === 1 || this.leftHinge.rotation.y === 0) return flat;
    const q = this.leftHinge.quaternion;
    return (x, y) => {
      const f = flat(x, y);
      return { p: f.p.clone().applyQuaternion(q), x: f.x.clone().applyQuaternion(q), y: f.y.clone().applyQuaternion(q), z: f.z.clone().applyQuaternion(q) };
    };
  }

  get hasPopups() {
    return this.rigsLeft.length + this.rigsRight.length > 0 || !!this.rings || !!(this.modelsFlat || this.modelsFront || this.modelsBack);
  }

  /**
   * Ring binding: metal rings arching over the gutter through holes in both pages (the
   * holes themselves are drawn on the pages). Same count and spacing as the holes.
   */
  setRings(on: boolean) {
    if (this.rings) {
      this.scene.remove(this.rings);
      this.rings.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
      ((this.rings.children[0] as THREE.Mesh | undefined)?.material as THREE.Material | undefined)?.dispose();
      this.rings = null;
    }
    if (!on || !this.W) return;
    const n = Math.max(4, Math.round(this.H / 105));
    const gap = this.H / n;
    const R = Math.max(14, this.W * 0.045), tube = Math.max(2, this.W * 0.011) * 0.42;
    const mat = new THREE.MeshPhongMaterial({ color: '#b9c0c6', specular: '#ffffff', shininess: 90 });
    const geo = new THREE.TorusGeometry(R, tube, 10, 28, Math.PI);
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(0, this.H / 2 - gap * (i + 0.5), 0.5);
      m.castShadow = true;
      g.add(m);
    }
    this.rings = g;
    this.scene.add(g);
  }

  beginFlip(f: FlipSetup) {
    this.flipping = true;
    this.setPlane(this.leftPage, f.left);
    this.setPlane(this.rightPage, f.right);
    this.leafFront.map?.dispose();
    this.leafBack.map?.dispose();
    this.leafFront.map = this.tex(f.front);
    this.leafBack.map = this.tex(f.back, true);
    this.leafFront.needsUpdate = this.leafBack.needsUpdate = true;
    this.leaf.visible = true;
    this.setRigs(f.popupsLeftOfLeaf, f.popupsRightOfLeaf);
    this.setLifted(f.lifted?.front ?? [], f.lifted?.back ?? [], f.lifted?.under ?? []);
    this.setModels(f.models?.front ?? [], f.models?.back ?? [], f.models?.under ?? []);
  }

  setCurl(a: number, twist: number, bend = 0.9) {
    this.curl = { a, bend, twist };
  }

  private deformLeaf() {
    const pos = this.leafGeo.attributes.position as THREE.BufferAttribute;
    const W = this.W, H = this.H;
    const lift = Math.sin(this.curl.a);
    for (let iy = 0; iy <= SEG_Y; iy++) {
      for (let ix = 0; ix <= SEG_X; ix++) {
        const i = iy * (SEG_X + 1) + ix;
        const u = ix / SEG_X;
        const y = H / 2 - (iy / SEG_Y) * H;
        const yn = y / H;
        const [x, z] = curlPoint(this.curl, u, yn, W);
        pos.setXYZ(i, x, y, z + 0.8 + lift * 2);
      }
    }
    pos.needsUpdate = true;
    this.leafGeo.computeVertexNormals();
  }

  /** Swaps the pop-ups shown in the still view (live while pieces are dragged). */
  setStillPopups(popups: Popup[]) {
    this.setRigs(popups, []);
  }

  /** The pop-up piece under a client point: which pop-up (by index) and which piece. */
  pickPiece(clientX: number, clientY: number, rect: DOMRect): { popup: number; piece: number } | null {
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    let best: { popup: number; piece: number; d: number } | null = null;
    this.rigsLeft.forEach((r, i) => {
      const hit = ray.intersectObjects(r.targets, false)[0];
      if (hit && (!best || hit.distance < best.d)) best = { popup: i, piece: r.pieceOf?.(hit.object) ?? -1, d: hit.distance };
    });
    return best ? { popup: (best as { popup: number }).popup, piece: (best as { piece: number }).piece } : null;
  }

  /** Hit-test pop-up pieces at a client point. */
  pick(clientX: number, clientY: number, rect: DOMRect) {
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    for (const r of [...this.rigsLeft, ...this.rigsRight]) {
      const hit = ray.intersectObjects(r.targets, false)[0];
      if (hit) {
        r.poke(hit.object);
        return true;
      }
    }
    return false;
  }

  pokeAll() {
    for (const r of [...this.rigsLeft, ...this.rigsRight]) r.poke(r.group);
  }

  render(dt: number) {
    if (!this.viewW) return;
    let phiLeaf = 0;
    if (this.flipping) {
      this.deformLeaf();
      phiLeaf = Math.max(0, Math.min(Math.PI, spineAngle(this.curl)));
      // the leaf's direction (seen from the gutter) at distance r: it curls, so it
      // leans lower further out — pop-ups under it must stay below that line
      const polar = (r: number) => {
        const [x, z] = curlPoint(this.curl, Math.min(1, Math.max(0.02, r / this.W)), 0, this.W);
        return Math.atan2(z, x);
      };
      const wedgeL = { lo: polar, hi: () => Math.PI };
      const wedgeR = { lo: () => 0, hi: polar };
      for (const r of this.rigsLeft) r.layout(phiLeaf, Math.PI, dt, this.tilt, wedgeL);
      for (const r of this.rigsRight) r.layout(0, Math.min(phiLeaf, Math.max(0, polar(r.reach) - 0.03)), dt, this.tilt, wedgeR);
    } else {
      for (const r of this.rigsLeft) r.layout(0, this.phiL, dt, this.tilt);
    }
    if (this.flipping) {
      const front = this.leafSurface(false), back = this.leafSurface(true);
      this.liftFront?.place(() => front, this.tilt);
      this.liftBack?.place(() => back, this.tilt);
    }
    this.liftUnder?.place((side) => this.pageSurface(side), this.tilt);
    // models open with the angle between their page and the page facing it
    if (this.flipping) {
      const front = this.leafSurface(false), back = this.leafSurface(true);
      const shut = (Math.PI - phiLeaf) / Math.PI, open = phiLeaf / Math.PI;
      this.modelsFront?.place(() => front, () => shut, dt, this.tilt);
      this.modelsBack?.place(() => back, () => open, dt, this.tilt);
      this.modelsFlat?.place((side) => this.pageSurface(side), (side) => (side === 0 ? shut : open), dt, this.tilt);
    } else {
      const open = this.phiL / Math.PI;
      this.modelsFlat?.place((side) => this.pageSurface(side), () => open, dt, this.tilt);
    }
    // the light follows the tablet: tilting it moves the sun, so folds and curls change tone
    // (a flat page keeps its exact colour: the ambient makes up for the sun's angle)
    if (this.viewW) {
      this.sun.position.set(-this.W * (0.5 - this.tilt.x * 0.9), this.H * (0.7 - this.tilt.y * 0.9), this.D * 0.8);
      const ndl = this.sun.position.clone().normalize().z;
      this.ambient.intensity = Math.PI - this.sun.intensity * ndl;
    }
    // (tilt parallax is applied to the pop-up pieces, not the camera, so the 3D layer
    // stays pixel-aligned with the live DOM pages underneath)
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.setRigs([], []);
    this.setModels([], [], []);
    this.renderer.dispose();
    this.paperTex.dispose();
  }
}
