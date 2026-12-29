// Two little reveals: a photo with a perforated strip down the middle that you tear off
// to get at the picture underneath, and an aeroplane window whose blind you push up to
// see the view.

import { registerModule, type ModuleContext } from '../modules';
import { assetUrl } from '../../lib/assets';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';
import { coverDraw, loadImage, rng } from './paper3d';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css: Partial<CSSStyleDeclaration> = {}, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  Object.assign(e.style, css);
  parent?.appendChild(e);
  return e;
};

async function picture(id: unknown) {
  const s = String(id ?? '');
  if (!s) return null;
  const url = await assetUrl(s);
  return url ? loadImage(url) : null;
}

// ---- tear strip ----------------------------------------------------------------------------

registerModule({
  id: 'tearstrip',
  name: 'Yırtma şeridi',
  description: 'Ortasından delikli bir şerit geçen fotoğraf: şeridi aşağı çekip yırt, iki yarı açılır ve alttaki fotoğraf görünür.',
  icon: '🎟️',
  defaultSize: [520, 700],
  defaultConfig: { front: '', inside: '', frontColor: '#9fb7c9', insideColor: '#f3e3c8', frontText: 'sürpriz', insideText: 'seni seviyorum', label: 'ÇEK' },
  mount(root, ctx0) {
    let ctx: ModuleContext = ctx0;
    const W = ctx.width, H = ctx.height;
    const res = Math.max(1, Math.min(2, 1400 / Math.max(W, H)));
    const cv = el('canvas', { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' }, root);
    cv.width = Math.round(W * res);
    cv.height = Math.round(H * res);
    const g = cv.getContext('2d')!;
    const cx = W / 2;
    const half = Math.max(16, Math.min(40, W * 0.045));
    const hit = el('div', { position: 'absolute', top: '0', bottom: '0', left: `${cx - half - 22}px`, width: `${2 * half + 44}px`, cursor: 'grab', touchAction: 'none' }, root);
    let front: HTMLImageElement | null = null, inside: HTMLImageElement | null = null;
    let torn = 0;          // how far down the strip is torn (page units)
    let finishing = false;
    let open = 0;          // 0 … 1 the halves part once the strip is off
    let tearing = false, pull = 0, seed = 9;
    let grab = { y: 0, torn: 0 };
    const PERF = 13;       // perforation spacing

    const edge = (y: number, side: -1 | 1) => {
      // a torn perforation: little bites between the holes, a touch of randomness
      const k = Math.floor(y / PERF), f = (y % PERF) / PERF;
      const r = rng(seed + k * 31 + (side > 0 ? 7 : 0));
      return cx + side * half - side * (Math.pow(Math.sin(f * Math.PI), 0.7) * 3 + (r() - 0.5) * 1.2);
    };
    const stripPath = (y0: number, y1: number) => {
      const p = new Path2D();
      p.moveTo(edge(y0, -1), y0);
      for (let y = y0; y <= y1; y += 2) p.lineTo(edge(y, -1), y);
      for (let y = y1; y >= y0; y -= 2) p.lineTo(edge(y, 1), y);
      p.closePath();
      return p;
    };
    const face = (img: HTMLImageElement | null, color: string, text: string, x = 0, w = W) => {
      if (img) { coverDraw(g, img, 0, 0, W, H); return; }
      g.fillStyle = color;
      g.fillRect(x, 0, w, H);
      g.fillStyle = 'rgba(60,40,30,.75)';
      g.font = `600 ${Math.min(W * 0.11, H * 0.08)}px Caveat, cursive`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, W / 2, H / 2);
    };
    const draw = () => {
      const c = ctx.config;
      g.setTransform(res, 0, 0, res, 0, 0);
      g.clearRect(0, 0, W, H);
      // underneath
      face(inside, String(c.insideColor ?? '#f3e3c8'), String(c.insideText ?? ''));
      if (open >= 1) return;
      const halves: [-1 | 1, number][] = [[-1, 0], [1, 0]];
      for (const [side] of halves) {
        g.save();
        const dx = side * open * W * 0.55, rot = side * open * 0.12;
        g.globalAlpha = 1 - open * open;
        g.translate(cx + dx, H);
        g.rotate(rot);
        g.translate(-cx, -H);
        const clip = new Path2D();
        if (side < 0) clip.rect(0, 0, cx, H); else clip.rect(cx, 0, W - cx, H);
        g.clip(clip);
        if (torn > 2) {
          // the strip is gone down to `torn`
          const keep = new Path2D();
          keep.rect(0, 0, W, H);
          keep.addPath(stripPath(-2, torn));
          g.clip(keep, 'evenodd');
        }
        face(front, String(c.frontColor ?? '#9fb7c9'), String(c.frontText ?? ''));
        g.restore();
      }
      if (open > 0) return;
      if (torn > 2) {
        // white paper core along the torn edges
        g.save();
        g.strokeStyle = 'rgba(255,251,244,.95)';
        g.lineWidth = 3;
        g.stroke(stripPath(0, torn));
        g.strokeStyle = 'rgba(70,55,40,.2)';
        g.lineWidth = 1;
        g.stroke(stripPath(0, torn));
        g.restore();
        // the loose end of the strip, curling where the finger holds it
        const len = Math.min(70, H * 0.12), drop = pull;
        g.save();
        g.translate(0, drop + 6);
        g.fillStyle = 'rgba(25,15,8,.22)';
        g.fill(stripPath(Math.max(0, torn - 8), Math.min(H + 20, torn + len)));
        g.restore();
        g.save();
        g.translate(0, drop);
        const sp = stripPath(Math.max(0, torn - 8), Math.min(H + 20, torn + len));
        g.fillStyle = '#f7f2e8';
        g.fill(sp);
        const shade = g.createLinearGradient(0, torn - 8, 0, torn + len);
        shade.addColorStop(0, 'rgba(40,30,20,.22)');
        shade.addColorStop(1, 'rgba(40,30,20,0)');
        g.fillStyle = shade;
        g.fill(sp);
        g.restore();
      }
      // perforation still to tear
      g.save();
      g.lineCap = 'round';
      for (const side of [-1, 1]) {
        for (let y = Math.max(0, torn + 4); y < H; y += PERF) {
          g.strokeStyle = 'rgba(255,255,255,.45)';
          g.lineWidth = 3;
          g.beginPath(); g.moveTo(cx + side * half, y); g.lineTo(cx + side * half, Math.min(H, y + PERF * 0.45)); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.95)';
          g.lineWidth = 1.3;
          g.stroke();
        }
      }
      if (torn < 3) {
        g.translate(cx, Math.max(26, H * 0.03));
        g.rotate(-Math.PI / 2);
        g.fillStyle = 'rgba(255,255,255,.95)';
        g.font = `800 ${Math.max(13, Math.min(18, W * 0.03))}px Nunito, sans-serif`;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(`${String(ctx.config.label ?? 'ÇEK')} ↓`.split('').join(' '), 0, 0);
      }
      g.restore();
    };

    let raf = 0, last = 0;
    const loop = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pull += ((tearing ? 10 : finishing ? 26 : 0) - pull) * Math.min(1, dt * 12);
      let busy = tearing || Math.abs(pull) > 0.3;
      if (finishing) {
        torn = Math.min(H + 30, torn + Math.max(400, H * 1.6) * dt);
        if (torn >= H + 30) { finishing = false; play('tear', { volume: 0.4, pitch: 1.2 }); }
        busy = true;
      } else if (torn >= H + 30 && open < 1) {
        open = Math.min(1, open + dt * 1.8);
        busy = open < 1;
      }
      draw();
      if (busy) raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    const local = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    let lastTick = 0;
    hit.addEventListener('pointerdown', (e) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      if (open >= 1) {
        // put it back together for another go
        torn = 0; open = 0; seed += 17; draw();
        play('place', { volume: 0.4 });
        return;
      }
      hit.setPointerCapture(e.pointerId);
      tearing = true;
      // wherever it is held, pulling down tears on from where the tear has got to
      grab = { y: local(e).y, torn: Math.max(torn, 6) };
      torn = grab.torn;
      wake();
    });
    hit.addEventListener('pointermove', (e) => {
      if (!tearing) return;
      const y = grab.torn + (local(e).y - grab.y);
      if (y > torn) {
        torn = Math.min(H, y);
        if (torn - lastTick > PERF * 3) { lastTick = torn; play('tear', { volume: 0.25, pitch: 1.4 + Math.random() * 0.3 }); haptic('tick'); }
      }
      wake();
    });
    const up = () => {
      if (!tearing) return;
      tearing = false;
      lastTick = 0;
      if (torn > H * 0.66) finishing = true;
      wake();
    };
    hit.addEventListener('pointerup', up);
    hit.addEventListener('pointercancel', up);

    const load = async () => {
      draw();
      if (document.fonts?.load) void document.fonts.load('600 40px Caveat').then(draw);
      [front, inside] = await Promise.all([picture(ctx.config.front), picture(ctx.config.inside)]);
      draw();
    };
    void load();
    let lastCfg = JSON.stringify(ctx.config);
    hit.style.pointerEvents = ctx.playing ? 'auto' : 'none';
    return {
      update(c) {
        ctx = c;
        hit.style.pointerEvents = c.playing ? 'auto' : 'none';
        const now = JSON.stringify(c.config);
        if (now !== lastCfg) { lastCfg = now; void load(); }
        if (!c.playing && (torn || open)) { torn = 0; open = 0; finishing = false; draw(); }
      },
      destroy() { cancelAnimationFrame(raf); cv.remove(); hit.remove(); },
    };
  },
});

