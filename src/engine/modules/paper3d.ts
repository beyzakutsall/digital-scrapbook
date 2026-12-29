// Shared bits for page modules drawn in 3D (the opening paper flower, the crumpled note).
// One off-screen WebGL renderer with soft shadows serves every such module on the page:
// each one keeps a plain 2D canvas and the renderer's picture is copied into it, so a
// page can hold many of them on one GPU context, and page pictures (taken for turning)
// see an ordinary canvas.

import * as THREE from 'three';

let R: THREE.WebGLRenderer | null = null;

export function paperRenderer() {
  if (!R) {
    const c = document.createElement('canvas');
    R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.NoToneMapping;
    R.setPixelRatio(1);
    R.setClearColor(0x000000, 0);
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
  }
  return R;
}

/** Renders `scene` into the module's 2D canvas (same size as the canvas). */
export function drawInto(target: HTMLCanvasElement, scene: THREE.Scene, cam: THREE.Camera) {
  const r = paperRenderer();
  const size = r.getSize(new THREE.Vector2());
  if (size.x !== target.width || size.y !== target.height) r.setSize(target.width, target.height, false);
  r.render(scene, cam);
  const g = target.getContext('2d')!;
  g.clearRect(0, 0, target.width, target.height);
  g.drawImage(r.domElement, 0, 0);
}

/** Canvas pixels per page unit: sharp on the tablet without drawing huge pictures. */
export const resFor = (w: number, h: number) => Math.max(1, Math.min(2, 1400 / Math.max(w, h, 1)));

/** A small deterministic random source. */
export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

let grain: THREE.Texture | null = null;
/** Paper fibre as a normal map: soft bumps with a few longer fibres, tiling. */
export function grainNormals() {
  if (grain) return grain;
  const N = 256;
  const hgt = new Float32Array(N * N);
  const rnd = rng(7);
  for (let i = 0; i < N * N; i++) hgt[i] = rnd();
  // blur once so it reads as pulp, not noise
  const b = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += hgt[((y + dy + N) % N) * N + ((x + dx + N) % N)];
    b[y * N + x] = s / 9;
  }
  // fibres
  for (let f = 0; f < 140; f++) {
    let x = rnd() * N, y = rnd() * N;
    const a = rnd() * Math.PI * 2, len = 10 + rnd() * 30;
    for (let t = 0; t < len; t++) {
      x += Math.cos(a + Math.sin(t * 0.3) * 0.3);
      y += Math.sin(a + Math.sin(t * 0.3) * 0.3);
      const i = ((Math.round(y) % N + N) % N) * N + ((Math.round(x) % N + N) % N);
      b[i] += 0.35;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = b[y * N + ((x + 1) % N)] - b[y * N + ((x - 1 + N) % N)];
    const dy = b[((y + 1) % N) * N + x] - b[((y - 1 + N) % N) * N + x];
    const nx = -dx * 2, ny = -dy * 2, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const o = (y * N + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255;
    img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255;
    img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grain = new THREE.CanvasTexture(c);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.NoColorSpace;
  return grain;
}

/** Soft daylight from the top left (as on the rest of the page) with a shadow on the paper. */
export function daylight(scene: THREE.Scene, reach: number) {
  scene.add(new THREE.HemisphereLight(0xfff6ef, 0xeed6cf, 1.45));
  const key = new THREE.DirectionalLight(0xfff1e6, 1.6);
  key.position.set(-reach * 1.9, reach * 2.3, reach * 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -reach * 1.5;
  sc.right = sc.top = reach * 1.5;
  sc.near = reach * 0.5;
  sc.far = reach * 12;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.015 * reach;
  key.shadow.radius = 6;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffeae4, 0.3);
  fill.position.set(reach * 0.4, -reach, reach * 6);
  scene.add(fill);
  // the page itself only shows the shadows that fall on it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(reach * 8, reach * 8), new THREE.ShadowMaterial({ color: 0x3a2018, opacity: 0.32 }));
  floor.receiveShadow = true;
  scene.add(floor);
  return { key, floor };
}

/** Draws an image into a square canvas "cover"-fitted (centre crop). */
export function coverDraw(g: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const iw = (img as HTMLImageElement).naturalWidth || img.width, ih = (img as HTMLImageElement).naturalHeight || img.height;
  if (!iw || !ih) return;
  const k = Math.max(w / iw, h / ih);
  const dw = iw * k, dh = ih * k;
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = url;
  });
}

/** Mixes two #rrggbb colours. */
export function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => {
    const s = h.replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = p(a), [r2, g2, b2] = p(b);
  const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${h(mix(r1, r2, t))}${h(mix(g1, g2, t))}${h(mix(b1, b2, t))}`;
}
