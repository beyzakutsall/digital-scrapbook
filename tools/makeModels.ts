// Builds the app's own 3D models (packs/3d) from code: every shape here is drawn for this
// app, so the models are original and free to use (CC0). Run in the browser through the
// dev server (see tools/README in PROGRESS.md): makeAll() returns .glb + thumbnail bytes.

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { thumbnailOf } from '../src/models/thumbnails';
import { normalise } from '../src/models/loaders';

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, flatShading: true, ...o });

function lathe(profile: [number, number][], color: string, segs = 24, o: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs), mat(color, { side: THREE.DoubleSide, ...o }));
}

function wingShape(pts: [number, number][]) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i + 2 < pts.length; i += 3) s.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
  return s;
}

function quatTrack(name: string, axis: THREE.Vector3, times: number[], angles: number[]) {
  const vals: number[] = [];
  for (const a of angles) {
    const q = new THREE.Quaternion().setFromAxisAngle(axis, a);
    vals.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, vals);
}

// ---- butterfly: wings in the page plane, head up; "Kanat çırp" flaps them ----------------------

function butterfly() {
  const root = new THREE.Group();
  root.name = 'Kelebek';
  const upper = wingShape([[0, 0], [0.25, 0.55], [0.85, 0.75], [0.95, 0.45], [1.02, 0.2], [0.6, -0.05], [0, 0]]);
  const lower = wingShape([[0, -0.02], [0.2, -0.15], [0.75, -0.35], [0.6, -0.62], [0.45, -0.85], [0.1, -0.45], [0, -0.02]]);
  const wingMat = mat('#f08a3c', { side: THREE.DoubleSide, flatShading: false, roughness: 0.6 });
  const edgeMat = mat('#2b2230', { side: THREE.DoubleSide, flatShading: false });
  const spotMat = mat('#fff4dc', { side: THREE.DoubleSide, flatShading: false });
  const makeWing = (sign: 1 | -1) => {
    const g = new THREE.Group();
    g.name = sign > 0 ? 'KanatSag' : 'KanatSol';
    for (const [shape, z] of [[upper, 0], [lower, 0]] as const) {
      const edge = new THREE.Mesh(new THREE.ShapeGeometry(shape, 16), edgeMat);
      const inner = new THREE.Mesh(new THREE.ShapeGeometry(shape, 16), wingMat);
      inner.scale.setScalar(0.86);
      inner.position.set(0.04, shape === upper ? 0.03 : -0.02, z + 0.004);
      g.add(edge, inner);
    }
    for (const [x, y, r] of [[0.72, 0.5, 0.06], [0.85, 0.32, 0.045], [0.45, -0.4, 0.05], [0.55, 0.6, 0.035]]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(r, 12), spotMat);
      d.position.set(x, y, 0.008);
      g.add(d);
    }
    g.scale.x = sign;
    return g;
  };
  const right = makeWing(1), left = makeWing(-1);
  root.add(right, left);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.7, 6, 10), mat('#3a2a2a', { flatShading: false }));
  body.position.set(0, -0.05, 0.03);
  root.add(body);
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 5), mat('#3a2a2a'));
    ant.position.set(s * 0.07, 0.48, 0.03);
    ant.rotation.z = -s * 0.35;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mat('#3a2a2a'));
    tip.position.set(s * 0.135, 0.66, 0.03);
    root.add(ant, tip);
  }
  const T = [0, 0.15, 0.3, 0.45, 0.6];
  const clip = new THREE.AnimationClip('Kanat çırp', 0.6, [
    quatTrack('KanatSag', new THREE.Vector3(0, 1, 0), T, [0, -1.05, -1.25, -0.5, 0]),
    quatTrack('KanatSol', new THREE.Vector3(0, 1, 0), T, [0, 1.05, 1.25, 0.5, 0]),
  ]);
  return { root, clips: [clip] };
}

// ---- bird: side view, flies left to right; "Kanat çırp" -------------------------------------

