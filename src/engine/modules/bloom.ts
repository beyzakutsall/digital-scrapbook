// The opening paper flower: a bud of cut paper petals sitting on the page. Tap it and the
// petals unfurl ring by ring (outer first), each on its own little spring, until the
// flower lies open around a card with a photo or a few words. Tap again and it folds
// shut, inner petals first. Drawn in 3D with soft daylight and its shadow on the paper.

import * as THREE from 'three';
import { registerModule, type ModuleContext } from '../modules';
import { assetUrl } from '../../lib/assets';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';
import {
  clamp01, coverDraw, daylight, drawInto, grainNormals, loadImage, mix, mixHex, paperRenderer, resFor, rng, smooth,
} from './paper3d';

interface Pose { base: number; curl: number; cup: number; lift: number; r0: number }
interface Ring { turn: number; len: number; shut: Pose; open: Pose; win: [number, number] }

/**
 * Outer, middle and inner ring: how each sits as a bud and when open (angles in degrees,
 * lengths in units of the open flower's radius). As a bud the petals stand up and wrap
 * round each other; open, they lie almost flat with their edges cupped a little.
 */
const RINGS: Ring[] = [
  { turn: 0, len: 0.8, shut: { base: 68, curl: 100, cup: 0.08, lift: 0, r0: 0.33 }, open: { base: 5, curl: 9, cup: 0.07, lift: 0, r0: 0.2 }, win: [0, 0.55] },
  { turn: 0.5, len: 0.64, shut: { base: 72, curl: 112, cup: 0.08, lift: 0.01, r0: 0.26 }, open: { base: 10, curl: 16, cup: 0.1, lift: 0.04, r0: 0.18 }, win: [0.15, 0.75] },
  { turn: 0.25, len: 0.5, shut: { base: 78, curl: 140, cup: 0.06, lift: 0.02, r0: 0.18 }, open: { base: 20, curl: 22, cup: 0.12, lift: 0.07, r0: 0.15 }, win: [0.38, 0.92] },
];

const SEG_U = 10, SEG_V = 24;
const D2R = Math.PI / 180;

type Shape = 'round' | 'heart' | 'pointed';

/** One petal cut from coloured paper: base at the bottom, tip at the top. */
function petalCanvas(color: string, tip: string, shape: Shape, seed: number) {
  const W = 256, H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const p = new Path2D();
  p.moveTo(0.42 * W, H);
  p.bezierCurveTo(0.1 * W, 0.82 * H, -0.02 * W, 0.5 * H, 0.06 * W, 0.3 * H);
  if (shape === 'heart') {
    p.bezierCurveTo(0.12 * W, 0.06 * H, 0.4 * W, -0.01 * H, 0.5 * W, 0.08 * H);
    p.bezierCurveTo(0.6 * W, -0.01 * H, 0.88 * W, 0.06 * H, 0.94 * W, 0.3 * H);
  } else if (shape === 'pointed') {
    p.bezierCurveTo(0.14 * W, 0.12 * H, 0.42 * W, 0.04 * H, 0.5 * W, 0.0 * H);
    p.bezierCurveTo(0.58 * W, 0.04 * H, 0.86 * W, 0.12 * H, 0.94 * W, 0.3 * H);
  } else {
    p.bezierCurveTo(0.14 * W, 0.08 * H, 0.36 * W, 0.0, 0.5 * W, 0.01 * H);
    p.bezierCurveTo(0.64 * W, 0.0, 0.86 * W, 0.08 * H, 0.94 * W, 0.3 * H);
  }
  p.bezierCurveTo(1.02 * W, 0.5 * H, 0.9 * W, 0.82 * H, 0.58 * W, H);
  p.closePath();
  g.save();
  g.clip(p);
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, mixHex(color, '#fffaf4', 0.45));
  grad.addColorStop(0.35, color);
  grad.addColorStop(0.8, mixHex(color, tip, 0.55));
  grad.addColorStop(1, tip);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // fine veins fanning out from the base
  const r = rng(seed);
  g.strokeStyle = mixHex(tip, '#5a2a2a', 0.35);
  g.globalAlpha = 0.09;
  g.lineWidth = 1.4;
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 1.1 + (r() - 0.5) * 0.06;
    g.beginPath();
    g.moveTo(W / 2, H);
    g.quadraticCurveTo(W / 2 + Math.sin(a) * W * 0.35, H * 0.55, W / 2 + Math.sin(a) * W * 0.62, H * (0.12 + Math.abs(a) * 0.25));
    g.stroke();
  }
  // pulp speckle
  g.globalAlpha = 1;
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(90,40,40,0.05)';
    g.fillRect(r() * W, r() * H, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // the cut edge: the paper's core is paler than its printed face
  g.strokeStyle = 'rgba(255,248,242,0.8)';
  g.lineWidth = 7;
  g.stroke(p);
  g.strokeStyle = 'rgba(120,60,60,0.12)';
  g.lineWidth = 2;
  g.stroke(p);
  g.restore();
  return c;
}

