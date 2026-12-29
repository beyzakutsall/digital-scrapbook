// The app's scrapbook elements, each built in code and photographed in the studio.
// Units are millimetres, lying on the paper (z up).

import * as THREE from 'three';
import { canvas, cutPiece, mat, mottled, normalFrom, paperHeight, rng, shot, tex, trim, tube, twineTexture, type ShotOpts } from './studio';

export interface Element {
  id: string;
  name: string;
  folder: 'Stickers' | 'Washi' | 'Frames' | 'Backgrounds';
  tags: string[];
  build(): { obj: THREE.Object3D; opts?: ShotOpts };
}

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

// ---- wax seal --------------------------------------------------------------------------------

function heartPath(g: CanvasRenderingContext2D | Path2D, cx: number, cy: number, s: number) {
  g.moveTo(cx, cy + s * 0.9);
  g.bezierCurveTo(cx - s * 1.1, cy + s * 0.1, cx - s * 0.9, cy - s * 0.85, cx, cy - s * 0.35);
  g.bezierCurveTo(cx + s * 0.9, cy - s * 0.85, cx + s * 1.1, cy + s * 0.1, cx, cy + s * 0.9);
}

function waxSeal(color: string, seed: number, emblem: 'heart' | 'flower') {
  const S = 64, G = 220;                         // size in mm, grid
  const r = rng(seed);
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  const Rof = (a: number) => 25 * (1 + 0.055 * Math.sin(3 * a + ph[0]) + 0.04 * Math.sin(5 * a + ph[1]) + 0.025 * Math.sin(9 * a + ph[2]) + 0.015 * Math.sin(14 * a + ph[3]));
  // the emblem, as a soft mask
  const M = 256, em = canvas(M);
  const eg = em.getContext('2d')!;
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, M, M);
  eg.fillStyle = '#fff';
  eg.strokeStyle = '#fff';
  if (emblem === 'heart') {
    const p = new Path2D();
    heartPath(p, M / 2, M / 2 + 6, M * 0.2);
    eg.fill(p);
  } else {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      eg.beginPath();
      eg.ellipse(M / 2 + Math.cos(a) * M * 0.12, M / 2 + Math.sin(a) * M * 0.12, M * 0.1, M * 0.05, a, 0, Math.PI * 2);
      eg.fill();
    }
    eg.fillStyle = '#000';
    eg.beginPath(); eg.arc(M / 2, M / 2, M * 0.05, 0, Math.PI * 2); eg.fill();
    eg.fillStyle = '#fff';
    eg.beginPath(); eg.arc(M / 2, M / 2, M * 0.03, 0, Math.PI * 2); eg.fill();
  }
  // a ring of little dots round the stamp
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    eg.beginPath(); eg.arc(M / 2 + Math.cos(a) * M * 0.37, M / 2 + Math.sin(a) * M * 0.37, M * 0.012, 0, Math.PI * 2); eg.fill();
  }
  const blur = canvas(M);
  const bg = blur.getContext('2d')!;
  bg.filter = 'blur(2.2px)';
  bg.drawImage(em, 0, 0);
  const emd = bg.getImageData(0, 0, M, M).data;
  const emAt = (x: number, y: number) => {
    const u = Math.round(((x / 50) + 0.5) * (M - 1)), v = Math.round((0.5 - (y / 50)) * (M - 1));
    if (u < 0 || v < 0 || u >= M || v >= M) return 0;
    return emd[(v * M + u) * 4] / 255;
  };
  const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x: number, y: number) => {
    const rr = Math.hypot(x, y), a = Math.atan2(y, x), d = rr / Rof(a);
    if (d > 1.02) return -1;
    let h = 3.2 * sm(1.02, 0.78, d) + 0.35 * Math.sin(a * 7 + ph[1]) * sm(0.7, 0.95, d) * sm(1.02, 0.9, d);
    // the stamp's impression: a flat pressed disc with a sharp raised rim
    const pr = rr / 17.5;
    h -= 1.25 * sm(1.05, 0.96, pr);
    h += 0.45 * Math.exp(-Math.pow((pr - 1.0) / 0.05, 2));
    h += 0.95 * emAt(x, y) * sm(1.0, 0.9, pr);
    return h;
  };
  const geo = new THREE.PlaneGeometry(S, S, G, G);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.max(0, height(pos.getX(i), pos.getY(i))));
  geo.computeVertexNormals();
  // the outline as a smooth mask (the mesh grid would make it jagged)
  const A = 1024, al = canvas(A);
  const ag = al.getContext('2d')!;
  ag.fillStyle = '#000';
  ag.fillRect(0, 0, A, A);
  ag.fillStyle = '#fff';
  ag.beginPath();
  for (let k = 0; k <= 720; k++) {
    const a = (k / 720) * Math.PI * 2, rr = Rof(a) * 1.0;
    const x = (Math.cos(a) * rr / S + 0.5) * A, y = (0.5 - Math.sin(a) * rr / S) * A;
    if (k) ag.lineTo(x, y); else ag.moveTo(x, y);
  }
  ag.fill();
  const alphaMap = tex(al, false);
  const m = mat({ color, roughness: 0.33, clearcoat: 0.55, clearcoatRoughness: 0.28, sheen: 0.3, sheenColor: new THREE.Color('#ffd9c8'), alphaMap, alphaTest: 0.5 });
  return new THREE.Mesh(geo, m);
}

// ---- sewing buttons ---------------------------------------------------------------------------

function button(kind: 'wood' | 'pearl' | 'red', seed: number) {
  const R = 11;
  const s = new THREE.Shape();
  s.absarc(0, 0, R, 0, Math.PI * 2, false);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * 2.7, Math.sin(a) * 2.7, 1.05, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.9, bevelSize: 0.9, bevelSegments: 6, curveSegments: 64 });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5);
  let m: THREE.Material;
  if (kind === 'wood') {
    const c = canvas(512);
    const gg = c.getContext('2d')!;
    gg.fillStyle = '#b07a46';
    gg.fillRect(0, 0, 512, 512);
    const r = rng(seed);
    for (let k = 0; k < 90; k++) {
      // end grain: rings off centre, with a little wobble
      gg.strokeStyle = `rgba(${90 + r() * 30},${50 + r() * 20},${20},${0.18 + r() * 0.2})`;
      gg.lineWidth = 1 + r() * 3;
      gg.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.1) {
        const rad = k * 7 + Math.sin(a * 3 + k) * 3;
        const x = 140 + Math.cos(a) * rad, y = 120 + Math.sin(a) * rad;
        if (a === 0) gg.moveTo(x, y); else gg.lineTo(x, y);
      }
      gg.stroke();
    }
    m = mat({ map: tex(c), roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  } else if (kind === 'pearl') {
    const pm = mat({ color: '#e8e0d6', roughness: 0.16, iridescence: 1, iridescenceIOR: 1.45, sheen: 0.8, sheenColor: new THREE.Color('#d9c8ff'), clearcoat: 1 });
    (pm as unknown as Record<string, number>).iridescenceThicknessMinimum = 220;
    (pm as unknown as Record<string, number>).iridescenceThicknessMaximum = 640;
    m = pm;
  } else {
    m = mat({ color: '#b8222c', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
  }
  const b = new THREE.Mesh(g, m);
  // a raised rim round the dish
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 1.6, 0.75, 16, 96), m);
  rim.position.z = 2.3;
  const grp = new THREE.Group();
  grp.add(b, rim);
  return grp;
}

// ---- paper clip ---------------------------------------------------------------------------------

function paperClip(gold: boolean) {
  // one continuous wire: the inner loop, round the bottom, the outer loop
  const wire = [V(5, -12), V(5, 18), V(5.4, 20.6), V(7.3, 22.2), V(9.7, 22.2), V(11.6, 20.6), V(12, 18), V(12, -19), V(11.3, -22.4), V(8.6, -24.6), V(5.4, -24.6), V(2.7, -22.4), V(2, -19), V(2, 24), V(2.8, 27.4), V(5.4, 29.6), V(9.6, 29.6), V(13.5, 27.4), V(15, 24), V(15, 2)];
  const m = mat({ color: gold ? '#e2b85a' : '#d7dade', metalness: 1, roughness: 0.18 });
  return tube(wire.map((v) => V(v.x - 8.5, v.y, 0.55)), 0.55, m, 400);
}

// ---- ticket -------------------------------------------------------------------------------------

function ticket(bgColor: string, ink: string, seed: number, title: string, sub: string) {
  const W = 92, H = 40, notch = 3.2;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2);
  s.lineTo(W / 2, -H / 2);
  s.lineTo(W / 2, -notch);
  s.absarc(W / 2, 0, notch, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(W / 2, H / 2);
  s.lineTo(-W / 2, H / 2);
  s.lineTo(-W / 2, notch);
  s.absarc(-W / 2, 0, notch, Math.PI / 2, -Math.PI / 2, true);
  s.closePath();
  const PX = 12;
  const c = mottled(W * PX, H * PX, bgColor, seed, 0.035);
  const g = c.getContext('2d')!;
  const r = rng(seed);
  // printing: a border, the words, a stub line
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineWidth = 0.5 * PX;
  g.strokeRect(3 * PX, 3 * PX, (W - 6) * PX, (H - 6) * PX);
  g.lineWidth = 0.18 * PX;
  g.strokeRect(4.2 * PX, 4.2 * PX, (W - 8.4) * PX, (H - 8.4) * PX);
  const stub = W * 0.72;
  g.setLineDash([0.9 * PX, 0.9 * PX]);
  g.beginPath(); g.moveTo(stub * PX, 3 * PX); g.lineTo(stub * PX, (H - 3) * PX); g.stroke();
  g.setLineDash([]);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${8 * PX}px "Playfair Display", Georgia, serif`;
  g.fillText(title, (stub / 2 + 1) * PX, H * 0.42 * PX);
  const tw = g.measureText(title).width / PX;
  g.font = `600 ${3.1 * PX}px "Courier Prime", monospace`;
  g.fillText(sub, (stub / 2 + 1) * PX, H * 0.72 * PX);
  g.save();
  g.translate(((stub + W) / 2) * PX, (H / 2) * PX);
  g.rotate(-Math.PI / 2);
  g.font = `700 ${3.4 * PX}px "Courier Prime", monospace`;
  g.fillText(`No ${String(Math.floor(r() * 900000 + 100000))}`, 0, 0);
  g.restore();
  // stars either side of the title
  for (const sx of [-1, 1]) {
    g.save();
    g.translate((stub / 2 + 1 + sx * (tw / 2 + 4.2)) * PX, H * 0.42 * PX);
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rr = (k % 2 ? 1.1 : 2.6) * PX; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.fill();
    g.restore();
  }
  // wear: the ink is a little patchy and the edges are rubbed pale
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2400; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.5})`; g.fillRect(r() * c.width, r() * c.height, 2 + r() * 4, 2 + r() * 4); }
  g.globalCompositeOperation = 'source-over';
  const fade = g.createLinearGradient(0, 0, c.width, 0);
  fade.addColorStop(0, 'rgba(255,250,240,0.2)');
  fade.addColorStop(0.05, 'rgba(255,250,240,0)');
  fade.addColorStop(0.95, 'rgba(255,250,240,0)');
  fade.addColorStop(1, 'rgba(255,250,240,0.2)');
  g.fillStyle = fade;
  g.fillRect(0, 0, c.width, c.height);
  const face = mat({ map: tex(c), normalMap: normalFrom(paperHeight(W * 6, H * 6, seed, 300), 1.6), roughness: 0.85 });
  const edge = mat({ color: '#efe6d4', roughness: 0.9 });
  const m = cutPiece(s, 0.35, face, edge, { x: -W / 2, y: -H / 2, w: W, h: H });
  return m;
}