function bird() {
  const root = new THREE.Group();
  root.name = 'Kus';
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat('#5b9bd5', { flatShading: false }));
  body.scale.set(1.5, 1, 1);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat('#fdf1d6', { flatShading: false }));
  belly.scale.set(1.3, 0.8, 0.9);
  belly.position.set(0.05, -0.08, 0.06);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat('#5b9bd5', { flatShading: false }));
  head.position.set(0.45, 0.18, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8), mat('#f2b33d'));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.7, 0.15, 0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#1d1d1d'));
  eye.position.set(0.55, 0.24, 0.15);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 4), mat('#3f7fb8'));
  tail.rotation.z = Math.PI / 2 + 0.3;
  tail.position.set(-0.55, 0.08, 0);
  root.add(body, belly, head, beak, eye, tail);
  const wingShp = wingShape([[0, 0], [0.1, 0.25], [0.35, 0.55], [0.55, 0.62], [0.45, 0.3], [0.3, 0.05], [0, 0]]);
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.name = side > 0 ? 'KanatOn' : 'KanatArka';
    pivot.position.set(-0.05, 0.15, side * 0.12);
    const w = new THREE.Mesh(new THREE.ShapeGeometry(wingShp, 12), mat('#3f7fb8', { side: THREE.DoubleSide }));
    // the wing lies along the body and spreads towards (or away from) the reader
    w.rotation.set(side * -Math.PI / 2, 0, 0);
    w.scale.set(-1.2, 1, 1);
    w.position.x = 0.3;
    pivot.add(w);
    root.add(pivot);
  }
  const T = [0, 0.12, 0.24, 0.36, 0.48];
  const clip = new THREE.AnimationClip('Kanat çırp', 0.48, [
    quatTrack('KanatOn', new THREE.Vector3(1, 0, 0), T, [0.2, -0.9, -1.2, -0.4, 0.2]),
    quatTrack('KanatArka', new THREE.Vector3(1, 0, 0), T, [-0.2, 0.9, 1.2, 0.4, -0.2]),
  ]);
  return { root, clips: [clip] };
}

// ---- blossom branch: long and thin, made to reach past a page edge ---------------------------

function branch() {
  const root = new THREE.Group();
  root.name = 'Dal';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.6, -0.35, 0), new THREE.Vector3(-0.8, -0.1, 0.08), new THREE.Vector3(0, 0.05, 0.12),
    new THREE.Vector3(0.8, 0.25, 0.08), new THREE.Vector3(1.55, 0.55, 0),
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.045, 7, false), mat('#6b4a33')));
  const twig = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.05, 0.12), new THREE.Vector3(0.3, 0.45, 0.1), new THREE.Vector3(0.45, 0.8, 0.05)]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(twig, 16, 0.025, 6, false), mat('#6b4a33')));
  const leaf = wingShape([[0, 0], [0.08, 0.1], [0.2, 0.12], [0.32, 0], [0.2, -0.12], [0.08, -0.1], [0, 0]]);
  const leafMat = mat('#79a85a', { side: THREE.DoubleSide });
  const petalMat = mat('#f6b8c8', { side: THREE.DoubleSide, flatShading: false });
  const heartMat = mat('#f2d46b', { flatShading: false });
  const flower = (p: THREE.Vector3, s: number) => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const pt = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), petalMat);
      const a = (i / 5) * Math.PI * 2;
      pt.position.set(Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0);
      pt.rotation.set(Math.sin(a) * 0.4, -Math.cos(a) * 0.4, 0);
      g.add(pt);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), heartMat);
    c.position.z = 0.02;
    g.add(c);
    g.position.copy(p).add(new THREE.Vector3(0, 0, 0.05));
    g.scale.setScalar(s);
    return g;
  };
  for (let i = 0; i < 9; i++) {
    const u = 0.12 + i * 0.1;
    const p = curve.getPoint(u);
    const l = new THREE.Mesh(new THREE.ShapeGeometry(leaf, 8), leafMat);
    l.position.copy(p);
    l.rotation.set(0.5 * (i % 2 ? 1 : -1), 0.3, (i % 2 ? 1 : -1) * 1.1 + u);
    root.add(l);
    if (i % 2 === 0) root.add(flower(p.clone().add(new THREE.Vector3(0.02, 0.08, 0)), 0.9 + (i % 3) * 0.15));
  }
  root.add(flower(twig.getPoint(1), 1.2), flower(twig.getPoint(0.6), 0.9));
  return { root, clips: [] };
}

