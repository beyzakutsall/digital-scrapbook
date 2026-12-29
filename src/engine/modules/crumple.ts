// The crumpled note: a ball of scrunched-up paper lying on the page. Tap it and it opens
// out, the middle first and the corners last, creases fading as it flattens, until the
// photo printed on it lies smooth on the page. Tap again and it scrunches back up.

import * as THREE from 'three';
import { registerModule, type ModuleContext } from '../modules';
import { assetUrl } from '../../lib/assets';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';
import { coverDraw, daylight, drawInto, loadImage, mix, paperRenderer, resFor, rng, smooth } from './paper3d';

const NX = 30, NY = 22;

registerModule({
  id: 'crumple',
  name: 'Buruşuk kağıt',
  description: 'Sayfada buruşturulmuş bir kağıt topu: dokun, açılıp düzleşir ve üstündeki fotoğraf görünür; yine dokun, buruşur.',
  icon: '🗞️',
  defaultSize: [600, 450],
  defaultConfig: { photo: '', text: 'bir anı', paper: '#f6f2e9', seed: 5, auto: false },
  mount(root, ctx0) {
    let ctx: ModuleContext = ctx0;
    const W = ctx.width, H = ctx.height;
    const res = resFor(W, H);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * res);
    cv.height = Math.round(H * res);
    Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    root.appendChild(cv);
    const hit = document.createElement('div');
    root.appendChild(hit);
    let gl = true;
    try { paperRenderer(); } catch { gl = false; }

    // sheet in scene units: the longer side is 2 (−1 … 1)
    const a = W >= H ? 1 : W / H, b = W >= H ? H / W : 1;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(16, W / H, 0.1, 60);
    const halfH = b * 1.04;
    cam.position.set(0, 0, halfH / Math.tan(8 * (Math.PI / 180)));
    cam.lookAt(0, 0, 0);
    const lights = gl ? daylight(scene, 1) : null;

    const geo = new THREE.PlaneGeometry(2 * a, 2 * b, NX, NY);
    const flat = Float32Array.from(geo.attributes.position.array as Float32Array);
    let ball = new Float32Array(flat.length);
    let creaseZ = new Float32Array(flat.length / 3);
    const rFrom = new Float32Array(flat.length / 3);   // how far from the middle (unfolds last)

    const face = document.createElement('canvas');
    face.width = Math.round(1024 * a);
    face.height = Math.round(1024 * b);
    const tex = new THREE.CanvasTexture(face);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const uReveal = { value: 0 };
    const uPaper = { value: new THREE.Color('#f6f2e9') };
    const uSettle = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9, flatShading: true });
    mat.shadowSide = THREE.DoubleSide;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uReveal = uReveal;
      sh.uniforms.uPaper = uPaper;
      sh.uniforms.uSettle = uSettle;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uReveal;\nuniform float uSettle;\nuniform vec3 uPaper;')
        // lying flat it is just the print on the page, in its own colours
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, uSettle);\n#include <opaque_fragment>')
        .replace('#include <map_fragment>', `#include <map_fragment>
          // the print shows once the sheet is open; the back is always plain paper
          diffuseColor.rgb = gl_FrontFacing ? mix(uPaper, diffuseColor.rgb, uReveal) : uPaper * 0.97;`);
    };
    const sheet = new THREE.Mesh(geo, mat);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    sheet.frustumCulled = false;
    scene.add(sheet);

    /** Where every point of the sheet sits in the ball, and the folds left in it. */
    const shape = () => {
      const r = rng(Number(ctx.config.seed) || 5);
      const K = 12;
      const ns = Array.from({ length: K }, () => {
        const th = r() * Math.PI * 2, ph = Math.acos(r() * 2 - 1);
        return { x: Math.sin(ph) * Math.cos(th), y: Math.sin(ph) * Math.sin(th), z: Math.cos(ph), f: 2 + r() * 5, p: r() * 6, k: 0.04 + r() * 0.06 };
      });
      const folds = Array.from({ length: 9 }, () => {
        const t = r() * Math.PI;
        return { x: Math.cos(t), y: Math.sin(t), g: 1.2 + r() * 3, p: r() * 4, k: 0.03 + r() * 0.05 };
      });
      const Rb = 0.3 * Math.max(a, b) * (0.85 + 0.3 * Math.sqrt(a * b));
      ball = new Float32Array(flat.length);
      creaseZ = new Float32Array(flat.length / 3);
      for (let i = 0; i < flat.length / 3; i++) {
        const x = flat[i * 3], y = flat[i * 3 + 1];
        const qx = x / a, qy = y / b;
        // square → disc → sphere: the middle of the sheet on top, its corners tucked below
        const rr = Math.max(Math.abs(qx), Math.abs(qy));
        const th = Math.atan2(qy, qx);
        const phi = rr * Math.PI * 0.9;
        const dx = Math.sin(phi) * Math.cos(th), dy = Math.sin(phi) * Math.sin(th), dz = Math.cos(phi);
        let bump = 0;
        for (const n of ns) bump += n.k * Math.abs(Math.sin((dx * n.x + dy * n.y + dz * n.z) * n.f + n.p));
        const R = Rb * (0.82 + bump);
        ball[i * 3] = dx * R;
        ball[i * 3 + 1] = dy * R;
        ball[i * 3 + 2] = dz * R + Rb * 0.95;
        // sharp folds: triangle waves across the sheet
        let z = 0;
        for (const f of folds) {
          const s = (x * f.x + y * f.y) * f.g + f.p;
          z += f.k * (Math.abs((s % 2 + 2) % 2 - 1) - 0.5);
        }
        creaseZ[i] = z;
        rFrom[i] = Math.hypot(qx, qy) / Math.SQRT2;
      }
    };

    let t = 0;          // 0 a ball … 1 lying flat
    let goal = 0;
    const place = () => {
      const pos = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < flat.length / 3; i++) {
        // the middle opens first; the corners follow
        const e = smooth(0, 1, t * 1.35 - rFrom[i] * 0.35);
        const left = Math.pow(1 - e, 1.4);
        // the folds show most while it is being opened out
        const fx = flat[i * 3], fy = flat[i * 3 + 1], fz = 0.004 + creaseZ[i] * left * (2.2 + 5 * e);
        pos[i * 3] = mix(ball[i * 3], fx, e);
        pos[i * 3 + 1] = mix(ball[i * 3 + 1], fy, e);
        pos[i * 3 + 2] = Math.max(0.003, mix(ball[i * 3 + 2], fz, e));
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      sheet.rotation.z = (1 - t) * 0.5;
      uReveal.value = smooth(0.55, 0.97, t);
      uSettle.value = smooth(0.9, 1, t);
    };

    const paintFace = (img: HTMLImageElement | null) => {
      const g = face.getContext('2d')!;
      const c = ctx.config;
      const paper = String(c.paper ?? '#f6f2e9');
      g.fillStyle = paper;
      g.fillRect(0, 0, face.width, face.height);
      const m = Math.min(face.width, face.height) * 0.05;
      if (img) {
        g.save();
        g.beginPath();
        g.rect(m, m, face.width - 2 * m, face.height - 2 * m);
        g.clip();
        coverDraw(g, img, m, m, face.width - 2 * m, face.height - 2 * m);
        g.restore();
      } else {
        g.fillStyle = '#4a3a30';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const fs = Math.min(face.height * 0.22, (face.width * 1.4) / Math.max(5, String(c.text ?? '').length));
        g.font = `600 ${fs}px Caveat, cursive`;
        g.fillText(String(c.text ?? ''), face.width / 2, face.height / 2);
      }
      tex.needsUpdate = true;
      uPaper.value.set(paper);
      render();
    };
    let photo: HTMLImageElement | null = null;
    const loadFace = async () => {
      paintFace(photo);
      if (document.fonts?.load) void document.fonts.load('600 40px Caveat').then(() => paintFace(photo));
      const id = String(ctx.config.photo ?? '');
      if (!id) { photo = null; return; }
      const url = await assetUrl(id);
      if (!url) return;
      photo = await loadImage(url);
      paintFace(photo);
    };

    const render = () => {
      if (gl) { drawInto(cv, scene, cam); return; }
      const g = cv.getContext('2d')!;
      g.clearRect(0, 0, cv.width, cv.height);
      if (t > 0.5) g.drawImage(face, 0, 0, cv.width, cv.height);
      else {
        g.fillStyle = String(ctx.config.paper ?? '#f6f2e9');
        g.beginPath();
        g.arc(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.3, 0, Math.PI * 2);
        g.fill();
      }
    };

    /** Only the ball (or the open sheet) takes taps. */
    const sizeHit = () => {
      const open = t > 0.5;
      const s = Math.min(W, H) * 0.42;
      Object.assign(hit.style, {
        position: 'absolute', cursor: 'pointer', touchAction: 'manipulation', pointerEvents: ctx.playing ? 'auto' : 'none',
        left: open ? '4%' : `${W / 2 - s / 2}px`, top: open ? '4%' : `${H / 2 - s / 2}px`,
        width: open ? '92%' : `${s}px`, height: open ? '92%' : `${s}px`, borderRadius: open ? '4px' : '50%',
      });
    };

    let raf = 0, last = 0;
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const speed = goal > t ? 0.75 : 1.2;
      t = goal > t ? Math.min(goal, t + dt * speed) : Math.max(goal, t - dt * speed);
      place();
      render();
      if (t !== goal) raf = requestAnimationFrame(tick);
      else sizeHit();
    };
    const toggle = () => {
      goal = goal ? 0 : 1;
      if (goal) { play('unfold', { volume: 0.55, pitch: 0.85 }); haptic('light'); }
      else { play('whoosh', { volume: 0.35, pitch: 0.7 }); haptic('medium'); }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };
    hit.addEventListener('pointerdown', (e) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      toggle();
    });

    shape();
    place();
    sizeHit();
    void loadFace();
    let autoT = 0;
    if (ctx.playing && ctx.config.auto) autoT = window.setTimeout(() => { if (!goal) toggle(); }, 650);

    let lastCfg = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        const now = JSON.stringify(c.config);
        if (now !== lastCfg) {
          lastCfg = now;
          shape();
          place();
          void loadFace();
        }
        if (!c.playing && (goal || t)) { goal = 0; t = 0; place(); render(); }
        sizeHit();
      },
      destroy() {
        cancelAnimationFrame(raf);
        clearTimeout(autoT);
        geo.dispose();
        mat.dispose();
        tex.dispose();
        lights?.key.shadow.map?.dispose();
        lights?.floor.geometry.dispose();
        cv.remove();
        hit.remove();
      },
    };
  },
});