// ---- kraft tag with twine ------------------------------------------------------------------------

function kraftTag(seed: number) {
  const W = 34, H = 64, cut = 9;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2);
  s.lineTo(W / 2, -H / 2);
  s.lineTo(W / 2, H / 2 - cut);
  s.lineTo(W / 2 - cut, H / 2);
  s.lineTo(-W / 2 + cut, H / 2);
  s.lineTo(-W / 2, H / 2 - cut);
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, H / 2 - 8, 2.4, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const PX = 12;
  const c = mottled(W * PX, H * PX, '#b98a5a', seed, 0.1);
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.strokeStyle = 'rgba(70,40,15,0.35)';
  for (let i = 0; i < 1600; i++) {
    let x = r() * c.width, y = r() * c.height, a = r() * 6.3;
    g.lineWidth = 0.6 + r();
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 0.6; x += Math.cos(a) * 4; y += Math.sin(a) * 4; g.lineTo(x, y); }
    g.stroke();
  }
  const face = mat({ map: tex(c), normalMap: normalFrom(paperHeight(W * 8, H * 8, seed, 900, 0.2), 2.2), roughness: 0.9 });
  const edge = mat({ color: '#a77b4d', roughness: 0.95 });
  const tag = cutPiece(s, 0.5, face, edge, { x: -W / 2, y: -H / 2, w: W, h: H });
  // a white reinforcement ring round the hole
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 4.6, 48), mat({ color: '#f7f3ea', roughness: 0.85 }));
  ring.position.set(0, H / 2 - 8, 0.95);
  // twine through the hole, a loop and two loose ends
  const tw = mat({ map: twineTexture('#d9c3a0', seed), roughness: 0.95 });
  const hy = H / 2 - 8;
  const loop = tube([V(0, hy, 1.2), V(-3, hy + 6, 1.6), V(-9, hy + 16, 1.2), V(-12, hy + 28, 0.9), V(-6, hy + 36, 0.9), V(4, hy + 33, 0.9), V(8, hy + 22, 1.1), V(4, hy + 9, 1.5), V(0.3, hy + 1, 0.6), V(0, hy - 1, -0.2)], 0.75, tw, 300);
  const end1 = tube([V(0, hy + 2, 1.4), V(6, hy + 4, 1.0), V(14, hy + 2, 0.8), V(19, hy - 3, 0.8)], 0.75, tw, 120);
  const end2 = tube([V(0, hy + 2, 1.4), V(5, hy + 7, 1.1), V(12, hy + 12, 0.8), V(16, hy + 19, 0.8)], 0.75, tw, 120);
  const grp = new THREE.Group();
  grp.add(tag, ring, loop, end1, end2);
  return grp;
}

// ---- seashell -----------------------------------------------------------------------------------

function scallop(seed: number) {
  const ribs = 18, Rmax = 30, A = 0.98;              // fan half-angle (rad)
  const NU = 300, NV = 100;
  const r = rng(seed);
  const geo = new THREE.PlaneGeometry(1, 1, NU, NV);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const th = (u - 0.5) * 2 * A;
    const ribPhase = ((th / (2 * A)) * ribs) * Math.PI * 2;
    const rib = 0.5 + 0.5 * Math.cos(ribPhase);
    // a rounded rim, scalloped where the ribs end
    const rim = Rmax * (0.86 + 0.14 * Math.cos((th / A) * Math.PI * 0.5)) * (1 + 0.025 * rib);
    const rr = 1.5 + v * (rim - 1.5);
    const dome = 8.5 * Math.sin(Math.min(1, v * 1.05) * Math.PI * 0.62) * Math.cos(th * 0.95);
    const z = dome + rib * 1.2 * Math.pow(v, 0.7) + 0.3;
    p.setXYZ(i, Math.sin(th) * rr, Math.cos(th) * rr - Rmax * 0.45, z);
  }
  geo.computeVertexNormals();
  // colour: ribs alternating, growth lines across them, a warm blush to the rim
  const c = canvas(1024);
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 1024, 0, 0);
  gr.addColorStop(0, '#f8ece2');
  gr.addColorStop(0.45, '#f1c7af');
  gr.addColorStop(1, '#dc8f78');
  g.fillStyle = gr;
  g.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < ribs * 2; k++) {
    const x = (k / (ribs * 2)) * 1024;
    g.fillStyle = k % 2 ? 'rgba(255,245,235,0.18)' : 'rgba(150,70,50,0.07)';
    g.fillRect(x, 0, 1024 / (ribs * 2), 1024);
  }
  for (let k = 0; k < 70; k++) {
    const y = 1024 - k * 14 - r() * 8;
    g.strokeStyle = `rgba(${140 + r() * 50},${70 + r() * 40},${50},${0.06 + r() * 0.14})`;
    g.lineWidth = 1.5 + r() * 4;
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
  }
  for (let i = 0; i < 6000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(120,60,40,.06)'; g.fillRect(r() * 1024, r() * 1024, 2, 2); }
  const shell = new THREE.Mesh(geo, mat({ map: tex(c), roughness: 0.5, clearcoat: 0.35, side: THREE.DoubleSide }));
  // the two little "ears" at the hinge
  const earS = new THREE.Shape();
  const y0 = -Rmax * 0.45 - 0.5;
  earS.moveTo(-10, y0);
  earS.quadraticCurveTo(-11, y0 + 4, -7, y0 + 7);
  earS.lineTo(7, y0 + 7);
  earS.quadraticCurveTo(11, y0 + 4, 10, y0);
  earS.closePath();
  const ear = new THREE.Mesh(new THREE.ExtrudeGeometry(earS, { depth: 1, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 4 }), mat({ color: '#f0cbb5', roughness: 0.55 }));
  const grp = new THREE.Group();
  grp.add(ear, shell);
  return grp;
}

// ---- puffy heart --------------------------------------------------------------------------------

function puffyHeart(color: string) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -14.4);
  shape.bezierCurveTo(-17.6, -1.6, -14.4, 13.6, 0, 5.6);
  shape.bezierCurveTo(14.4, 13.6, 17.6, -1.6, 0, -14.4);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: true, bevelThickness: 5.5, bevelSize: 3.2, bevelSegments: 14, curveSegments: 64 });
  g.translate(0, 0, 5.5);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat({ color, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.4, sheenColor: new THREE.Color('#ffd0e0') }));
}

// ---- pressed daisy ------------------------------------------------------------------------------

function pressedDaisy(seed: number) {
  const N = 1024, r = rng(seed);
  const col = canvas(N), hei = canvas(N);
  const g = col.getContext('2d')!, h = hei.getContext('2d')!;
  h.fillStyle = '#000';
  h.fillRect(0, 0, N, N);
  const C = N / 2;
  const petals = 22;
  const order = Array.from({ length: petals }, (_, i) => i).sort(() => r() - 0.5);
  for (const i of order) {
    const a = (i / petals) * Math.PI * 2 + (r() - 0.5) * 0.12;
    const L = N * (0.36 + r() * 0.07), Wd = N * (0.045 + r() * 0.012);
    const bend = (r() - 0.5) * 0.25;
    const draw = (ctx: CanvasRenderingContext2D, fill: string | CanvasGradient) => {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(N * 0.06, 0);
      ctx.bezierCurveTo(L * 0.4, -Wd * 1.3, L * 0.85, -Wd + bend * Wd * 2, L, bend * Wd);
      ctx.bezierCurveTo(L * 0.85, Wd + bend * Wd * 2, L * 0.4, Wd * 1.3, N * 0.06, 0);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    };
    const pg = g.createLinearGradient(C, C, C + Math.cos(a) * L, C + Math.sin(a) * L);
    pg.addColorStop(0, 'rgb(232,222,196)');
    pg.addColorStop(0.45, 'rgb(252,250,244)');
    pg.addColorStop(0.9, 'rgb(246,240,224)');
    pg.addColorStop(1, 'rgb(220,198,160)');
    draw(g, pg);
    // veins
    g.save();
    g.translate(C, C);
    g.rotate(a);
    g.strokeStyle = 'rgba(170,150,110,0.25)';
    g.lineWidth = 1.2;
    for (let v = -1; v <= 1; v++) { g.beginPath(); g.moveTo(N * 0.07, 0); g.quadraticCurveTo(L * 0.5, v * Wd * 0.45, L * 0.95, v * Wd * 0.3 + bend * Wd); g.stroke(); }
    g.restore();
    draw(h, `rgba(255,255,255,${0.35 + r() * 0.1})`);
  }
  // the yellow middle: many tiny florets
  const cg = g.createRadialGradient(C, C, 0, C, C, N * 0.11);
  cg.addColorStop(0, '#d79a1c');
  cg.addColorStop(0.7, '#e7b53a');
  cg.addColorStop(1, '#c98c22');
  g.fillStyle = cg;
  g.beginPath(); g.arc(C, C, N * 0.105, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * N * 0.1;
    const x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
    g.fillStyle = r() < 0.5 ? 'rgba(150,90,10,0.5)' : 'rgba(255,220,110,0.6)';
    g.beginPath(); g.arc(x, y, 2 + r() * 3, 0, Math.PI * 2); g.fill();
    h.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
    h.beginPath(); h.arc(x, y, 2 + r() * 3, 0, Math.PI * 2); h.fill();
  }
  const hb = canvas(N);
  const hbg = hb.getContext('2d')!;
  hbg.filter = 'blur(2px)';
  hbg.drawImage(hei, 0, 0);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat({ map: tex(col), normalMap: normalFrom(hb, 3), roughness: 0.75, alphaTest: 0.5, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color('#fffaf0') }));
  plane.position.z = 0.25;
  return plane;
}