// ---- mushroom --------------------------------------------------------------------------------

function mushroom() {
  const root = new THREE.Group();
  root.name = 'Mantar';
  const stem = lathe([[0, 0], [0.2, 0], [0.18, 0.2], [0.15, 0.45], [0.17, 0.6], [0, 0.6]], '#f6ecd8', 20, { flatShading: false });
  const capProfile: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    capProfile.push([Math.cos(a) * 0.62 + 0.001, 0.55 + Math.sin(a) * 0.45]);
  }
  capProfile.unshift([0.001, 0.55]);
  const cap = lathe(capProfile.reverse(), '#d9443a', 28, { flatShading: false, roughness: 0.5 });
  root.add(stem, cap);
  const dotMat = mat('#fffaf0', { flatShading: false });
  for (const [a, e] of [[0.3, 0.5], [1.4, 0.7], [2.5, 0.45], [3.6, 0.8], [4.6, 0.55], [5.6, 0.72], [0.9, 1.2], [3.1, 1.3]]) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6), dotMat);
    d.scale.set(1, 0.35, 1);
    const r = 0.62 * Math.cos(e * 0.9), y = 0.55 + 0.45 * Math.sin(e * 0.9);
    d.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    d.lookAt(new THREE.Vector3(0, 0.3, 0));
    d.rotateX(Math.PI / 2);
    root.add(d);
  }
  const grass = mat('#7fae5c', { side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.25, 3), grass);
    b.position.set(-0.3 + i * 0.12, 0.1, 0.2 * Math.sin(i * 2));
    b.rotation.z = (i - 2.5) * 0.15;
    root.add(b);
  }
  return { root, clips: [] };
}

// ---- hot-air balloon -------------------------------------------------------------------------

function balloon() {
  const root = new THREE.Group();
  root.name = 'Balon';
  const prof: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = -0.55 + t * 1.25;
    const r = t < 0.15 ? 0.12 + t * 1.6 : Math.sin(Math.min(1, (t - 0.05) / 0.95) * Math.PI * 0.92 + 0.15) * 0.55;
    prof.push([Math.max(0.001, r), y]);
  }
  prof.push([0.001, 0.71]);
  const colours = ['#e8505b', '#f9d56e', '#14b1ab', '#f3ecc2'];
  for (let g = 0; g < 8; g++) {
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 4, (g / 8) * Math.PI * 2, Math.PI / 4);
    root.add(new THREE.Mesh(geo, mat(colours[g % colours.length], { side: THREE.DoubleSide, flatShading: false })));
  }
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.16, 10), mat('#a4723f'));
  basket.position.y = -0.95;
  root.add(basket);
  const rope = mat('#6b4a33');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const top = new THREE.Vector3(Math.cos(a) * 0.12, -0.55, Math.sin(a) * 0.12);
    const bot = new THREE.Vector3(Math.cos(a) * 0.12, -0.88, Math.sin(a) * 0.12);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, top.distanceTo(bot), 4), rope);
    c.position.copy(top).add(bot).multiplyScalar(0.5);
    root.add(c);
  }
  return { root, clips: [] };
}

// ---- paper boat ------------------------------------------------------------------------------

function paperBoat() {
  const root = new THREE.Group();
  root.name = 'KagitGemi';
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    // hull: two long slanted sides meeting at the keel
    [v(-1, 0.3, 0), v(1, 0.3, 0), v(0.6, -0.15, 0.25)], [v(-1, 0.3, 0), v(0.6, -0.15, 0.25), v(-0.6, -0.15, 0.25)],
    [v(-1, 0.3, 0), v(-0.6, -0.15, -0.25), v(0.6, -0.15, -0.25)], [v(-1, 0.3, 0), v(0.6, -0.15, -0.25), v(1, 0.3, 0)],
    [v(-0.6, -0.15, 0.25), v(0.6, -0.15, 0.25), v(0.6, -0.15, -0.25)], [v(-0.6, -0.15, 0.25), v(0.6, -0.15, -0.25), v(-0.6, -0.15, -0.25)],
    // sail: the folded triangle in the middle
    [v(-0.45, 0.3, 0.02), v(0.45, 0.3, 0.02), v(0, 0.95, 0)], [v(-0.45, 0.3, -0.02), v(0, 0.95, 0), v(0.45, 0.3, -0.02)],
  ];
  const pos: number[] = [];
  for (const t of tris) for (const p of t) pos.push(p.x, p.y, p.z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  root.add(new THREE.Mesh(g, mat('#f7f4ec', { side: THREE.DoubleSide })));
  // printed lines from the page it was folded from
  const lines = mat('#9bb7d4', { side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.6 - i * 0.1, 0.008), lines);
    l.position.set(0, 0.42 + i * 0.1, 0.025);
    root.add(l);
  }
  return { root, clips: [] };
}

