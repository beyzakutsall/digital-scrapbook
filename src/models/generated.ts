// Models made from pictures on the page ("3D pop-up'a çevir"):
//  extrude — the picture's outline pushed out into a thick piece of card (picture on the
//            front, plain paper on the back and edges);
//  vfold   — the picture standing on a V-fold over layers of its own silhouette cut from
//            card, like a layered paper-cut;
//  scene   — several pictures placed freely in depth.
// Front faces +z (the reader), top is +y.

import * as THREE from 'three';
import type { ModelGen } from '../model/types';
import { assetUrl, loadImage } from '../lib/assets';

async function picture(assetId: string): Promise<HTMLImageElement> {
  const u = await assetUrl(assetId);
  if (!u) throw new Error('picture missing');
  return loadImage(u);
}

function texture(src: CanvasImageSource) {
  const t = new THREE.Texture(src as HTMLImageElement);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The picture drawn onto a canvas no bigger than `max` px (keeps its aspect). */
function canvasOf(img: HTMLImageElement, max: number) {
  const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round((img.naturalWidth || img.width) * k));
  c.height = Math.max(2, Math.round((img.naturalHeight || img.height) * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// ---- outline tracing ------------------------------------------------------------------------

/**
 * The outer outline of the opaque part of a picture (marching squares on a small grid),
 * as points in 0..1 (x right, y up). Falls back to the full rectangle.
 */
export function traceOutline(c: HTMLCanvasElement, grid = 96): [number, number][] {
  const s = Math.min(1, grid / Math.max(c.width, c.height));
  const gw = Math.max(4, Math.round(c.width * s)), gh = Math.max(4, Math.round(c.height * s));
  const small = document.createElement('canvas');
  small.width = gw + 2;
  small.height = gh + 2;
  const g = small.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(c, 1, 1, gw, gh);
  const data = g.getImageData(0, 0, gw + 2, gh + 2).data;
  const W = gw + 2, H = gh + 2;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 40;
  const rect: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // start at the first opaque cell found scanning rows
  let sx = -1, sy = -1;
  for (let y = 0; y < H && sx < 0; y++) for (let x = 0; x < W; x++) if (on(x, y)) { sx = x; sy = y; break; }
  if (sx < 0) return rect;
  // Moore neighbour tracing around the blob
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const pts: [number, number][] = [];
  let cx = sx, cy = sy, back = 4;
  const guard = W * H * 4;
  for (let n = 0; n < guard; n++) {
    pts.push([cx, cy]);
    let found = false;
    for (let i = 0; i < 8; i++) {
      const d = (back + 1 + i) % 8;
      const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (on(nx, ny)) {
        back = (d + 4) % 8;
        cx = nx;
        cy = ny;
        found = true;
        break;
      }
    }
    if (!found || (cx === sx && cy === sy)) break;
  }
  if (pts.length < 8) return rect;
  const simple = simplify(pts, 0.7);
  if (simple.length < 3) return rect;
  // cells → 0..1, y up; nudge out half a cell so the edge sits on the picture's edge
  return simple.map(([x, y]) => [Math.min(1, Math.max(0, (x - 0.5) / gw)), Math.min(1, Math.max(0, 1 - (y - 0.5) / gh))]);
}

function simplify(p: [number, number][], eps: number): [number, number][] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1, bi = -1;
    const [ax, ay] = p[a], [bx, by] = p[b];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - p[i][1]) - (ax - p[i][0]) * (by - ay)) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > eps && bi > 0) {
      keep[bi] = 1;
      stack.push([a, bi], [bi, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

// ---- builders -------------------------------------------------------------------------------

async function extrude(g: Extract<ModelGen, { kind: 'extrude' }>) {
  const img = await picture(g.assetId);
  const c = canvasOf(img, 1024);
  const outline = traceOutline(c);
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const big = Math.max(g.aw, g.ah);
  const sx = g.aw / big, sy = g.ah / big;
  const depth = Math.max(0.004, g.depth / big);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  // caps: the first half is the back (z = 0), the second the front (z = depth)
  const caps = geo.groups[0];
  const half = Math.floor(caps.count / 6) * 3;
  geo.clearGroups();
  geo.addGroup(caps.start, half, 2);
  geo.addGroup(caps.start + half, caps.count - half, 0);
  geo.addGroup(caps.count, (geo.attributes.position.count - caps.count), 1);
  geo.scale(sx, sy, 1);
  geo.translate(-sx / 2, -sy / 2, -depth / 2);
  const front = new THREE.MeshStandardMaterial({ map: texture(c), transparent: true, alphaTest: 0.35, roughness: 0.8 });
  const edge = new THREE.MeshStandardMaterial({ color: g.edge || '#f3ead8', roughness: 0.95 });
  const back = new THREE.MeshStandardMaterial({ color: g.edge || '#f3ead8', roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, [front, edge, back]);
  const root = new THREE.Group();
  root.add(mesh);
  return root;
}

async function vfold(g: Extract<ModelGen, { kind: 'vfold' }>) {
  const img = await picture(g.assetId);
  const c = canvasOf(img, 1024);
  const big = Math.max(g.aw, g.ah);
  const w = g.aw / big, h = g.ah / big;
  const n = Math.max(1, Math.min(5, Math.round(g.layers)));
  const gap = (g.spacing / big) || 0.08;
  const root = new THREE.Group();
  const stack = new THREE.Group();
  // paper layers behind the picture: its silhouette, a little bigger and darker each time
  const shades = ['#fbf3e4', '#f2dfc4', '#e7c9a4', '#d9b083', '#c99a6b'];
  for (let i = n - 1; i >= 0; i--) {
    let tex: THREE.Texture;
    if (i === 0) tex = texture(c);
    else {
      const s = document.createElement('canvas');
      s.width = c.width;
      s.height = c.height;
      const ctx = s.getContext('2d')!;
      const grow = 1 + i * 0.05;
      ctx.translate(s.width / 2, s.height / 2);
      ctx.scale(1 / (1 + (n - 1) * 0.05) * grow, 1 / (1 + (n - 1) * 0.05) * grow);
      ctx.drawImage(c, -s.width / 2, -s.height / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = shades[(i - 1) % shades.length];
      ctx.fillRect(0, 0, s.width, s.height);
      tex = texture(s);
    }
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    plane.position.z = (n - 1 - i) * gap;
    stack.add(plane);
    // the V-fold tab that holds this layer up: two strips meeting in a crease under it
    const tabMat = new THREE.MeshStandardMaterial({ color: shades[Math.min(shades.length - 1, i)], side: THREE.DoubleSide, roughness: 0.95 });
    const z = (n - 1 - i) * gap;
    if (z > 0) {
      const tw = w * 0.35, mid = -h * 0.42;
      const geo = new THREE.BufferGeometry();
      const v = new Float32Array([
        -tw / 2, mid, 0, tw / 2, mid, 0, tw / 2, mid + h * 0.06, z * 0.5, -tw / 2, mid + h * 0.06, z * 0.5,
        -tw / 2, mid + h * 0.06, z * 0.5, tw / 2, mid + h * 0.06, z * 0.5, tw / 2, mid, z, -tw / 2, mid, z,
      ]);
      geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
      geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
      geo.computeVertexNormals();
      stack.add(new THREE.Mesh(geo, tabMat));
    }
  }
  stack.rotation.x = (-(g.lean || 0) * Math.PI) / 180;
  root.add(stack);
  return root;
}

async function scene(g: Extract<ModelGen, { kind: 'scene' }>) {
  const root = new THREE.Group();
  const big = Math.max(1, ...g.items.map((it) => Math.max(Math.abs(it.x) + it.w / 2, Math.abs(it.y) + it.h / 2) * 2));
  for (const it of g.items) {
    try {
      const img = await picture(it.assetId);
      const mat = new THREE.MeshStandardMaterial({ map: texture(canvasOf(img, 1024)), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(it.w / big, it.h / big), mat);
      m.position.set(it.x / big, -it.y / big, it.z / big);
      m.rotation.y = (it.ry * Math.PI) / 180;
      root.add(m);
    } catch { /* a missing picture leaves a gap */ }
  }
  return root;
}

export async function buildGenerated(g: ModelGen): Promise<THREE.Object3D> {
  if (g.kind === 'extrude') return extrude(g);
  if (g.kind === 'vfold') return vfold(g);
  return scene(g);
}