/** The card in the middle: a photo or a few words, cut to a hexagon or a circle. */
function cardShape(kind: string, rc: number) {
  const s = new THREE.Shape();
  if (kind === 'circle') {
    s.absarc(0, 0, rc, 0, Math.PI * 2, false);
    return s;
  }
  const k = 0.12;   // rounded corners
  const pt = (i: number) => {
    const a = Math.PI / 2 + (i * Math.PI) / 3;
    return new THREE.Vector2(Math.cos(a) * rc, Math.sin(a) * rc);
  };
  for (let i = 0; i < 6; i++) {
    const a = pt(i), b = pt(i + 1), prev = pt(i - 1);
    const from = a.clone().lerp(prev, k), to = a.clone().lerp(b, k);
    if (i === 0) s.moveTo(from.x, from.y);
    else s.lineTo(from.x, from.y);
    s.quadraticCurveTo(a.x, a.y, to.x, to.y);
  }
  s.closePath();
  return s;
}

interface Petal { ring: number; k: number; angle: number; mesh: THREE.Mesh; geo: THREE.BufferGeometry; o: number; v: number; jFold: number; jTwist: number; jCurl: number }

registerModule({
  id: 'bloom',
  name: 'Açan kağıt çiçek',
  description: 'Kağıttan bir gonca: dokun, yapraklar sırayla açılır ve ortadaki fotoğraf görünür; yine dokun, kapanır.',
  icon: '🌷',
  defaultSize: [640, 640],
  defaultConfig: { petals: 6, rings: 3, color: '#f4b9c3', tip: '#e27f98', shape: 'round', center: 'hex', photo: '', text: 'aç beni', cardColor: '#fffaf3', auto: false },
  mount(root, ctx0) {
    let ctx: ModuleContext = ctx0;
    const W = ctx.width, H = ctx.height;
    const res = resFor(W, H);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * res);
    cv.height = Math.round(H * res);
    Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    root.appendChild(cv);
    const S = Math.min(W, H);
    // only the flower itself takes taps; the rest of the box lets the page turn
    const hit = document.createElement('div');
    Object.assign(hit.style, {
      position: 'absolute', left: `${W / 2 - S * 0.36}px`, top: `${H / 2 - S * 0.36}px`, width: `${S * 0.72}px`, height: `${S * 0.72}px`,
      borderRadius: '50%', cursor: 'pointer', pointerEvents: ctx.playing ? 'auto' : 'none', touchAction: 'manipulation',
    });
    root.appendChild(hit);

    let gl = true;
    try { paperRenderer(); } catch { gl = false; }

    // ---- scene -----------------------------------------------------------------------
    const scene = new THREE.Scene();
    const aspect = W / H;
    const halfH = (aspect >= 1 ? 1.1 : 1.1 / aspect);
    const cam = new THREE.PerspectiveCamera(18, aspect, 0.1, 50);
    cam.position.set(0, 0, halfH / Math.tan(9 * D2R));
    cam.lookAt(0, 0, 0);
    const lights = gl ? daylight(scene, 1) : null;
    const flower = new THREE.Group();
    scene.add(flower);

    let petals: Petal[] = [];
    let mats: THREE.Material[] = [];
    let texs: THREE.Texture[] = [];
    let card: THREE.Mesh | null = null;
    let calyx: THREE.Mesh | null = null;
    let cardCanvas: HTMLCanvasElement | null = null;
    let cardTex: THREE.CanvasTexture | null = null;
    let flat: HTMLCanvasElement | null = null;   // 2D stand-in without WebGL
    let rings = RINGS;
    let rc = 0.34;

    const drawCard = async () => {
      const c = ctx.config;
      if (!cardCanvas) return;
      const N = cardCanvas.width;
      const g = cardCanvas.getContext('2d')!;
      const shape = new Path2D();
      if (String(c.center) === 'circle') shape.arc(N / 2, N / 2, N * 0.5, 0, Math.PI * 2);
      else {
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 - (i * Math.PI) / 3;
          const x = N / 2 + Math.cos(a) * N * 0.5, y = N / 2 + Math.sin(a) * N * 0.5;
          if (i) shape.lineTo(x, y); else shape.moveTo(x, y);
        }
        shape.closePath();
      }
      const paint = (img: HTMLImageElement | null) => {
        g.clearRect(0, 0, N, N);
        g.fillStyle = String(c.cardColor ?? '#fffaf3');
        g.fillRect(0, 0, N, N);
        if (img) {
          g.save();
          g.translate(N / 2, N / 2);
          g.scale(0.9, 0.9);
          g.translate(-N / 2, -N / 2);
          g.clip(shape);
          coverDraw(g, img, 0, 0, N, N);
          g.restore();
        } else {
          const t = String(c.text ?? '');
          g.fillStyle = mixHex(String(c.tip ?? '#e27f98'), '#3b2020', 0.45);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          const lines = t.split('\n').slice(0, 3);
          const fs = Math.min(N * 0.2, (N * 1.25) / Math.max(4, ...lines.map((l) => l.length)));
          g.font = `600 ${fs}px Caveat, cursive`;
          lines.forEach((l, i) => g.fillText(l, N / 2, N / 2 + (i - (lines.length - 1) / 2) * fs * 1.05));
        }
        g.strokeStyle = 'rgba(80,50,40,0.12)';
        g.lineWidth = N * 0.008;
        g.stroke(shape);
        if (cardTex) cardTex.needsUpdate = true;
        render();
      };
      paint(null);
      if (document.fonts?.load) void document.fonts.load(`600 40px Caveat`).then(() => paint(lastImg));
      const id = String(c.photo ?? '');
      if (!id) { lastImg = null; return; }
      const url = await assetUrl(id);
      if (!url) return;
      lastImg = await loadImage(url);
      paint(lastImg);
    };
    let lastImg: HTMLImageElement | null = null;

    const clear = () => {
      for (const p of petals) { flower.remove(p.mesh); p.geo.dispose(); }
      if (card) { flower.remove(card); card.geometry.dispose(); }
      if (calyx) { flower.remove(calyx); calyx.geometry.dispose(); }
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
      petals = [];
      mats = [];
      texs = [];
      card = calyx = null;
    };

    const build = () => {
      clear();
      const c = ctx.config;
      const n = [5, 6, 8].includes(Number(c.petals)) ? Number(c.petals) : 6;
      rings = Number(c.rings) === 2 ? [RINGS[0], { ...RINGS[2], win: [0.3, 0.9] as [number, number] }] : RINGS;
      const color = String(c.color ?? '#f4b9c3'), tip = String(c.tip ?? '#e27f98');
      const shape = (['round', 'heart', 'pointed'].includes(String(c.shape)) ? String(c.shape) : 'round') as Shape;
      rc = String(c.center) === 'circle' ? 0.31 : 0.34;
      const pc = petalCanvas(color, tip, shape, 11);
      flat = pc;
      cardCanvas = document.createElement('canvas');
      cardCanvas.width = cardCanvas.height = 512;
      if (!gl) { void drawCard(); render(); return; }
      const tex = new THREE.CanvasTexture(pc);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      texs.push(tex);
      const grain = grainNormals();
      grain.repeat.set(3, 3);
      const petalMat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.93, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35) });
      petalMat.shadowSide = THREE.DoubleSide;
      // the underside of each petal is the paper's paler back
      petalMat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.95), 0.42);`);
      };
      const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
      mats.push(petalMat, depthMat);
      rings.forEach((ring, ri) => {
        const width = ((2 * Math.PI * (ring.open.r0 + ring.len * 0.6)) / n) * 1.12;
        for (let k = 0; k < n; k++) {
          const geo = new THREE.PlaneGeometry(1, 1, SEG_U, SEG_V);
          geo.userData.width = width;
          const mesh = new THREE.Mesh(geo, petalMat);
          mesh.customDepthMaterial = depthMat;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.renderOrder = ri;
          flower.add(mesh);
          const seed = rng(ri * 19 + k * 7 + 3);
          petals.push({
            ring: ri, k, angle: ((k + ring.turn) / n) * Math.PI * 2, mesh, geo, o: 0, v: 0,
            jFold: (seed() * 2 - 1) * 3, jTwist: (seed() * 2 - 1) * 2.5, jCurl: (seed() * 2 - 1) * 5,
          });
        }
      });
      // a darker heart under the petals (seen between them while it is a bud)
      const calMat = new THREE.MeshStandardMaterial({ color: mixHex(tip, '#4a2a22', 0.35), roughness: 0.95 });
      calyx = new THREE.Mesh(new THREE.CircleGeometry(0.27, 40), calMat);
      calyx.position.z = 0.002;
      calyx.receiveShadow = true;
      flower.add(calyx);
      // the card
      cardTex = new THREE.CanvasTexture(cardCanvas);
      cardTex.colorSpace = THREE.SRGBColorSpace;
      cardTex.anisotropy = 4;
      texs.push(cardTex);
      const cg = new THREE.ExtrudeGeometry(cardShape(String(c.center), rc), { depth: 0.022, bevelEnabled: false, curveSegments: 10 });
      const pos = cg.attributes.position, uv = cg.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * rc) + 0.5, pos.getY(i) / (2 * rc) + 0.5);
      const face = new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.88 });
      const side = new THREE.MeshStandardMaterial({ color: 0xf6f0e6, roughness: 0.95 });
      mats.push(calMat, face, side);
      card = new THREE.Mesh(cg, [face, side]);
      card.castShadow = true;
      card.receiveShadow = true;
      flower.add(card);
      void drawCard();
      for (const p of petals) { p.o = target(p.ring); shape3(p); }
      pose();
      render();
    };

    // ---- motion -----------------------------------------------------------------------
    let goal = 0;           // 0 bud, 1 open
    let P = 0;              // overall progress, moves steadily towards goal
    const target = (ri: number) => smooth(rings[ri].win[0], rings[ri].win[1], P);

    const cl = new Float32Array((SEG_V + 1) * 3);
    /** Bends one petal for its openness. */
    const shape3 = (p: Petal) => {
      const ring = rings[p.ring];
      const n = petals.length / rings.length;
      const o = clamp01(p.o), shut = 1 - o;
      const base = (mix(ring.shut.base, ring.open.base, o) + p.jFold * (0.3 + 0.7 * shut)) * D2R;
      // the inner ring unrolls late, like a real bud
      const curl = (mix(ring.shut.curl, ring.open.curl, p.ring === rings.length - 1 ? Math.sqrt(o) : o) + p.jCurl * shut) * D2R;
      const cup = mix(ring.shut.cup, ring.open.cup, o);
      const lift = mix(ring.shut.lift, ring.open.lift, o);
      const twist = p.jTwist * (0.3 + 0.7 * shut) * D2R;
      const wrap = 1 - smooth(0, 0.75, o);
      // in the bud, petals of one ring overlap: each sits a hair further out than the last
      const r0 = mix(ring.shut.r0, ring.open.r0, o) + (p.k / n) * 0.05 * wrap;
      const width = p.geo.userData.width as number;
      const L = ring.len, ds = L / SEG_V;
      let rho = 0, z = 0;
      for (let k = 0; k <= SEG_V; k++) {
        const v = k / SEG_V;
        cl[k * 3] = rho;
        cl[k * 3 + 1] = z;
        cl[k * 3 + 2] = base + curl * Math.pow(v, 1.3);
        const thm = base + curl * Math.pow(Math.min(1, v + 0.5 / SEG_V), 1.3);
        rho += Math.cos(thm) * ds;
        z += Math.sin(thm) * ds;
      }
      const er = [Math.cos(p.angle), Math.sin(p.angle)], et = [-Math.sin(p.angle), Math.cos(p.angle)];
      const pos = p.geo.attributes.position, uv = p.geo.attributes.uv;
      const mMin = width * 0.45;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        const k = Math.round(v * SEG_V);
        const rh = cl[k * 3], zz = cl[k * 3 + 1], th = cl[k * 3 + 2];
        const x = 1 - u * 2;                                  // across the petal, −1 … 1
        const lat = x * (width / 2) * (1 + 0.08 * v);
        const c = cup * width * x * x * (0.35 + 0.65 * v);   // edges rise: a cupped petal
        const nr = -Math.sin(th), nz = Math.cos(th);
        const R = r0 + rh + nr * c;
        let rad = R, tan = lat;
        if (wrap > 0) {
          // as a bud the petal hugs the round of the flower
          const a = lat / Math.max(Math.abs(R), mMin);
          rad = mix(R, R * Math.cos(a), wrap);
          tan = mix(lat, Math.abs(R) * Math.sin(a), wrap);
        }
        const Z = lift + zz + nz * c + lat * Math.sin(twist) * v + (p.k / n) * 0.01 * wrap;
        pos.setXYZ(i, er[0] * rad + et[0] * tan, er[1] * rad + et[1] * tan, Z);
      }
      pos.needsUpdate = true;
      p.geo.computeVertexNormals();
    };

    /** Card rises as the flower opens; the calyx is only seen in the bud. */
    const pose = () => {
      if (!card) return;
      const k = smooth(0.25, 0.95, P);
      card.position.z = mix(0.045, 0.2, k);
      card.scale.setScalar(mix(0.86, 1, k));
      flower.scale.setScalar(mix(0.92, 1, smooth(0, 1, P)));
    };

    const render = () => {
      if (gl) {
        drawInto(cv, scene, cam);
        return;
      }
      // without WebGL: a flat picture of the flower, open or shut
      const g = cv.getContext('2d')!;
      g.clearRect(0, 0, cv.width, cv.height);
      if (!flat) return;
      const s = (Math.min(cv.width, cv.height) / 2.2) * mix(0.55, 1, P);
      const n = [5, 6, 8].includes(Number(ctx.config.petals)) ? Number(ctx.config.petals) : 6;
      g.save();
      g.translate(cv.width / 2, cv.height / 2);
      for (let i = 0; i < n; i++) {
        g.save();
        g.rotate((i / n) * Math.PI * 2);
        g.drawImage(flat, -s * 0.38, -s * 1.02, s * 0.76, s * 0.84);
        g.restore();
      }
      if (cardCanvas && P > 0.6) g.drawImage(cardCanvas, -s * 0.34, -s * 0.34, s * 0.68, s * 0.68);
      g.restore();
    };

    let raf = 0, last = 0;
    const settled = () => P === goal && petals.every((p) => Math.abs(p.v) < 0.002 && Math.abs(p.o - target(p.ring)) < 5e-4);
    const tick = (now: number) => {
      raf = 0;
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.05) dt = 0.05;
      const d = goal - P;
      P = Math.abs(d) < 4e-4 ? goal : P + Math.sign(d) * Math.min(Math.abs(d), 0.72 * dt);
      for (const p of petals) {
        const t = target(p.ring);
        // a lively spring: each petal overshoots a touch and settles
        const steps = 3, h = dt / steps;
        for (let s = 0; s < steps; s++) {
          p.v += ((t - p.o) * 120 - p.v * 11) * h;
          p.o += p.v * h;
        }
        shape3(p);
      }
      pose();
      render();
      if (!settled()) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };

    const toggle = () => {
      goal = goal > 0.5 ? 0 : 1;
      if (goal) { play('unfold', { volume: 0.5, pitch: 1.15 }); haptic('light'); }
      else { play('whoosh', { volume: 0.3, pitch: 0.8 }); haptic('tick'); }
      wake();
    };
    hit.addEventListener('pointerdown', (e) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      toggle();
    });

    build();
    // opens by itself a moment after the page is shown
    let autoT = 0;
    if (ctx.playing && ctx.config.auto) autoT = window.setTimeout(() => { if (goal === 0) toggle(); }, 700);

    let lastCfg = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        hit.style.pointerEvents = c.playing ? 'auto' : 'none';
        const now = JSON.stringify(c.config);
        if (now !== lastCfg) { lastCfg = now; build(); }
        if (!c.playing && (goal || P)) {
          goal = 0;
          P = 0;
          for (const p of petals) { p.o = 0; p.v = 0; shape3(p); }
          pose();
          render();
        }
      },
      destroy() {
        cancelAnimationFrame(raf);
        clearTimeout(autoT);
        clear();
        lights?.key.shadow.map?.dispose();
        lights?.floor.geometry.dispose();
        cv.remove();
        hit.remove();
      },
    };
  },
});