// ---- metal fasteners ------------------------------------------------------------------------------

const steel = () => mat({ color: '#d5d9de', metalness: 1, roughness: 0.2 });
const brass = () => mat({ color: '#d8ae55', metalness: 1, roughness: 0.25 });

function binderClip() {
  const body = new THREE.Shape();
  body.moveTo(-16, -11); body.lineTo(16, -11); body.lineTo(16, 11); body.lineTo(-16, 11); body.closePath();
  const g = new THREE.ExtrudeGeometry(body, { depth: 5, bevelEnabled: true, bevelThickness: 2.5, bevelSize: 1.6, bevelSegments: 6 });
  const clip = new THREE.Mesh(g, mat({ color: '#18191b', roughness: 0.28, metalness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  // the folded-back wire handles
  const w = steel();
  // folded down over the front of the clip, as they lie when it holds paper
  const h1 = tube([V(-12.5, 10.5, 7.6), V(-13, 12.5, 9.6), V(-12.6, 4, 10.6), V(-11, -6, 10.4), V(0, -9, 10.2), V(11, -6, 10.4), V(12.6, 4, 10.6), V(13, 12.5, 9.6), V(12.5, 10.5, 7.6)], 0.9, w, 260);
  const h2 = tube([V(-12.5, 10.5, 7.6), V(-12.6, 12, 8.3), V(-13.5, 18, 8.2), V(-12.5, 24, 8.0), V(0, 26.5, 7.8), V(12.5, 24, 8.0), V(13.5, 18, 8.2), V(12.6, 12, 8.3), V(12.5, 10.5, 7.6)], 0.9, w, 260);
  void h2;
  const grp = new THREE.Group();
  grp.add(clip, h1);
  return grp;
}

function pushPin(color: string) {
  const prof: [number, number][] = [[0, 0], [5.5, 0], [6.2, 0.6], [6.2, 1.6], [3.2, 2.6], [2.6, 5], [2.6, 9], [4.6, 10.2], [5.2, 11.6], [4.8, 13], [3, 14], [0, 14.3]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 64);
  g.rotateX(Math.PI / 2);
  const head = new THREE.Mesh(g, mat({ color, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06, transmission: 0.0 }));
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.05, 9, 16), steel());
  needle.rotation.x = Math.PI / 2;
  needle.position.z = -4;
  const grp = new THREE.Group();
  grp.add(head, needle);
  grp.rotation.x = -0.32;
  grp.rotation.z = 0.6;
  grp.position.z = 4;
  return grp;
}

function safetyPin(gold: boolean) {
  const m = gold ? brass() : steel();
  const coil: THREE.Vector3[] = [];
  for (let a = 0; a <= Math.PI * 2.2; a += 0.15) coil.push(V(-22 + Math.cos(a + Math.PI) * 2.6, Math.sin(a + Math.PI) * 2.6, 1.2 + a * 0.1));
  const legA = tube([V(24, 1.6, 1.0), V(0, 3.2, 1.0), V(-18, 3.0, 1.0), V(-22, 2.6, 1.2), ...coil, V(-20, -2.2, 1.6), V(0, -2.6, 1.8), V(20, -2.0, 1.8), V(23, -0.8, 1.8)], 0.55, m, 500);
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 7, 8, 24), m);
  cap.rotation.z = Math.PI / 2;
  cap.scale.set(1, 1, 0.55);
  cap.position.set(24, 0.4, 1.6);
  const grp = new THREE.Group();
  grp.add(legA, cap);
  return grp;
}

function brad() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), brass());
  dome.rotation.x = Math.PI / 2;
  dome.scale.set(1, 0.45, 1);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(6, 0.5, 16, 64), brass());
  rim.position.z = 0.3;
  const grp = new THREE.Group();
  grp.add(dome, rim);
  return grp;
}

export function clothespin() {
  const wood = () => {
    const c = canvas(512, 128);
    const g = c.getContext('2d')!;
    g.fillStyle = '#d7b07a';
    g.fillRect(0, 0, 512, 128);
    const r = rng(21);
    for (let k = 0; k < 40; k++) {
      g.strokeStyle = `rgba(140,95,45,${0.1 + r() * 0.2})`;
      g.lineWidth = 1 + r() * 2;
      const y = r() * 128;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 3);
      g.stroke();
    }
    return mat({ map: tex(c), roughness: 0.7 });
  };
  const prong = (y: number) => {
    const s = new THREE.Shape();
    s.moveTo(-32, -2.4); s.lineTo(26, -2.8); s.quadraticCurveTo(32, -2.6, 32, 0); s.quadraticCurveTo(32, 2.6, 26, 2.8); s.lineTo(-32, 2.4); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 3 });
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 32) / 64, (p.getY(i) + 3) / 6);
    const mesh = new THREE.Mesh(g, wood());
    mesh.position.set(0, y, 0);
    return mesh;
  };
  const coil: THREE.Vector3[] = [];
  for (let a = 0; a <= Math.PI * 6; a += 0.2) coil.push(V(-2 + a * 0.25, Math.cos(a) * 3.6, 2.6 + Math.sin(a) * 3.6));
  const spring = tube(coil, 0.6, steel(), 400);
  const grp = new THREE.Group();
  grp.add(prong(-2.8), prong(2.8), spring);
  return grp;
}

function staple() {
  return tube([V(-14, 0, 0.2), V(-13.6, 0, 1.1), V(-12.8, 0, 1.3), V(12.8, 0, 1.3), V(13.6, 0, 1.1), V(14, 0, 0.2)], 0.55, steel(), 120);
}

// ---- washi tape -----------------------------------------------------------------------------------

function washi(kind: 'gingham' | 'dots' | 'floral' | 'grid', base: string, ink: string, seed: number) {
  const W = 110, H = 18, PX = 10;
  const c = canvas(W * PX, H * PX);
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  if (kind === 'gingham') {
    g.globalAlpha = 0.5;
    for (let x = 0; x < c.width; x += 60) g.fillRect(x, 0, 30, c.height);
    for (let y = 0; y < c.height; y += 60) g.fillRect(0, y, c.width, 30);
    g.globalAlpha = 1;
  } else if (kind === 'dots') {
    for (let y = 22; y < c.height; y += 44) for (let x = (y / 44) % 2 ? 22 : 44; x < c.width; x += 44) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'grid') {
    g.lineWidth = 2;
    for (let x = 0; x < c.width; x += 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
    for (let y = 0; y < c.height; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  } else {
    // little five-petal flowers and leaves, scattered
    for (let k = 0; k < 40; k++) {
      const x = r() * c.width, y = r() * c.height, s = 10 + r() * 8;
      g.fillStyle = ['#d98a9b', '#e9b65b', '#9bb5d8'][k % 3];
      for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.55, s * 0.35, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#f6e7b8';
      g.beginPath(); g.arc(x, y, s * 0.28, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8aa27c';
      g.beginPath(); g.ellipse(x + s * 1.3, y + s * 0.6, s * 0.6, s * 0.22, 0.6, 0, Math.PI * 2); g.fill();
    }
  }
  // mulberry fibre
  for (let i = 0; i < 2500; i++) {
    let x = r() * c.width, y = r() * c.height, a = r() * 6.3;
    g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.05)';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 0.8; x += Math.cos(a) * 5; y += Math.sin(a) * 5; g.lineTo(x, y); }
    g.stroke();
  }
  // torn ends: cut the outline into the picture's alpha
  const al = canvas(c.width, c.height);
  const ag = al.getContext('2d')!;
  ag.fillStyle = '#fff';
  ag.beginPath();
  const teeth = 14;
  ag.moveTo(18, 0);
  ag.lineTo(c.width - 18, 0);
  for (let k = 1; k <= teeth; k++) ag.lineTo(c.width - 8 - r() * 22, (k / teeth) * c.height);
  ag.lineTo(18, c.height);
  for (let k = teeth - 1; k >= 0; k--) ag.lineTo(8 + r() * 22, (k / teeth) * c.height);
  ag.closePath();
  ag.fill();
  const geo = new THREE.PlaneGeometry(W, H, 60, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.25 + Math.sin(p.getX(i) * 0.35 + seed) * 0.06);
  geo.computeVertexNormals();
  const m = mat({ map: tex(c), alphaMap: tex(al, false), transparent: true, opacity: 0.86, roughness: 0.7, normalMap: normalFrom(paperHeight(W * 4, H * 4, seed, 500, 0.2), 1.2), depthWrite: false });
  return new THREE.Mesh(geo, m);
}

// ---- paper rose -----------------------------------------------------------------------------------

function petalTexture(main: string, inner: string, edge: string, seed: number) {
  const W = 256, H = 320, c = canvas(W, H), g = c.getContext('2d')!;
  const r = rng(seed);
  const p = new Path2D();
  p.moveTo(W * 0.4, H);
  p.bezierCurveTo(W * 0.02, H * 0.75, -W * 0.02, H * 0.3, W * 0.2, H * 0.08);
  p.quadraticCurveTo(W * 0.5, -H * 0.04, W * 0.8, H * 0.08);
  p.bezierCurveTo(W * 1.02, H * 0.3, W * 0.98, H * 0.75, W * 0.6, H);
  p.closePath();
  g.save();
  g.clip(p);
  const gr = g.createLinearGradient(0, H, 0, 0);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.55, main);
  gr.addColorStop(1, edge);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90,20,40,0.08)';
  for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 0.9; g.beginPath(); g.moveTo(W / 2, H); g.quadraticCurveTo(W / 2 + Math.sin(a) * W * 0.3, H * 0.5, W / 2 + Math.sin(a) * W * 0.5, H * 0.08); g.stroke(); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(80,20,30,.05)'; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
  g.strokeStyle = 'rgba(255,245,245,0.6)';
  g.lineWidth = 5;
  g.stroke(p);
  g.restore();
  return c;
}