// ---- aeroplane window ------------------------------------------------------------------------

registerModule({
  id: 'planewindow',
  name: 'Uçak penceresi',
  description: 'Perdesi inik bir uçak penceresi: dokun ya da perdeyi yukarı it, manzara (fotoğrafın) görünsün.',
  icon: '✈️',
  defaultSize: [420, 580],
  defaultConfig: { photo: '', frame: '#efe9df', shade: '#f6f3ec' },
  mount(root, ctx0) {
    let ctx: ModuleContext = ctx0;
    const W = ctx.width, H = ctx.height;
    const S = Math.min(W, H / 1.38);
    const bez = el('div', {
      position: 'absolute', left: `${(W - S) / 2}px`, top: `${(H - S * 1.38) / 2}px`, width: `${S}px`, height: `${S * 1.38}px`,
      borderRadius: '46% / 34%', boxShadow: '0 10px 22px rgba(40,30,20,.25), inset 0 2px 2px rgba(255,255,255,.8), inset 0 -6px 14px rgba(80,60,40,.18)',
    }, root);
    const view = el('div', {
      position: 'absolute', left: '13%', right: '13%', top: '10%', bottom: '10%', borderRadius: '44% / 32%', overflow: 'hidden',
      background: 'linear-gradient(180deg, #8fc3ea 0%, #cfe6f6 55%, #f7efe3 100%)',
      boxShadow: 'inset 0 0 0 3px rgba(0,0,0,.08), inset 0 6px 14px rgba(0,0,0,.28)', cursor: 'pointer', touchAction: 'none',
    }, bez);
    const pic = el('div', { position: 'absolute', inset: '0', backgroundSize: 'cover', backgroundPosition: 'center' }, view);
    // without a photo: a few clouds drifting under the wing
    const clouds = el('div', { position: 'absolute', inset: '0' }, view);
    clouds.innerHTML = `<svg viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><g fill="#fff" opacity=".9">
      <ellipse cx="30" cy="92" rx="26" ry="8"/><ellipse cx="44" cy="86" rx="16" ry="9"/><ellipse cx="78" cy="104" rx="22" ry="7"/><ellipse cx="66" cy="99" rx="12" ry="7"/>
      <ellipse cx="18" cy="118" rx="20" ry="6"/></g><path d="M100 70 L58 84 L100 80 Z" fill="#c9ced6" opacity=".95"/></svg>`;
    const glass = el('div', { position: 'absolute', inset: '0', pointerEvents: 'none', background: 'radial-gradient(circle at 30% 22%, rgba(255,255,255,.45), rgba(255,255,255,.06) 34%, rgba(255,255,255,0) 60%)' }, view);
    const shade = el('div', {
      position: 'absolute', left: '-2%', right: '-2%', top: '-4%', height: '104%', willChange: 'transform',
      boxShadow: '0 4px 8px rgba(0,0,0,.25)', borderRadius: '0 0 6px 6px',
    }, view);
    const lip = el('div', { position: 'absolute', left: '0', right: '0', bottom: '0', height: '9%', borderRadius: '0 0 6px 6px' }, shade);
    el('div', { position: 'absolute', left: '40%', right: '40%', bottom: '22%', height: '34%', borderRadius: '6px', background: 'rgba(0,0,0,.18)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,.35)' }, lip);
    view.appendChild(glass);
    let pos = 0;           // 0 shade down … 1 up
    let goal = 0;
    let drag: { y: number; p: number; moved: boolean } | null = null;
    const paint = () => {
      const c = ctx.config;
      const fr = String(c.frame ?? '#efe9df'), sh = String(c.shade ?? '#f6f3ec');
      bez.style.background = `radial-gradient(ellipse at 50% 30%, ${fr}, color-mix(in srgb, ${fr} 85%, #6b5a48))`;
      shade.style.background = `repeating-linear-gradient(180deg, ${sh} 0 10px, color-mix(in srgb, ${sh} 88%, #5a4a3a) 10px 11px), ${sh}`;
      lip.style.background = `linear-gradient(180deg, color-mix(in srgb, ${sh} 80%, #4a3a2a), color-mix(in srgb, ${sh} 70%, #3a2a1a))`;
    };
    const place = () => {
      shade.style.transform = `translateY(${-pos * 88}%)`;
      glass.style.opacity = String(0.6 + pos * 0.4);
    };
    let raf = 0, last = 0, hintT = 0;
    const loop = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!drag) pos += (goal - pos) * Math.min(1, dt * 4.5);
      place();
      if (drag || Math.abs(goal - pos) > 0.002) raf = requestAnimationFrame(loop);
      else { pos = goal; place(); }
    };
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    // a little nudge now and then while it is shut, to say "push me"
    const hint = () => {
      hintT = window.setTimeout(() => {
        if (ctx.playing && goal === 0 && !drag) {
          goal = 0.06; wake();
          window.setTimeout(() => { if (goal === 0.06) { goal = 0; wake(); } }, 420);
        }
        hint();
      }, 4800);
    };
    hint();
    view.addEventListener('pointerdown', (e) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      view.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, p: pos, moved: false };
      wake();
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const h = view.getBoundingClientRect().height || 1;
      const d = (drag.y - e.clientY) / (h * 0.88);
      if (Math.abs(d) > 0.03) drag.moved = true;
      pos = Math.max(0, Math.min(1, drag.p + d));
    });
    const up = () => {
      if (!drag) return;
      const was = goal;
      goal = drag.moved ? (pos > 0.4 ? 1 : 0) : (goal > 0.5 ? 0 : 1);
      drag = null;
      if (goal !== was) { play('whoosh', { volume: 0.3, pitch: goal ? 1.5 : 1.1 }); haptic('light'); }
      wake();
    };
    view.addEventListener('pointerup', up);
    view.addEventListener('pointercancel', up);
    const load = async () => {
      paint();
      const id = String(ctx.config.photo ?? '');
      const url = id ? await assetUrl(id) : null;
      pic.style.backgroundImage = url ? `url("${url}")` : '';
      clouds.style.display = url ? 'none' : 'block';
    };
    void load();
    place();
    view.style.pointerEvents = ctx.playing ? 'auto' : 'none';
    let lastCfg = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        view.style.pointerEvents = c.playing ? 'auto' : 'none';
        const now = JSON.stringify(c.config);
        if (now !== lastCfg) { lastCfg = now; void load(); }
        if (!c.playing && (goal || pos)) { goal = 0; pos = 0; place(); }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(hintT); bez.remove(); },
    };
  },
});
