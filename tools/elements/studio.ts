// The photo studio for the app's own scrapbook elements: objects built in code are lit
// like a product shot (soft window light from the top left, a little room reflection),
// photographed straight from above onto a transparent background with their soft
// shadow, and saved as pictures. Everything here is drawn for this app (original, CC0).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let R: THREE.WebGLRenderer | null = null;
let ENV: THREE.Texture | null = null;

export function renderer() {
  if (!R) {
    const c = document.createElement('canvas');
    R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.NeutralToneMapping;
    R.toneMappingExposure = 1.05;
    R.setClearColor(0x000000, 0);
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.VSMShadowMap;
    const pm = new THREE.PMREMGenerator(R);
    ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return R;
}

export interface ShotOpts {
  /** Picture size of the longest side, in pixels. */
  px?: number;
  /** How strong the shadow on the paper is (0 = none). */
  shadow?: number;
  /** Light direction tweak: higher = more raking light. */
  rake?: number;
  /** Room reflections (shiny things want more). */
  env?: number;
  exposure?: number;
  /** Keep exactly this frame (scene units, centred) instead of fitting the object. */
  frame?: { w: number; h: number };
}

/** Photographs `obj` (lying on the z = 0 plane, up is +z) from straight above. */
export function shot(obj: THREE.Object3D, o: ShotOpts = {}): HTMLCanvasElement {
  const r = renderer();
  r.toneMappingExposure = o.exposure ?? 0.95;
  const scene = new THREE.Scene();
  scene.environment = ENV;
  scene.environmentIntensity = o.env ?? 0.55;
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const size = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.y);
  // room for the shadow, which falls further from taller things
  const pad = span * 0.1 + Math.max(0, box.max.z) * 0.6;
  const fw = o.frame?.w ?? size.x + pad * 2, fh = o.frame?.h ?? size.y + pad * 2;
  const cx = o.frame ? 0 : ctr.x, cy = o.frame ? 0 : ctr.y;
  // soft window light from the top left, a fill from the front, a little warm bounce
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xe9dccb, 0.55));
  const rake = o.rake ?? 1;
  const key = new THREE.DirectionalLight(0xfff4e8, 2.1);
  key.position.set(cx - span * 1.1 * rake, cy + span * 1.4 * rake, span * 3);
  key.target.position.set(cx, cy, 0);
  key.castShadow = (o.shadow ?? 1) > 0;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -span * 2;
  sc.right = sc.top = span * 2;
  sc.near = span * 0.5;
  sc.far = span * 10;
  sc.updateProjectionMatrix();
  key.shadow.radius = 14;
  key.shadow.blurSamples = 24;
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(cx + span, cy - span * 0.6, span * 3);
  scene.add(fill);
  if ((o.shadow ?? 1) > 0) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(span * 6, span * 6), new THREE.ShadowMaterial({ color: 0x2a1a10, opacity: 0.3 * (o.shadow ?? 1) }));
    floor.position.set(cx, cy, box.min.z - 0.001);
    floor.receiveShadow = true;
    scene.add(floor);
  }
  obj.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  const px = o.px ?? 1000;
  const W = Math.round(fw >= fh ? px : (px * fw) / fh), H = Math.round(fh >= fw ? px : (px * fh) / fw);
  r.setSize(W, H, false);
  const cam = new THREE.OrthographicCamera(-fw / 2, fw / 2, fh / 2, -fh / 2, 0.1, span * 20);
  cam.position.set(cx, cy, Math.max(size.z, 1) + span * 4);
  cam.lookAt(cx, cy, 0);
  r.render(scene, cam);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  out.getContext('2d')!.drawImage(r.domElement, 0, 0);
  scene.remove(obj);
  return out;
}

// ---- procedural textures -------------------------------------------------------------------

export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Normal map from a grey height picture (white = high). */
export function normalFrom(height: HTMLCanvasElement, strength = 2) {
  const W = height.width, H = height.height;
  const src = height.getContext('2d')!.getImageData(0, 0, W, H).data;
  const out = canvas(W, H);
  const g = out.getContext('2d')!;
  const img = g.createImageData(W, H);
  const v = (x: number, y: number) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (v(x + 1, y) - v(x - 1, y)) * strength, dy = (v(x, y + 1) - v(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const o = (y * W + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[o + 1] = (dy / l * 0.5 + 0.5) * 255;
    img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(out, false);
}

/** Speckle and fibres for paper or card, in a grey height picture. */
export function paperHeight(W: number, H: number, seed: number, fibres = 600, grain = 0.12) {
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let i = 0; i < (W * H) / 30; i++) {
    const v = 128 + (r() - 0.5) * 255 * grain;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  g.filter = 'blur(0.6px)';
  g.drawImage(c, 0, 0);
  g.filter = 'none';
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.lineWidth = 1;
  for (let i = 0; i < fibres; i++) {
    let x = r() * W, y = r() * H, a = r() * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 14; s++) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 2.5; y += Math.sin(a) * 2.5; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

/** A soft mottled colour picture, as paper or dyed card looks up close. */
export function mottled(W: number, H: number, color: string, seed: number, amount = 0.06) {
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let i = 0; i < 60; i++) {
    const x = r() * W, y = r() * H, rad = (0.05 + r() * 0.25) * Math.max(W, H);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.5;
    gr.addColorStop(0, dark ? `rgba(60,40,20,${amount})` : `rgba(255,255,255,${amount})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < (W * H) / 40; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,40,20,0.05)';
    g.fillRect(r() * W, r() * H, 1, 1);
  }
  return c;
}

export const mat = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ roughness: 0.8, metalness: 0, ...o });

/** A thin flat piece cut to `shape`, with a little thickness and paper edges. */
export function cutPiece(shape: THREE.Shape, thick: number, face: THREE.Material, edge: THREE.Material, uvBox?: { x: number; y: number; w: number; h: number }) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.25, bevelSize: thick * 0.25, bevelSegments: 2, curveSegments: 24 });
  if (uvBox) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - uvBox.x) / uvBox.w, (p.getY(i) - uvBox.y) / uvBox.h);
  }
  return new THREE.Mesh(g, [face, edge]);
}

/** A rope or wire along points (a tube with a twist texture if given). */
export function tube(pts: THREE.Vector3[], radius: number, material: THREE.Material, segs = 200, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 16, closed), material);
}

/** Twisted string: diagonal stripes of light and dark fibre. */
export function twineTexture(color: string, seed = 1) {
  const c = canvas(64, 512);
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 512);
  const r = rng(seed);
  for (let y = -64; y < 576; y += 16) {
    g.strokeStyle = 'rgba(40,25,10,0.35)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 48); g.stroke();
    g.strokeStyle = 'rgba(255,240,215,0.25)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, y + 7); g.lineTo(64, y + 55); g.stroke();
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,210,.18)' : 'rgba(40,25,10,.18)'; g.fillRect(r() * 64, r() * 512, 1, 3); }
  const t = tex(c);
  t.repeat.set(1, 12);
  return t;
}

/** Turns a canvas into a PNG blob trimmed to its content. */
export function trim(c: HTMLCanvasElement, pad = 6) {
  const g = c.getContext('2d')!;
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (d[(y * c.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < x0) return c;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1);
  o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