/** One petal bent along its length (base angle + curl) and cupped across. */
function petalGeo(width: number, len: number, base: number, curl: number, cup: number, wrapR: number) {
  const geo = new THREE.PlaneGeometry(1, 1, 12, 24);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const steps = 24, ds = len / steps;
  const cl: [number, number, number][] = [];
  let rho = 0, z = 0;
  for (let k = 0; k <= steps; k++) {
    const v = k / steps, th = base + curl * Math.pow(v, 1.3);
    cl.push([rho, z, th]);
    rho += Math.cos(th) * ds;
    z += Math.sin(th) * ds;
  }
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const [rh, zz, th] = cl[Math.round(v * steps)];
    const x = 1 - u * 2;
    const lat = x * width / 2;
    const c = cup * width * x * x;
    const R = wrapR + rh - Math.sin(th) * c;
    const a = lat / Math.max(R, width * 0.4);
    p.setXYZ(i, R * Math.sin(a), R * Math.cos(a), zz + Math.cos(th) * c);
  }
  geo.computeVertexNormals();
  return geo;
}

function paperRose(main: string, inner: string, edge: string, seed: number) {
  const tex1 = tex(petalTexture(main, inner, edge, seed));
  const m = mat({ map: tex1, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, normalMap: normalFrom(paperHeight(256, 320, seed, 200, 0.15), 1.2) });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.95), 0.25);');
  };
  const grp = new THREE.Group();
  const r = rng(seed);
  const N = 22;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1);                  // 0 centre … 1 outside
    const len = 7 + t * 16, width = 9 + t * 17;
    const base = (82 - t * 62) * (Math.PI / 180), curl = (100 - t * 70 + (r() - 0.5) * 12) * (Math.PI / 180);
    const mesh = new THREE.Mesh(petalGeo(width, len, base, curl, 0.08 + t * 0.06, 1 + t * 7), m);
    mesh.rotation.z = k * 2.4 + r() * 0.2;
    mesh.position.z = (1 - t) * 3;
    grp.add(mesh);
  }
  return grp;
}

// ---- felt heart ------------------------------------------------------------------------------------

function feltHeart(color: string) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -18);
  shape.bezierCurveTo(-22, -2, -18, 17, 0, 7);
  shape.bezierCurveTo(18, 17, 22, -2, 0, -18);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: true, bevelThickness: 1, bevelSize: 0.8, bevelSegments: 5, curveSegments: 64 });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 44 + 0.5, p.getY(i) / 44 + 0.5);
  const fuzz = canvas(512);
  const fg = fuzz.getContext('2d')!;
  fg.fillStyle = '#808080';
  fg.fillRect(0, 0, 512, 512);
  const r = rng(31);
  for (let i = 0; i < 26000; i++) {
    const x = r() * 512, y = r() * 512, a = r() * 6.3, l = 2 + r() * 5;
    fg.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.2)';
    fg.lineWidth = 0.7;
    fg.beginPath(); fg.moveTo(x, y); fg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); fg.stroke();
  }
  const heart = new THREE.Mesh(g, mat({ color, roughness: 1, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffd5d5'), normalMap: normalFrom(fuzz, 2.5) }));
  // running stitches round the edge
  const thread = mat({ color: '#f7f1e6', roughness: 0.9 });
  const grp = new THREE.Group();
  grp.add(heart);
  const pts = shape.getSpacedPoints(46);
  const cx = 0, cy = 0;
  for (let k = 0; k < pts.length - 1; k += 1) {
    if (k % 2) continue;
    const a = pts[k], b = pts[k + 1];
    const inset = (q: THREE.Vector2) => V(cx + (q.x - cx) * 0.84, cy + (q.y + 1.5 - cy) * 0.84 - 1.2, 3.3);
    grp.add(tube([inset(a), inset(a).lerp(inset(b), 0.5).setZ(3.5), inset(b)], 0.32, thread, 12));
  }
  return grp;
}

// ---- starfish ----------------------------------------------------------------------------------------

function starfish(seed: number) {
  const r = rng(seed);
  const G = 220, S = 64;
  const rad = (a: number) => 30 * (0.34 + 0.66 * Math.pow(Math.abs(Math.cos((5 * a) / 2)), 1.8));
  const geo = new THREE.PlaneGeometry(S, S, G, G);
  const p = geo.attributes.position;
  const bumps: [number, number, number][] = [];
  for (let arm = 0; arm < 5; arm++) {
    const a = Math.PI / 2 + (arm * 2 * Math.PI) / 5;
    for (let k = 0; k < 9; k++) {
      const d = 4 + k * 2.8;
      for (const off of [-1, 0, 1]) {
        if (off && k > 6) continue;
        bumps.push([Math.cos(a) * d - Math.sin(a) * off * 2.4 * (1 - k / 10), Math.sin(a) * d + Math.cos(a) * off * 2.4 * (1 - k / 10), 0.9 + r() * 0.5]);
      }
    }
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y), a = Math.atan2(y, x) - Math.PI / 2;
    const R = rad(a), f = d / R;
    let z = f < 1 ? 5.5 * Math.sqrt(Math.max(0, 1 - f * f)) * (1 - 0.45 * d / 30) : 0;
    for (const [bx, by, bh] of bumps) { const q = Math.hypot(x - bx, y - by); if (q < 1.6) z += bh * (1 - (q / 1.6) ** 2) * (f < 1 ? 1 : 0); }
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  const A = 1024, al = canvas(A), ag = al.getContext('2d')!;
  ag.fillStyle = '#000';
  ag.fillRect(0, 0, A, A);
  ag.fillStyle = '#fff';
  ag.beginPath();
  for (let k = 0; k <= 900; k++) {
    const a = (k / 900) * Math.PI * 2, rr = rad(a - Math.PI / 2) * 1.0;
    const x = (Math.cos(a) * rr / S + 0.5) * A, y = (0.5 - Math.sin(a) * rr / S) * A;
    if (k) ag.lineTo(x, y); else ag.moveTo(x, y);
  }
  ag.fill();
  const col = canvas(512), cg = col.getContext('2d')!;
  const gr = cg.createRadialGradient(256, 256, 0, 256, 256, 256);
  gr.addColorStop(0, '#c9663d');
  gr.addColorStop(1, '#e49a5c');
  cg.fillStyle = gr;
  cg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { cg.fillStyle = r() < 0.5 ? 'rgba(255,220,170,.25)' : 'rgba(120,50,20,.15)'; cg.beginPath(); cg.arc(r() * 512, r() * 512, 0.8 + r() * 1.5, 0, 6.3); cg.fill(); }
  return new THREE.Mesh(geo, mat({ map: tex(col), alphaMap: tex(al, false), alphaTest: 0.5, roughness: 0.75 }));
}

// ---- butterfly -----------------------------------------------------------------------------------

export function butterfly(seed: number) {
  const r = rng(seed);
  const wingTex = (fore: boolean) => {
    const W = 512, c = canvas(W), g = c.getContext('2d')!;
    const p = new Path2D();
    if (fore) { p.moveTo(10, 250); p.bezierCurveTo(60, 120, 260, 20, 470, 40); p.bezierCurveTo(500, 120, 430, 230, 300, 300); p.bezierCurveTo(200, 330, 80, 320, 10, 270); }
    else { p.moveTo(10, 220); p.bezierCurveTo(120, 230, 330, 260, 380, 360); p.bezierCurveTo(400, 450, 300, 500, 200, 470); p.bezierCurveTo(100, 440, 30, 330, 10, 240); }
    p.closePath();
    g.save();
    g.clip(p);
    const gr = g.createRadialGradient(40, 250, 10, 40, 250, 460);
    gr.addColorStop(0, '#9b4a1a');
    gr.addColorStop(0.25, '#e9862a');
    gr.addColorStop(0.85, '#f3a541');
    gr.addColorStop(1, '#3a2418');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, W);
    // veins and a dark border with pale spots
    g.strokeStyle = '#2b1a12';
    g.lineWidth = 7;
    for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(14, 250); g.quadraticCurveTo(160 + k * 30, fore ? 160 + k * 10 : 260 + k * 20, fore ? 300 + k * 26 : 160 + k * 34, fore ? 40 + k * 40 : 300 + k * 26); g.stroke(); }
    g.lineWidth = 26;
    g.stroke(p);
    g.fillStyle = '#f8f0dc';
    for (let k = 0; k < 26; k++) { const t = k / 26; g.beginPath(); g.arc(fore ? 60 + t * 420 : 100 + t * 280, fore ? 60 + Math.sin(t * 3) * 220 : 280 + t * 180, 4 + r() * 4, 0, 6.3); g.fill(); }
    g.restore();
    return c;
  };
  const wing = (fore: boolean, side: 1 | -1) => {
    const geo = new THREE.PlaneGeometry(26, 26, 16, 16);
    const m = mat({ map: tex(wingTex(fore)), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, sheen: 0.6, sheenColor: new THREE.Color('#ffe2b0') });
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(side * 13, fore ? 5 : -7, 0);
    mesh.scale.x = side;
    const hinge = new THREE.Group();
    hinge.add(mesh);
    hinge.rotation.y = side * -0.35;
    return hinge;
  };
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 16, 8, 16), mat({ color: '#2a1d16', roughness: 0.7 }));
  body.position.z = 2;
  const ant = mat({ color: '#2a1d16' });
  const grp = new THREE.Group();
  grp.add(wing(true, 1), wing(true, -1), wing(false, 1), wing(false, -1), body,
    tube([V(0, 9, 2), V(-2, 14, 2.5), V(-4.5, 18, 2.5)], 0.25, ant, 30), tube([V(0, 9, 2), V(2, 14, 2.5), V(4.5, 18, 2.5)], 0.25, ant, 30));
  grp.position.z = 6;
  return grp;
}

// ---- paper pieces: polaroid frame, envelope, sticky note, notebook page, labels -------------------

function paperFace(W: number, H: number, color: string, seed: number, paint?: (g: CanvasRenderingContext2D, PX: number) => void, PX = 10) {
  const c = mottled(W * PX, H * PX, color, seed, 0.035);
  if (paint) paint(c.getContext('2d')!, PX);
  return mat({ map: tex(c), normalMap: normalFrom(paperHeight(Math.round(W * 6), Math.round(H * 6), seed, 400, 0.12), 1.4), roughness: 0.88 });
}