// ---- teacup ----------------------------------------------------------------------------------

function teacup() {
  const root = new THREE.Group();
  root.name = 'Fincan';
  const saucer = lathe([[0.001, 0], [0.55, 0.0], [0.62, 0.06], [0.6, 0.07], [0.3, 0.04], [0.001, 0.04]], '#fbf6ee', 32, { flatShading: false, roughness: 0.35 });
  const cup = lathe([[0.001, 0.05], [0.2, 0.05], [0.33, 0.2], [0.4, 0.45], [0.42, 0.55], [0.39, 0.55], [0.36, 0.42], [0.001, 0.42]], '#f2a3bf', 32, { flatShading: false, roughness: 0.35 });
  const tea = new THREE.Mesh(new THREE.CircleGeometry(0.37, 24), mat('#8a5a3c', { flatShading: false, roughness: 0.2 }));
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = 0.47;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16, Math.PI * 1.2), mat('#f2a3bf', { flatShading: false }));
  handle.position.set(0.43, 0.32, 0);
  handle.rotation.z = -Math.PI * 0.6;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.012, 6, 40), mat('#e0b84a', { metalness: 0.7, roughness: 0.3, flatShading: false }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.55;
  root.add(saucer, cup, tea, handle, rim);
  return { root, clips: [] };
}

// ---- star ------------------------------------------------------------------------------------

function star() {
  const root = new THREE.Group();
  root.name = 'Yildiz';
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.42 : 1;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3 });
  geo.center();
  root.add(new THREE.Mesh(geo, mat('#f2c14e', { metalness: 0.55, roughness: 0.3 })));
  return { root, clips: [] };
}

export const MODELS = [
  { file: 'kelebek', name: 'Kelebek', category: 'Hayvanlar', tags: ['butterfly', 'kelebek', 'böcek', 'insect'], make: butterfly },
  { file: 'kus', name: 'Kuş', category: 'Hayvanlar', tags: ['bird', 'kuş', 'kus'], make: bird },
  { file: 'dal', name: 'Çiçekli dal', category: 'Doğa', tags: ['branch', 'dal', 'blossom', 'çiçek', 'flower', 'sakura'], make: branch },
  { file: 'mantar', name: 'Mantar', category: 'Doğa', tags: ['mushroom', 'mantar'], make: mushroom },
  { file: 'balon', name: 'Sıcak hava balonu', category: 'Taşıtlar', tags: ['balloon', 'balon', 'hot air'], make: balloon },
  { file: 'kagit-gemi', name: 'Kağıt gemi', category: 'Taşıtlar', tags: ['paper boat', 'boat', 'gemi', 'kağıt'], make: paperBoat },
  { file: 'fincan', name: 'Fincan', category: 'Ev', tags: ['teacup', 'cup', 'fincan', 'çay', 'tea'], make: teacup },
  { file: 'yildiz', name: 'Yıldız', category: 'Nesneler', tags: ['star', 'yıldız', 'yildiz'], make: star },
];

const b64 = (buf: ArrayBuffer) => {
  let s = '';
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function makeAll() {
  const out: { file: string; glb: string; png: string; clips: string[]; bytes: number }[] = [];
  for (const m of MODELS) {
    const { root, clips } = m.make();
    const glb = (await new GLTFExporter().parseAsync(root, { binary: true, animations: clips })) as ArrayBuffer;
    const view = root.clone(true);
    normalise(view);
    const png = await thumbnailOf(view, 256);
    out.push({ file: m.file, glb: b64(glb), png: png ? b64(await png.arrayBuffer()) : '', clips: clips.map((c) => c.name), bytes: glb.byteLength });
  }
  return out;
}
