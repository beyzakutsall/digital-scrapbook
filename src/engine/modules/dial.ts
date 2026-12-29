// A rotary telephone dial as a contents page. Put a finger in a hole and turn it round
// to the finger stop; let go and it whirs back, clicking once per number, and then the
// book turns to the page that number stands for.

import { registerModule, type ModuleContext } from '../modules';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';

const STOP = 128;               // the finger stop, degrees clockwise from the top
const STEP = 30;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
/** Where a hole sits at rest (degrees clockwise from the top). */
const holeAt = (i: number) => STOP - 36 - i * STEP;
const rad = (d: number) => ((d - 90) * Math.PI) / 180;

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag: string, attrs: Record<string, string | number>, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
};

registerModule({
  id: 'dial',
  name: 'Döner telefon içindekiler',
  description: 'Bir deliğe parmağını koy, durdurucuya kadar çevir ve bırak: kadran tıkırdayarak geri döner, kitap o numaranın sayfasına açılır.',
  icon: '☎️',
  defaultSize: [560, 560],
  defaultConfig: { targets: [], title: 'içindekiler', color: '#c9cdd2', plate: '#f4efe6', ink: '#5a1f22' },
  mount(root, ctx0) {
    let ctx: ModuleContext = ctx0;
    const W = ctx.width, H = ctx.height;
    const S = Math.min(W, H);
    const R = 100;                 // drawing units: the dial is 200 across
    const holeR = 13.5, ringR = 74;
    const svg = svgEl('svg', { viewBox: '-104 -104 208 208', width: S, height: S }) as SVGSVGElement;
    Object.assign(svg.style, { position: 'absolute', left: `${(W - S) / 2}px`, top: `${(H - S) / 2}px`, overflow: 'visible', touchAction: 'none' });
    root.appendChild(svg);
    const defs = svgEl('defs', {}, svg);
    const id = `dl${Math.random().toString(36).slice(2, 7)}`;

    let wheel: SVGGElement, mask: SVGMaskElement, stopHook: SVGGElement;
    const build = () => {
      defs.innerHTML = '';
      for (const c of Array.from(svg.children)) if (c !== defs) c.remove();
      const c = ctx.config;
      const metal = String(c.color ?? '#c9cdd2'), plate = String(c.plate ?? '#f4efe6'), ink = String(c.ink ?? '#5a1f22');
      // brushed metal: a fan of light and dark wedges round the centre
      const lg = svgEl('radialGradient', { id: `${id}-m`, cx: '50%', cy: '42%', r: '65%' }, defs);
      svgEl('stop', { offset: '0', 'stop-color': '#ffffff' }, lg);
      svgEl('stop', { offset: '0.55', 'stop-color': metal }, lg);
      svgEl('stop', { offset: '1', 'stop-color': '#7d838a' }, lg);
      const sh = svgEl('filter', { id: `${id}-s`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
      svgEl('feDropShadow', { dx: 1.5, dy: 3, stdDeviation: 2.4, 'flood-color': '#2a1a10', 'flood-opacity': 0.35 }, sh);
      // base plate with the numbers that show through the holes
      const base = svgEl('g', { filter: `url(#${id}-s)` }, svg);
      svgEl('circle', { r: R, fill: `url(#${id}-m)`, stroke: '#7d838a', 'stroke-width': 0.6 }, base);
      svgEl('circle', { r: ringR + holeR + 3, fill: plate, stroke: 'rgba(0,0,0,.18)', 'stroke-width': 0.5 }, base);
      DIGITS.forEach((d, i) => {
        const a = rad(holeAt(i));
        const x = Math.cos(a) * ringR, y = Math.sin(a) * ringR;
        svgEl('circle', { cx: x, cy: y, r: holeR - 1.5, fill: '#fffdf8', stroke: 'rgba(0,0,0,.12)', 'stroke-width': 0.5 }, base);
        const t = svgEl('text', { x, y: y + 4.6, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, 'font-family': 'Nunito, sans-serif', fill: ink }, base);
        t.textContent = String(d);
      });
      // the wheel: metal with ten finger holes
      mask = svgEl('mask', { id: `${id}-h` }, defs) as SVGMaskElement;
      svgEl('circle', { r: R - 4, fill: '#fff' }, mask);
      DIGITS.forEach((_, i) => {
        const a = rad(holeAt(i));
        svgEl('circle', { cx: Math.cos(a) * ringR, cy: Math.sin(a) * ringR, r: holeR, fill: '#000' }, mask);
      });
      wheel = svgEl('g', { style: 'transform-origin: 0 0' }, svg) as SVGGElement;
      const wl = svgEl('g', { mask: `url(#${id}-h)` }, wheel);
      svgEl('circle', { r: R - 4, fill: `url(#${id}-m)` }, wl);
      // fine brushed rings
      for (let k = 0; k < 26; k++) svgEl('circle', { r: 30 + k * 2.5, fill: 'none', stroke: k % 2 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.05)', 'stroke-width': 0.8 }, wl);
      DIGITS.forEach((_, i) => {
        const a = rad(holeAt(i));
        svgEl('circle', { cx: Math.cos(a) * ringR, cy: Math.sin(a) * ringR, r: holeR + 0.3, fill: 'none', stroke: 'rgba(60,60,60,.45)', 'stroke-width': 0.9 }, wheel);
        svgEl('circle', { cx: Math.cos(a) * ringR + 0.6, cy: Math.sin(a) * ringR + 0.9, r: holeR - 0.4, fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 0.7 }, wheel);
      });
      // centre cap
      svgEl('circle', { r: 38, fill: plate, stroke: 'rgba(0,0,0,.2)', 'stroke-width': 0.8 }, wheel);
      svgEl('circle', { r: 34, fill: 'none', stroke: 'rgba(0,0,0,.08)', 'stroke-width': 0.6 }, wheel);
      const title = String(c.title ?? '');
      if (title) {
        const t = svgEl('text', { y: 4, 'text-anchor': 'middle', 'font-size': Math.min(13, 120 / Math.max(6, title.length)), 'font-family': 'Caveat, cursive', 'font-weight': 600, fill: ink }, wheel);
        t.textContent = title;
      }
      // the finger stop
      stopHook = svgEl('g', { transform: `rotate(${STOP})` }, svg) as SVGGElement;
      svgEl('path', { d: `M -4 ${-R + 2} Q 0 ${-R - 6} 6 ${-R + 1} L 3 ${-ringR + 4} Q 0 ${-ringR + 8} -3 ${-ringR + 4} Z`, fill: '#e9ecef', stroke: '#6d737a', 'stroke-width': 0.8, filter: `url(#${id}-s)` }, stopHook);
      place();
    };

    let angle = 0;              // how far the wheel is turned clockwise
    let wind: { hole: number; a0: number; max: number } | null = null;
    let raf = 0, last = 0, dialed = -1, lastStep = 0;
    const place = () => { wheel.style.transform = `rotate(${angle}deg)`; };
    const local = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * 208 - 104, y: ((e.clientY - r.top) / r.height) * 208 - 104 };
    };
    const deg = (p: { x: number; y: number }) => (Math.atan2(p.y, p.x) * 180) / Math.PI + 90;

    const back = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      angle = Math.max(0, angle - 330 * dt);
      const step = Math.floor(angle / STEP);
      if (step !== lastStep) { lastStep = step; play('click', { volume: 0.35, pitch: 1.6 }); haptic('tick'); }
      place();
      if (angle > 0) raf = requestAnimationFrame(back);
      else if (dialed >= 0) {
        const d = DIGITS[dialed];
        const targets = Array.isArray(ctx.config.targets) ? (ctx.config.targets as unknown[]) : [];
        const t = Number(targets[dialed]);
        dialed = -1;
        ctx.navigate?.(Number.isFinite(t) && t > 0 ? t - 1 : d === 0 ? 10 : d);
      }
    };

    svg.addEventListener('pointerdown', (e) => {
      if (!ctx.playing || raf) return;
      const p = local(e);
      const i = DIGITS.findIndex((_, k) => {
        const a = rad(holeAt(k));
        return Math.hypot(p.x - Math.cos(a) * ringR, p.y - Math.sin(a) * ringR) < holeR + 4;
      });
      if (i < 0) return;
      e.stopPropagation();
      svg.setPointerCapture(e.pointerId);
      let max = STOP - holeAt(i);
      while (max <= 0) max += 360;
      wind = { hole: i, a0: deg(p), max };
      haptic('tick');
    });
    svg.addEventListener('pointermove', (e) => {
      if (!wind) return;
      let d = deg(local(e)) - wind.a0;
      // unwrap so turning past the bottom keeps counting
      while (d - angle > 180) d -= 360;
      while (d - angle < -180) d += 360;
      angle = Math.max(0, Math.min(wind.max, d));
      const step = Math.floor(angle / STEP);
      if (step !== lastStep) { lastStep = step; play('click', { volume: 0.2, pitch: 1.3 }); }
      if (angle >= wind.max - 0.5) haptic('light');
      place();
    });
    const up = () => {
      if (!wind) return;
      dialed = angle >= wind.max - 8 ? wind.hole : -1;
      if (dialed >= 0) play('ring', { volume: 0.25, pitch: 1.9 });
      wind = null;
      last = performance.now();
      if (angle > 0) raf = requestAnimationFrame(back);
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);

    build();
    svg.style.pointerEvents = ctx.playing ? 'auto' : 'none';
    let lastCfg = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        svg.style.pointerEvents = c.playing ? 'auto' : 'none';
        const now = JSON.stringify(c.config);
        if (now !== lastCfg) { lastCfg = now; build(); }
      },
      destroy() { cancelAnimationFrame(raf); svg.remove(); },
    };
  },
});