function polaroidFrame(seed: number) {
  const W = 78, H = 93;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2, H / 2); s.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-W / 2 + 5, H / 2 - 5); hole.lineTo(W / 2 - 5, H / 2 - 5); hole.lineTo(W / 2 - 5, H / 2 - 5 - 68); hole.lineTo(-W / 2 + 5, H / 2 - 5 - 68); hole.closePath();
  s.holes.push(hole);
  const face = paperFace(W, H, '#fbf9f4', seed);
  const m = cutPiece(s, 0.6, face, mat({ color: '#efebe2' }), { x: -W / 2, y: -H / 2, w: W, h: H });
  return m;
}

function envelope(color: string, lining: string, seed: number) {
  const W = 110, H = 72;
  const grp = new THREE.Group();
  const face = paperFace(W, H, color, seed);
  const edge = mat({ color, roughness: 0.9 });
  const piece = (pts: [number, number][], z: number, m: THREE.Material) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
    s.closePath();
    const mesh = cutPiece(s, 0.25, m, edge, { x: -W / 2, y: -H / 2, w: W, h: H });
    mesh.position.z = z;
    return mesh;
  };
  grp.add(piece([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], 0, face));
  // side flaps, the bottom flap over them, the top flap closed over all
  grp.add(piece([[-W / 2, -H / 2], [-W * 0.02, -H * 0.02], [-W / 2, H / 2]], 0.35, face));
  grp.add(piece([[W / 2, -H / 2], [W * 0.02, -H * 0.02], [W / 2, H / 2]], 0.35, face));
  grp.add(piece([[-W / 2, -H / 2], [W / 2, -H / 2], [W * 0.06, H * 0.08], [-W * 0.06, H * 0.08]], 0.7, face));
  const top = paperFace(W, H, color, seed + 1, (g, PX) => {
    // a sliver of lining shows under the flap's edge
    g.strokeStyle = lining;
    g.lineWidth = 1.2 * PX;
    g.beginPath(); g.moveTo(0, 0); g.lineTo((W / 2) * PX, (H * 0.6) * PX); g.lineTo(W * PX, 0); g.stroke();
  });
  grp.add(piece([[-W / 2, H / 2], [W / 2, H / 2], [W * 0.03, -H * 0.12], [-W * 0.03, -H * 0.12]], 1.05, top));
  return grp;
}

function stickyNote(color: string, seed: number) {
  const W = 70, geo = new THREE.PlaneGeometry(W, W, 40, 40);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i);
    // the bottom curls up a little, more at one corner
    const t = Math.max(0, (-y - W * 0.15) / (W * 0.35));
    p.setZ(i, 0.3 + t * t * (5 + (x / W + 0.5) * 6));
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, paperFace(W, W, color, seed, (g, PX) => {
    const gr = g.createLinearGradient(0, 0, 0, 10 * PX);
    gr.addColorStop(0, 'rgba(120,90,0,0.1)');
    gr.addColorStop(1, 'rgba(120,90,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W * PX, 10 * PX);
  }));
}

function notebookPage(seed: number) {
  const W = 86, H = 110;
  const r = rng(seed);
  const s = new THREE.Shape();
  s.moveTo(-W / 2 + 4, -H / 2);
  s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2 + 4, H / 2);
  // the torn edge where it came out of the spiral
  for (let y = H / 2; y > -H / 2; y -= 2) s.lineTo(-W / 2 + 1.5 + r() * 2.5, y);
  s.closePath();
  for (let k = 0; k < 13; k++) {
    const hole = new THREE.Path();
    hole.absarc(-W / 2 + 6.5, H / 2 - 6 - k * 8.2, 1.6, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  const face = paperFace(W, H, '#fbfaf5', seed, (g, PX) => {
    g.strokeStyle = 'rgba(90,130,190,0.55)';
    g.lineWidth = 0.25 * PX;
    for (let y = 16; y < H; y += 7) { g.beginPath(); g.moveTo(0, y * PX); g.lineTo(W * PX, y * PX); g.stroke(); }
    g.strokeStyle = 'rgba(210,80,90,0.6)';
    g.beginPath(); g.moveTo(16 * PX, 0); g.lineTo(16 * PX, H * PX); g.stroke();
  });
  return cutPiece(s, 0.2, face, mat({ color: '#f1efe8' }), { x: -W / 2, y: -H / 2, w: W, h: H });
}

function label(color: string, border: string, seed: number) {
  const W = 70, H = 36, rr = 7;
  const s = new THREE.Shape();
  // a classic label: rounded corners scooped inwards
  s.moveTo(-W / 2 + rr, -H / 2);
  s.lineTo(W / 2 - rr, -H / 2); s.absarc(W / 2, -H / 2, rr, Math.PI, Math.PI / 2, true);
  s.lineTo(W / 2, H / 2 - rr); s.absarc(W / 2, H / 2, rr, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-W / 2 + rr, H / 2); s.absarc(-W / 2, H / 2, rr, 0, -Math.PI / 2, true);
  s.lineTo(-W / 2, -H / 2 + rr); s.absarc(-W / 2, -H / 2, rr, Math.PI / 2, 0, true);
  const face = paperFace(W, H, color, seed, (g, PX) => {
    g.strokeStyle = border;
    g.lineWidth = 0.7 * PX;
    const p = new Path2D(), m = 3.2, q = rr + 1;
    p.moveTo((m + q) * PX, m * PX);
    p.lineTo((W - m - q) * PX, m * PX); p.arcTo((W - m - q) * PX, (m + q) * PX, (W - m) * PX, (m + q) * PX, q * PX);
    p.lineTo((W - m) * PX, (H - m - q) * PX); p.arcTo((W - m - q) * PX, (H - m - q) * PX, (W - m - q) * PX, (H - m) * PX, q * PX);
    p.lineTo((m + q) * PX, (H - m) * PX); p.arcTo((m + q) * PX, (H - m - q) * PX, m * PX, (H - m - q) * PX, q * PX);
    p.lineTo(m * PX, (m + q) * PX); p.arcTo((m + q) * PX, (m + q) * PX, (m + q) * PX, m * PX, q * PX);
    g.stroke(p);
  });
  return cutPiece(s, 0.25, face, mat({ color: '#efe9dc' }), { x: -W / 2, y: -H / 2, w: W, h: H });
}

// ---- lace doily -------------------------------------------------------------------------------------

function doily(seed: number) {
  const N = 1400, c = canvas(N), g = c.getContext('2d')!;
  const C = N / 2, R = N * 0.48;
  const r = rng(seed);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineCap = 'round';
  g.scale(1, 1);
  // scalloped outer edge with picots
  const sc = 36;
  g.lineWidth = 9;
  g.beginPath();
  for (let k = 0; k < sc; k++) {
    const a0 = (k / sc) * Math.PI * 2, a1 = ((k + 1) / sc) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    g.moveTo(C + Math.cos(a0) * R * 0.9, C + Math.sin(a0) * R * 0.9);
    g.quadraticCurveTo(C + Math.cos(am) * R * 1.06, C + Math.sin(am) * R * 1.06, C + Math.cos(a1) * R * 0.9, C + Math.sin(a1) * R * 0.9);
  }
  g.stroke();
  for (let k = 0; k < sc; k++) { const a = ((k + 0.5) / sc) * Math.PI * 2; g.beginPath(); g.arc(C + Math.cos(a) * R * 0.99, C + Math.sin(a) * R * 0.99, 7, 0, 6.3); g.fill(); }
  // rings of mesh, petals and fans
  const ring = (rad: number, w = 6) => { g.lineWidth = w; g.beginPath(); g.arc(C, C, rad, 0, Math.PI * 2); g.stroke(); };
  ring(R * 0.9); ring(R * 0.62, 8); ring(R * 0.3, 8); ring(R * 0.12, 7);
  g.lineWidth = 4;
  for (let k = 0; k < 72; k++) {
    // a net between the outer rings
    const a = (k / 72) * Math.PI * 2, b = ((k + 1) / 72) * Math.PI * 2;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * R * 0.62, C + Math.sin(a) * R * 0.62);
    g.lineTo(C + Math.cos(b) * R * 0.76, C + Math.sin(b) * R * 0.76);
    g.lineTo(C + Math.cos(a) * R * 0.9, C + Math.sin(a) * R * 0.9);
    g.stroke();
  }
  for (let k = 0; k < 16; k++) {
    // petals between the middle rings
    const a = (k / 16) * Math.PI * 2;
    g.lineWidth = 7;
    g.beginPath();
    g.ellipse(C + Math.cos(a) * R * 0.46, C + Math.sin(a) * R * 0.46, R * 0.13, R * 0.05, a, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(C + Math.cos(a) * R * 0.33, C + Math.sin(a) * R * 0.33); g.lineTo(C + Math.cos(a) * R * 0.59, C + Math.sin(a) * R * 0.59); g.stroke();
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.lineWidth = 6;
    g.beginPath(); g.arc(C + Math.cos(a) * R * 0.21, C + Math.sin(a) * R * 0.21, R * 0.07, 0, Math.PI * 2); g.stroke();
  }
  g.beginPath(); g.arc(C, C, R * 0.05, 0, 6.3); g.fill();
  void r;
  // thicken every thread a little
  const thick = canvas(N), tg = thick.getContext('2d')!;
  for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) tg.drawImage(c, dx, dy);
  g.clearRect(0, 0, N, N);
  g.drawImage(thick, 0, 0);
  // the threads are raised: blur the mask for height
  const h = canvas(N), hg = h.getContext('2d')!;
  hg.fillStyle = '#000';
  hg.fillRect(0, 0, N, N);
  hg.filter = 'blur(2px)';
  hg.drawImage(c, 0, 0);
  const col = canvas(N), colg = col.getContext('2d')!;
  colg.fillStyle = '#f3ecdc';
  colg.fillRect(0, 0, N, N);
  colg.globalAlpha = 0.25;
  colg.filter = 'blur(3px)';
  colg.fillStyle = '#c9bca4';
  colg.drawImage(c, 2, 3);
  colg.filter = 'none';
  colg.globalAlpha = 1;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat({ map: tex(col), alphaMap: tex(c, false), alphaTest: 0.35, normalMap: normalFrom(h, 7), roughness: 0.85, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') }));
  plane.position.z = 0.4;
  return plane;
}

// ---- film strip -----------------------------------------------------------------------------------

function filmStrip() {
  const W = 120, H = 35;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2, H / 2); s.closePath();
  for (let k = 0; k < 3; k++) {
    const x0 = -W / 2 + 6 + k * 37, h = new THREE.Path();
    h.moveTo(x0, -11); h.lineTo(x0 + 33, -11); h.lineTo(x0 + 33, 11); h.lineTo(x0, 11); h.closePath();
    s.holes.push(h);
  }
  for (let x = -W / 2 + 2.5; x < W / 2 - 2; x += 4.75) for (const y of [-15, 13.2]) {
    const h = new THREE.Path();
    h.moveTo(x, y); h.lineTo(x + 2, y); h.lineTo(x + 2, y + 1.8); h.lineTo(x, y + 1.8); h.closePath();
    s.holes.push(h);
  }
  const m = mat({ color: '#141210', roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  return cutPiece(s, 0.2, m, m);
}

// ---- pressed fern and lavender (flat, with a little relief) ------------------------------------------

function pressedPlant(kind: 'fern' | 'lavender', seed: number) {
  const N = 1024, r = rng(seed);
  const col = canvas(N), hei = canvas(N);
  const g = col.getContext('2d')!, h = hei.getContext('2d')!;
  h.fillStyle = '#000';
  h.fillRect(0, 0, N, N);
  const both = (f: (c: CanvasRenderingContext2D, isH: boolean) => void) => { f(g, false); f(h, true); };
  if (kind === 'fern') {
    // a frond: a bending stem with leaflets that get smaller towards the tip
    const pt = (t: number) => [N * 0.5 + Math.sin(t * 2.4) * N * 0.08, N * 0.95 - t * N * 0.88] as const;
    both((c, isH) => {
      c.strokeStyle = isH ? '#fff' : '#6b7a3e';
      c.lineWidth = 7;
      c.beginPath();
      for (let t = 0; t <= 1; t += 0.01) { const [x, y] = pt(t); if (t) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    });
    for (let k = 0; k < 26; k++) {
      const t = 0.08 + k * 0.034;
      const [x, y] = pt(t);
      const L = N * 0.26 * (1 - t * 0.85);
      for (const side of [-1, 1]) {
        const spread = 1.05 - t * 0.3, lean = Math.cos(t * 2.4) * 0.2;
        const ang = (side > 0 ? -spread : Math.PI + spread) + lean - Math.PI / 2;
        const shade = `rgb(${95 + r() * 25},${120 + r() * 25},${60 + r() * 15})`;
        both((c, isH) => {
          c.save();
          c.translate(x, y);
          c.rotate(ang + Math.PI / 2);
          c.fillStyle = isH ? 'rgba(255,255,255,.7)' : shade;
          // a leaflet: long and narrow, a slight tooth along its edges
          c.beginPath();
          c.moveTo(0, 0);
          const teeth = 7;
          for (let q = 1; q <= teeth; q++) { const u = q / teeth, w = L * 0.11 * Math.sin(u * Math.PI) ** 0.8; c.quadraticCurveTo((u - 0.5 / teeth) * L, -w * 1.25, u * L, -w * 0.8); }
          for (let q = teeth - 1; q >= 0; q--) { const u = q / teeth, w = L * 0.11 * Math.sin(u * Math.PI) ** 0.8; c.quadraticCurveTo((u + 0.5 / teeth) * L, w * 1.25, u * L, w * 0.8); }
          c.closePath();
          c.fill();
          c.restore();
        });
      }
    }
  } else {
    const sx = N * 0.5;
    both((c, isH) => {
      c.strokeStyle = isH ? '#fff' : '#7d8a5a';
      c.lineWidth = 6;
      c.beginPath(); c.moveTo(sx, N * 0.97); c.quadraticCurveTo(sx - N * 0.03, N * 0.5, sx + N * 0.02, N * 0.08); c.stroke();
    });
    for (let k = 0; k < 120; k++) {
      const t = Math.pow(r(), 0.8);
      const y = N * 0.08 + t * N * 0.45, x = sx + (r() - 0.5) * N * 0.06 * (0.4 + t);
      const shade = `rgb(${110 + r() * 40},${85 + r() * 30},${170 + r() * 40})`;
      both((c, isH) => {
        c.fillStyle = isH ? 'rgba(255,255,255,.8)' : shade;
        c.beginPath(); c.ellipse(x, y, 9 + r() * 5, 6 + r() * 3, (r() - 0.5) * 1.2, 0, Math.PI * 2); c.fill();
      });
    }
    for (const [y, side] of [[0.7, -1], [0.78, 1]] as const) {
      both((c, isH) => {
        c.fillStyle = isH ? 'rgba(255,255,255,.6)' : '#93a272';
        c.beginPath(); c.ellipse(sx + side * N * 0.07, N * y, N * 0.08, N * 0.012, side * 0.5, 0, Math.PI * 2); c.fill();
      });
    }
  }
  const hb = canvas(N), hbg = hb.getContext('2d')!;
  hbg.filter = 'blur(1.5px)';
  hbg.drawImage(hei, 0, 0);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat({ map: tex(col), normalMap: normalFrom(hb, 2.5), roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide }));
  plane.position.z = 0.2;
  return plane;
}


// ---- paper flower (one ring of petals round a textured middle) ---------------------------------------

function paperFlower(n: number, main: string, light: string, centre: string, seed: number) {
  const m = mat({ map: tex(petalTexture(main, light, light, seed)), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, normalMap: normalFrom(paperHeight(256, 320, seed, 200, 0.15), 1.2) });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.3);');
  };
  const grp = new THREE.Group();
  const r = rng(seed);
  const width = (2 * Math.PI * 9) / n * 1.25;
  for (let ring = 0; ring < 2; ring++) {
    for (let k = 0; k < n; k++) {
      const len = ring ? 15 : 21, w = ring ? width * 0.8 : width;
      const mesh = new THREE.Mesh(petalGeo(w, len, (ring ? 26 : 12) * Math.PI / 180, (ring ? 30 : 18 + (r() - 0.5) * 10) * Math.PI / 180, 0.12, 4 + ring), m);
      mesh.rotation.z = ((k + ring * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.08;
      mesh.position.z = ring * 1.2;
      grp.add(mesh);
    }
  }
  // the middle: a dome of tiny dots
  const cc = canvas(256), cg = cc.getContext('2d')!;
  cg.fillStyle = centre;
  cg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { cg.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(60,30,0,.25)'; cg.beginPath(); cg.arc(r() * 256, r() * 256, 2 + r() * 3, 0, 6.3); cg.fill(); }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat({ map: tex(cc), roughness: 0.9, normalMap: normalFrom(cc, 3) }));
  dome.rotation.x = Math.PI / 2;
  dome.scale.set(1, 0.5, 1);
  dome.position.z = 2.4;
  grp.add(dome);
  return grp;
}


// ---- bouquet: a pleated kraft wrap with a satin bow, and folded paper leaves ---------------------

/** A flat ribbon along a path (a strip facing up), for bows and bands. */
function ribbon(pts: THREE.Vector3[], width: number, material: THREE.Material, segs = 120) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const P = curve.getSpacedPoints(segs);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = curve.getTangent(i / segs);
    const side = new THREE.Vector3(-t.y, t.x, 0).normalize().multiplyScalar(width / 2);
    // a little twist so the satin catches the light differently along it
    side.z = Math.sin(i / segs * Math.PI * 2) * width * 0.15;
    const a = P[i].clone().add(side), b = P[i].clone().sub(side);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    uv.push(0, i / segs, 1, i / segs);
    if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function bouquetWrap(seed: number) {
  const grp = new THREE.Group();
  const kraft = mottled(512, 512, '#c49a6c', seed, 0.1);
  const kg = kraft.getContext('2d')!;
  const r = rng(seed);
  kg.strokeStyle = 'rgba(80,50,20,0.25)';
  for (let i = 0; i < 1200; i++) { let x = r() * 512, y = r() * 512, a = r() * 6.3; kg.beginPath(); kg.moveTo(x, y); for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 0.6; x += Math.cos(a) * 3; y += Math.sin(a) * 3; kg.lineTo(x, y); } kg.stroke(); }
  const face = mat({ map: tex(kraft), normalMap: normalFrom(paperHeight(512, 512, seed, 800, 0.18), 1.6), roughness: 0.9, side: THREE.DoubleSide });
  // pleated cone: narrow at the bottom, a fan of panels folding in and out
  const panels = 9, topW = 104, botW = 18, H = 110, top = 50, bottom = -60;
  for (let k = 0; k < panels; k++) {
    const u0 = k / panels - 0.5, u1 = (k + 1) / panels - 0.5;
    const zt0 = (k % 2 ? 6 : 0), zt1 = ((k + 1) % 2 ? 6 : 0);
    const g = new THREE.BufferGeometry();
    const pts = [
      u0 * botW, bottom, 2, u1 * botW, bottom, 2,
      u1 * topW, top + Math.sin(u1 * 9) * 2, zt1 + 3, u0 * topW, top + Math.sin(u0 * 9) * 2, zt0 + 3,
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0 + 0.5, 0, u1 + 0.5, 0, u1 + 0.5, 1, u0 + 0.5, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, face));
  }
  void H;
  // a turned-back cuff along the top
  const cuffG = new THREE.PlaneGeometry(topW + 4, 6, 40, 1);
  const cp = cuffG.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, 9 + Math.sin(cp.getX(i) * 0.55) * 1.6 + (cp.getY(i) > 0 ? 0.8 : 0));
  cuffG.computeVertexNormals();
  const cuff = new THREE.Mesh(cuffG, mat({ map: tex(kraft), roughness: 0.9, color: '#fff1dc', side: THREE.DoubleSide }));
  cuff.position.y = top - 2;
  grp.add(cuff);
  // a satin band and bow round the waist
  const satin = mat({ color: '#d84a7a', roughness: 0.32, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffc0d8'), side: THREE.DoubleSide });
  const wy = -22, ww = 46;
  grp.add(ribbon([V(-ww / 2, wy - 2, 9), V(0, wy, 11), V(ww / 2, wy - 2, 9)], 7, satin, 40));
  grp.add(ribbon([V(0, wy, 12), V(-8, wy + 7, 13), V(-17, wy + 6, 12.5), V(-18, wy - 2, 12), V(-8, wy - 3, 12.5), V(0, wy, 13)], 6.5, satin, 80));
  grp.add(ribbon([V(0, wy, 12), V(8, wy + 7, 13), V(17, wy + 6, 12.5), V(18, wy - 2, 12), V(8, wy - 3, 12.5), V(0, wy, 13)], 6.5, satin, 80));
  grp.add(ribbon([V(0, wy, 13), V(-5, wy - 12, 12), V(-9, wy - 24, 11), V(-13, wy - 33, 10.5)], 5.5, satin, 40));
  grp.add(ribbon([V(0, wy, 13), V(5, wy - 12, 12), V(10, wy - 23, 11), V(15, wy - 31, 10.5)], 5.5, satin, 40));
  const knot = new THREE.Mesh(new THREE.SphereGeometry(3.6, 24, 16), satin);
  knot.scale.set(1, 1.1, 0.7);
  knot.position.set(0, wy, 13.5);
  grp.add(knot);
  return grp;
}

function paperLeaves(seed: number) {
  const grp = new THREE.Group();
  const r = rng(seed);
  const leaf = (len: number, wid: number, color: string, ang: number, x: number, y: number, z: number) => {
    const c = mottled(256, 512, color, Math.floor(r() * 1000), 0.06);
    const g = c.getContext('2d')!;
    g.strokeStyle = 'rgba(255,255,230,0.25)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(128, 512); g.lineTo(128, 0); g.stroke();
    for (let k = 1; k < 9; k++) { g.lineWidth = 1.5; g.beginPath(); g.moveTo(128, 512 - k * 55); g.lineTo(30, 512 - k * 55 - 60); g.moveTo(128, 512 - k * 55); g.lineTo(226, 512 - k * 55 - 60); g.stroke(); }
    const m = mat({ map: tex(c), roughness: 0.85, side: THREE.DoubleSide, normalMap: normalFrom(paperHeight(256, 512, seed, 200, 0.15), 1.2) });
    const half = (side: 1 | -1) => {
      const geo = new THREE.BufferGeometry();
      const n = 16, pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, w = wid * Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.5;
        // folded along the midrib: each half rises a little towards its edge
        pos.push(0, t * len, 0, side * w, t * len, w * 0.45);
        uv.push(0.5, t, 0.5 + side * 0.5, t);
        if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, m);
    };
    const l = new THREE.Group();
    l.add(half(1), half(-1));
    l.rotation.z = ang;
    l.position.set(x, y, z);
    grp.add(l);
  };
  const greens = ['#5f8a4c', '#6f9a58', '#4f7a43', '#7aa564'];
  const fan = [[-1.25, 62], [-0.8, 72], [-0.35, 78], [0.35, 78], [0.8, 72], [1.25, 62], [-0.05, 70]];
  fan.forEach(([a, len], i) => leaf(len, 18 + r() * 5, greens[i % greens.length], a + (r() - 0.5) * 0.1, 0, -40, i * 0.6));
  return grp;
}


// ---- a pressed flower on its stem -------------------------------------------------------------------

function pressedFlower(main: string, dark: string, seed: number) {
  const W = 660, H = 900, r = rng(seed);
  const col = canvas(W, H), hei = canvas(W, H);
  const g = col.getContext('2d')!, h = hei.getContext('2d')!;
  h.fillStyle = '#000';
  h.fillRect(0, 0, W, H);
  const both = (f: (c: CanvasRenderingContext2D, isH: boolean) => void) => { f(g, false); f(h, true); };
  const cx = W * 0.5, cy = H * 0.3;
  // stem and two leaves, dried to a soft olive
  both((c, isH) => {
    c.strokeStyle = isH ? '#fff' : '#7d8656';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx, cy); c.bezierCurveTo(cx + 30, H * 0.55, cx - 40, H * 0.75, cx + 10, H * 0.97); c.stroke();
  });
  for (const [t, side] of [[0.6, -1], [0.75, 1]] as const) {
    both((c, isH) => {
      c.save();
      c.translate(cx + (side < 0 ? 8 : -6), H * t);
      c.rotate(side * 0.9);
      c.fillStyle = isH ? 'rgba(255,255,255,.6)' : '#8c9663';
      c.beginPath(); c.ellipse(side * 60, 0, 66, 17, 0, 0, Math.PI * 2); c.fill();
      if (!isH) { c.strokeStyle = 'rgba(60,70,30,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(side * 120, 0); c.stroke(); }
      c.restore();
    });
  }
  // five wide petals, thin and a little see-through, with darker veins towards the middle
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + r() * 0.2;
    const L = 165 + r() * 20, w = 95 + r() * 15;
    both((c, isH) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(a);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(L * 0.35, -w * 0.75, L * 1.05, -w * 0.62, L, 0);
      c.bezierCurveTo(L * 1.05, w * 0.62, L * 0.35, w * 0.75, 0, 0);
      if (isH) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fill(); }
      else {
        const gr = c.createRadialGradient(0, 0, 10, 0, 0, L);
        gr.addColorStop(0, dark);
        gr.addColorStop(0.35, main);
        gr.addColorStop(1, main);
        c.fillStyle = gr;
        c.globalAlpha = 0.93;
        c.fill();
        c.globalAlpha = 1;
        c.strokeStyle = 'rgba(80,30,40,.14)';
        c.lineWidth = 1.5;
        for (let v = -3; v <= 3; v++) { c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(L * 0.5, v * w * 0.12, L * 0.92, v * w * 0.2); c.stroke(); }
      }
      c.restore();
    });
  }
  both((c, isH) => {
    c.fillStyle = isH ? '#fff' : '#d8b25a';
    c.beginPath(); c.arc(cx, cy, 22, 0, Math.PI * 2); c.fill();
    if (!isH) for (let i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? '#9a6a2a' : '#f2d98a'; c.beginPath(); c.arc(cx + (r() - 0.5) * 34, cy + (r() - 0.5) * 34, 2.5, 0, 6.3); c.fill(); }
  });
  for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(60,30,30,.05)'; g.fillRect(r() * W, r() * H, 2, 2); }
  const hb = canvas(W, H), hbg = hb.getContext('2d')!;
  hbg.filter = 'blur(2px)';
  hbg.drawImage(hei, 0, 0);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(55, 75), mat({ map: tex(col), normalMap: normalFrom(hb, 2.5), roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide }));
  plane.position.z = 0.2;
  return plane;
}

export const ELEMENTS: Element[] = [
  { id: 'wax-red', name: 'Mühür (kırmızı)', folder: 'Stickers', tags: ['mühür', 'zarf'], build: () => ({ obj: waxSeal('#8e1a22', 3, 'heart'), opts: { rake: 1.3 } }) },
  { id: 'wax-gold', name: 'Mühür (altın)', folder: 'Stickers', tags: ['mühür'], build: () => ({ obj: (() => { const m = waxSeal('#c79a3c', 8, 'flower'); (m.material as THREE.MeshPhysicalMaterial).metalness = 0.75; (m.material as THREE.MeshPhysicalMaterial).roughness = 0.3; return m; })(), opts: { rake: 1.3, env: 0.9 } }) },
  { id: 'button-wood', name: 'Ahşap düğme', folder: 'Stickers', tags: ['düğme'], build: () => ({ obj: button('wood', 4) }) },
  { id: 'button-pearl', name: 'Sedef düğme', folder: 'Stickers', tags: ['düğme'], build: () => ({ obj: button('pearl', 5), opts: { env: 1.0 } }) },
  { id: 'button-red', name: 'Kırmızı düğme', folder: 'Stickers', tags: ['düğme'], build: () => ({ obj: button('red', 6), opts: { env: 0.8 } }) },
  { id: 'clip-silver', name: 'Ataş (gümüş)', folder: 'Stickers', tags: ['ataş', 'tutturucu'], build: () => ({ obj: paperClip(false), opts: { env: 1.2 } }) },
  { id: 'clip-gold', name: 'Ataş (altın)', folder: 'Stickers', tags: ['ataş', 'tutturucu'], build: () => ({ obj: paperClip(true), opts: { env: 1.2 } }) },
  { id: 'ticket-red', name: 'Bilet (kırmızı)', folder: 'Frames', tags: ['bilet'], build: () => ({ obj: ticket('#b6463d', '#f6ead2', 11, 'ADMIT ONE', 'GOOD FOR ONE · 2026') }) },
  { id: 'ticket-cream', name: 'Bilet (krem)', folder: 'Frames', tags: ['bilet'], build: () => ({ obj: ticket('#efe1c3', '#7a2e2a', 12, 'SİNEMA', 'BİR KİŞİLİK · 2026') }) },
  { id: 'tag-kraft', name: 'Kraft etiket', folder: 'Frames', tags: ['etiket', 'ip'], build: () => ({ obj: kraftTag(13) }) },
  { id: 'shell-scallop', name: 'Deniz kabuğu', folder: 'Stickers', tags: ['deniz', 'kabuk'], build: () => ({ obj: scallop(14) }) },
  { id: 'heart-puffy', name: 'Parlak kalp', folder: 'Stickers', tags: ['kalp'], build: () => ({ obj: puffyHeart('#e2507e'), opts: { env: 0.9 } }) },
  { id: 'pressed-daisy', name: 'Kurutulmuş papatya', folder: 'Stickers', tags: ['çiçek', 'kurutulmuş'], build: () => ({ obj: pressedDaisy(15), opts: { shadow: 0.5 } }) },
  { id: 'pressed-fern', name: 'Kurutulmuş eğrelti', folder: 'Stickers', tags: ['yaprak', 'kurutulmuş'], build: () => ({ obj: pressedPlant('fern', 16), opts: { shadow: 0.5 } }) },
  { id: 'pressed-lavender', name: 'Kurutulmuş lavanta', folder: 'Stickers', tags: ['çiçek', 'kurutulmuş'], build: () => ({ obj: pressedPlant('lavender', 17), opts: { shadow: 0.5 } }) },
  { id: 'rose-pink', name: 'Kağıt gül (pembe)', folder: 'Stickers', tags: ['çiçek', 'gül'], build: () => ({ obj: paperRose('#e98fa6', '#b34766', '#f7c9d4', 18) }) },
  { id: 'rose-cream', name: 'Kağıt gül (krem)', folder: 'Stickers', tags: ['çiçek', 'gül'], build: () => ({ obj: paperRose('#f2dcc0', '#c99a6c', '#fff6ea', 19) }) },
  { id: 'heart-felt', name: 'Keçe kalp', folder: 'Stickers', tags: ['kalp', 'keçe'], build: () => ({ obj: feltHeart('#b8232f') }) },
  { id: 'starfish', name: 'Deniz yıldızı', folder: 'Stickers', tags: ['deniz'], build: () => ({ obj: starfish(20) }) },
  { id: 'binder-clip', name: 'Kıskaç', folder: 'Stickers', tags: ['tutturucu'], build: () => ({ obj: binderClip(), opts: { env: 1 } }) },
  { id: 'pin-red', name: 'Raptiye (kırmızı)', folder: 'Stickers', tags: ['tutturucu', 'raptiye'], build: () => ({ obj: pushPin('#c3242f'), opts: { env: 0.9 } }) },
  { id: 'pin-cream', name: 'Raptiye (krem)', folder: 'Stickers', tags: ['tutturucu', 'raptiye'], build: () => ({ obj: pushPin('#efe3cf'), opts: { env: 0.9 } }) },
  { id: 'safety-pin', name: 'Çengelli iğne', folder: 'Stickers', tags: ['tutturucu'], build: () => ({ obj: safetyPin(false), opts: { env: 1.2 } }) },
  { id: 'safety-pin-gold', name: 'Çengelli iğne (altın)', folder: 'Stickers', tags: ['tutturucu'], build: () => ({ obj: safetyPin(true), opts: { env: 1.2 } }) },
  { id: 'brad', name: 'Çıtçıt (altın)', folder: 'Stickers', tags: ['tutturucu'], build: () => ({ obj: brad(), opts: { env: 1.2 } }) },
  { id: 'staple', name: 'Zımba teli', folder: 'Stickers', tags: ['tutturucu'], build: () => ({ obj: staple(), opts: { env: 1.2 } }) },
  { id: 'washi-gingham', name: 'Washi (pötikare)', folder: 'Washi', tags: ['bant'], build: () => ({ obj: washi('gingham', '#f6d6dc', '#e48fa1', 23), opts: { shadow: 0.4 } }) },
  { id: 'washi-dots', name: 'Washi (puantiye)', folder: 'Washi', tags: ['bant'], build: () => ({ obj: washi('dots', '#cfe6dc', '#fffaf2', 24), opts: { shadow: 0.4 } }) },
  { id: 'washi-floral', name: 'Washi (çiçekli)', folder: 'Washi', tags: ['bant'], build: () => ({ obj: washi('floral', '#f6efe1', '#000', 25), opts: { shadow: 0.4 } }) },
  { id: 'washi-grid', name: 'Washi (kareli kraft)', folder: 'Washi', tags: ['bant'], build: () => ({ obj: washi('grid', '#d2b48c', 'rgba(255,255,255,.6)', 26), opts: { shadow: 0.4 } }) },
  { id: 'polaroid', name: 'Polaroid çerçeve', folder: 'Frames', tags: ['çerçeve', 'polaroid'], build: () => ({ obj: polaroidFrame(27) }) },
  { id: 'envelope-kraft', name: 'Zarf (kraft)', folder: 'Frames', tags: ['zarf'], build: () => ({ obj: envelope('#caa274', '#8b5a3c', 28) }) },
  { id: 'envelope-pink', name: 'Zarf (pembe)', folder: 'Frames', tags: ['zarf'], build: () => ({ obj: envelope('#f1cfd4', '#b84f68', 29) }) },
  { id: 'sticky-yellow', name: 'Yapışkan not', folder: 'Frames', tags: ['not'], build: () => ({ obj: stickyNote('#f7e27c', 30) }) },
  { id: 'notebook-page', name: 'Defter yaprağı', folder: 'Frames', tags: ['not', 'kağıt'], build: () => ({ obj: notebookPage(31) }) },
  { id: 'label-cream', name: 'Etiket (krem)', folder: 'Frames', tags: ['etiket'], build: () => ({ obj: label('#f5ecd9', '#9c3b35', 32) }) },
  { id: 'label-blue', name: 'Etiket (mavi)', folder: 'Frames', tags: ['etiket'], build: () => ({ obj: label('#dfe8ef', '#2e4e74', 33) }) },
  { id: 'doily', name: 'Dantel', folder: 'Frames', tags: ['dantel'], build: () => ({ obj: doily(34), opts: { shadow: 0.7 } }) },
  { id: 'flower-pink', name: 'Kağıt çiçek (pembe)', folder: 'Stickers', tags: ['çiçek'], build: () => ({ obj: paperFlower(8, '#e2508c', '#ffd1e0', '#f2b33d', 40) }) },
  { id: 'flower-peach', name: 'Kağıt çiçek (şeftali)', folder: 'Stickers', tags: ['çiçek'], build: () => ({ obj: paperFlower(6, '#e98a5a', '#ffe0c8', '#8a4a2a', 41) }) },
  { id: 'flower-lilac', name: 'Kağıt çiçek (lila)', folder: 'Stickers', tags: ['çiçek'], build: () => ({ obj: paperFlower(12, '#8a6ad6', '#e6dcff', '#ffd84a', 42) }) },
  { id: 'flower-white', name: 'Kağıt çiçek (beyaz)', folder: 'Stickers', tags: ['çiçek'], build: () => ({ obj: paperFlower(10, '#efe6d6', '#ffffff', '#f2b33d', 43) }) },
  { id: 'peony', name: 'Kağıt şakayık', folder: 'Stickers', tags: ['çiçek'], build: () => ({ obj: paperRose('#f29bb4', '#c0507a', '#ffe3ec', 44) }) },
  { id: 'tag-kraft-h', name: 'Kraft etiket (yatay)', folder: 'Frames', tags: ['etiket', 'ip'], build: () => ({ obj: (() => { const g = kraftTag(45); g.rotation.z = Math.PI / 2; return g; })() }) },
  { id: 'bouquet-wrap', name: 'Buket ambalajı', folder: 'Stickers', tags: ['buket', 'kraft'], build: () => ({ obj: bouquetWrap(46) }) },
  { id: 'paper-leaves', name: 'Kağıt yapraklar', folder: 'Stickers', tags: ['yaprak'], build: () => ({ obj: paperLeaves(47) }) },
  { id: 'pressed-pink', name: 'Kurutulmuş çiçek (pembe)', folder: 'Stickers', tags: ['çiçek', 'kurutulmuş'], build: () => ({ obj: pressedFlower('#e9a0b4', '#a24d6a', 48), opts: { shadow: 0.5 } }) },
  { id: 'pressed-blue', name: 'Kurutulmuş çiçek (mavi)', folder: 'Stickers', tags: ['çiçek', 'kurutulmuş'], build: () => ({ obj: pressedFlower('#9fb5e0', '#4e6aa8', 49), opts: { shadow: 0.5 } }) },
  { id: 'film-strip', name: 'Film şeridi', folder: 'Frames', tags: ['film'], build: () => ({ obj: filmStrip(), opts: { env: 0.8 } }) },
];

export function renderElement(e: Element) {
  const { obj, opts } = e.build();
  return shot(obj, opts);
}

/** Renders elements to PNG data URLs (run in the browser through the dev server). */
export async function renderAll(ids?: string[]) {
  await document.fonts.load('700 40px "Playfair Display"');
  await document.fonts.load('600 40px "Courier Prime"');
  const out: { id: string; name: string; folder: string; tags: string[]; w: number; h: number; png: string }[] = [];
  for (const e of ELEMENTS) {
    if (ids && !ids.includes(e.id)) continue;
    const c = trim(renderElement(e));
    out.push({ id: e.id, name: e.name, folder: e.folder, tags: e.tags, w: c.width, h: c.height, png: c.toDataURL('image/png') });
  }
  return out;
}

// ---- fasteners in two parts (the back leg goes under the paper it holds) ---------------------------

function clipParts(gold: boolean) {
  const m = mat({ color: gold ? '#e2b85a' : '#d7dade', metalness: 1, roughness: 0.18 });
  const P = [V(5, -12), V(5, 18), V(5.4, 20.6), V(7.3, 22.2), V(9.7, 22.2), V(11.6, 20.6), V(12, 18), V(12, -19), V(11.3, -22.4), V(8.6, -24.6), V(5.4, -24.6), V(2.7, -22.4), V(2, -19), V(2, 24), V(2.8, 27.4), V(5.4, 29.6), V(9.6, 29.6), V(13.5, 27.4), V(15, 24), V(15, 2)]
    .map((v) => V(v.x - 8.5, v.y - 2.5, 0.55));
  // the inner loop is the leg under the paper; the rest lies on top
  return { back: tube(P.slice(0, 8), 0.55, m, 200), front: tube(P.slice(6), 0.55, m, 300) };
}

/** [key, back, front, frame width, frame height] — frames match the fastener boxes in the app. */
export function fastenerParts(): { key: string; back: THREE.Object3D | null; front: THREE.Object3D; w: number; h: number }[] {
  const clip = clipParts(false), gold = clipParts(true);
  const center = (o: THREE.Object3D) => {
    const b = new THREE.Box3().setFromObject(o);
    const c = b.getCenter(new THREE.Vector3());
    o.position.x -= c.x;
    o.position.y -= c.y;
    return o;
  };
  return [
    { key: 'staple', back: null, front: staple(), w: 32, h: 32 * 44 / 220 },
    { key: 'clip', back: clip.back, front: clip.front, w: 62 * 110 / 300, h: 62 },
    { key: 'clipGold', back: gold.back, front: gold.front, w: 62 * 110 / 300, h: 62 },
    { key: 'brad', back: null, front: brad(), w: 15, h: 15 },
    { key: 'pin', back: null, front: center(pushPin('#c3242f')), w: 30, h: 30 * 120 / 100 },
    { key: 'binder', back: null, front: center(binderClip()), w: 46, h: 46 * 190 / 200 },
    { key: 'safety', back: null, front: center(safetyPin(false)), w: 56, h: 56 * 80 / 300 },
  ];
}

export async function renderFasteners() {
  const out: { key: string; part: string; png: string }[] = [];
  for (const f of fastenerParts()) {
    const frame = { w: f.w, h: f.h };
    out.push({ key: f.key, part: 'front', png: shot(f.front, { frame, env: 1.2, px: 700 }).toDataURL('image/png') });
    if (f.back) out.push({ key: f.key, part: 'back', png: shot(f.back, { frame, env: 1.2, px: 700, shadow: 0 }).toDataURL('image/png') });
  }
  return out;
}
