// Lights: fairy-light strings, a marquee bulb frame, a candle and twinkling sparkles.
// They glow through the dark when the book is read with the lights off (🌙).
import { registerModule, type ModuleContext } from '../modules';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';

const PALETTES: Record<string, string[]> = {
  warm: ['#ffd27a', '#ffc35c', '#ffe1a3'],
  rainbow: ['#ff5a5a', '#ffb347', '#ffe45c', '#6fdc6f', '#5ab4ff', '#b07cff'],
  pastel: ['#ffc4d6', '#c9f0ff', '#fff1b8', '#d6c9ff', '#c8f7d4'],
  pink: ['#ff8fc0', '#ffb3d4', '#ff6fa8'],
  blue: ['#9fd3ff', '#cfe9ff', '#7ab8ff'],
};
const PATTERNS = ['twinkle', 'chase', 'breathe', 'party', 'steady'] as const;
type Pattern = (typeof PATTERNS)[number];

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Brightness 0..1 of bulb i at time t for a pattern. */
function level(p: Pattern, i: number, _n: number, t: number, seed: number) {
  switch (p) {
    case 'steady': return 1;
    case 'breathe': return 0.55 + 0.45 * Math.sin(t * 1.6);
    case 'chase': return ((Math.floor(t * 6) - i) % 3 + 3) % 3 === 0 ? 1 : 0.18;
    case 'party': return Math.sin(t * 9 + i * 2.1 + seed) > 0.2 ? 1 : 0.12;
    default: {
      const s = Math.sin(t * (1.3 + ((i * 7919) % 13) / 9) + i * 1.7 + seed);
      return 0.35 + 0.65 * Math.max(0, s) ** 2;
    }
  }
}

interface Ctx2 { g: CanvasRenderingContext2D; W: number; H: number }

function setup(el: HTMLElement, ctx: ModuleContext, onTap: () => void) {
  // the canvas reaches beyond the layer's box so glows fade out softly instead of
  // stopping at its edges; drawing still uses the box's own coordinates
  const W = Math.max(8, Math.round(ctx.width)), H = Math.max(8, Math.round(ctx.height));
  const pad = Math.round(Math.max(W, H) * 0.25);
  const cv = document.createElement('canvas');
  Object.assign(cv.style, {
    position: 'absolute', left: `${-pad}px`, top: `${-pad}px`, width: `${W + 2 * pad}px`, height: `${H + 2 * pad}px`,
    display: 'block', pointerEvents: 'none',
  });
  el.style.pointerEvents = ctx.playing ? 'auto' : 'none';
  el.appendChild(cv);
  cv.width = W + 2 * pad;
  cv.height = H + 2 * pad;
  const g = cv.getContext('2d')!;
  const onDown = (e: PointerEvent) => {
    if (el.style.pointerEvents === 'none') return;
    e.stopPropagation();
    onTap();
  };
  el.addEventListener('pointerdown', onDown);
  const c2: Ctx2 = { g, W, H };
  const begin = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(1, 0, 0, 1, pad, pad);
  };
  return { cv: el, c2, begin, off: () => el.removeEventListener('pointerdown', onDown) };
}

/** Runs `draw` every frame while playing; once (still) while editing. */
function loop(getCtx: () => ModuleContext, draw: (t: number, dt: number) => void) {
  let raf = 0, last = performance.now(), t = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    draw(t, dt);
    if (getCtx().playing) raf = requestAnimationFrame(tick);
    else raf = 0;
  };
  raf = requestAnimationFrame(tick);
  return {
    kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } },
    stop() { cancelAnimationFrame(raf); },
  };
}

function bulb(c2: Ctx2, x: number, y: number, r: number, ang: number, col: string, lv: number) {
  const { g } = c2;
  // glow
  g.save();
  g.globalCompositeOperation = 'lighter';
  const R = r * (3.2 + 2.4 * lv);
  const gr = g.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, rgba(col, 0.55 * lv));
  gr.addColorStop(0.35, rgba(col, 0.22 * lv));
  gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr;
  g.fillRect(x - R, y - R, R * 2, R * 2);
  g.restore();
  // glass
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = '#5b5644';
  g.fillRect(-r * 0.42, -r * 1.55, r * 0.84, r * 0.7);
  const body = g.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 1.2);
  body.addColorStop(0, `rgba(255,255,255,${0.55 + 0.45 * lv})`);
  body.addColorStop(0.4, rgba(col, 0.55 + 0.45 * lv));
  body.addColorStop(1, rgba(col, 0.35 + 0.4 * lv));
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(0, -r * 0.9);
  g.bezierCurveTo(r * 0.95, -r * 0.6, r * 0.75, r * 0.8, 0, r * 1.25);
  g.bezierCurveTo(-r * 0.75, r * 0.8, -r * 0.95, -r * 0.6, 0, -r * 0.9);
  g.fill();
  g.restore();
}

registerModule({
  id: 'fairylights',
  name: 'Peri ışıkları',
  description: 'Göz kırpan ampullerden bir dizi. Yanıp sönme biçimini değiştirmek için dokun.',
  icon: '💡',
  defaultSize: [900, 300],
  defaultConfig: { palette: 'warm', pattern: 'twinkle', count: 14, sag: 0.45, wire: '#3d3a2c' },
  emitsLight: true,
  mount(el, ctx0) {
    let ctx = ctx0;
    const seed = Math.random() * 10;
    const { cv, c2, begin, off } = setup(el, ctx, () => {
      const i = PATTERNS.indexOf((ctx.config.pattern as Pattern) ?? 'twinkle');
      const next = PATTERNS[(i + 1) % PATTERNS.length];
      ctx.saveConfig({ pattern: next });
      play('click', { pitch: 1.3 });
      haptic('tick');
    });
    const { g, W, H } = c2;
    const draw = (t: number) => {
      const cfg = ctx.config as { palette?: string; pattern?: Pattern; count?: number; sag?: number; wire?: string };
      const pal = PALETTES[cfg.palette ?? 'warm'] ?? PALETTES.warm;
      const n = Math.max(2, Math.min(60, Math.round(cfg.count ?? 14)));
      const sag = (cfg.sag ?? 0.45) * H * 0.7;
      const y0 = H * 0.12, x0 = W * 0.03, x1 = W * 0.97;
      const wy = (u: number) => y0 + sag * 4 * u * (1 - u) + Math.sin(u * 40) * 1.2;
      begin();
      g.strokeStyle = cfg.wire ?? '#3d3a2c';
      g.lineWidth = Math.max(1.5, H * 0.012);
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const u = k / 60;
        const x = x0 + (x1 - x0) * u;
        if (k) g.lineTo(x, wy(u));
        else g.moveTo(x, wy(u));
      }
      g.stroke();
      const r = Math.min(H * 0.07, ((x1 - x0) / n) * 0.22);
      const pat: Pattern = ctx.playing ? cfg.pattern ?? 'twinkle' : 'steady';
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const x = x0 + (x1 - x0) * u, y = wy(u);
        const slope = Math.atan2(wy(u + 0.01) - wy(u - 0.01), (x1 - x0) * 0.02);
        const swing = ctx.playing ? Math.sin(t * 1.3 + i) * 0.06 : 0;
        bulb(c2, x + Math.sin(slope + swing) * r * 1.6, y + Math.cos(slope + swing) * r * 1.6, r, slope + swing, pal[i % pal.length], level(pat, i, n, t, seed));
      }
    };
    const l = loop(() => ctx, draw);
    return {
      update(c) {
        ctx = c;
        cv.style.pointerEvents = c.playing ? 'auto' : 'none';
        l.kick();
      },
      destroy() { l.stop(); off(); },
    };
  },
});

registerModule({
  id: 'marquee',
  name: 'Işıklı çerçeve',
  description: 'Eski sinema tabelası gibi çerçevede dönen ampuller. İçine bir fotoğraf koy.',
  icon: '🎞️',
  defaultSize: [700, 520],
  defaultConfig: { palette: 'warm', pattern: 'chase', spacing: 46 },
  emitsLight: true,
  mount(el, ctx0) {
    let ctx = ctx0;
    const { cv, c2, begin, off } = setup(el, ctx, () => {
      const i = PATTERNS.indexOf((ctx.config.pattern as Pattern) ?? 'chase');
      ctx.saveConfig({ pattern: PATTERNS[(i + 1) % PATTERNS.length] });
      play('click', { pitch: 1.2 });
      haptic('tick');
    });
    const { g, W, H } = c2;
    const draw = (t: number) => {
      const cfg = ctx.config as { palette?: string; pattern?: Pattern; spacing?: number };
      const pal = PALETTES[cfg.palette ?? 'warm'] ?? PALETTES.warm;
      begin();
      const m = Math.min(W, H) * 0.07;
      // painted frame
      g.lineWidth = m * 1.2;
      g.strokeStyle = '#7a1f2b';
      g.strokeRect(m * 0.6, m * 0.6, W - m * 1.2, H - m * 1.2);
      g.lineWidth = 2;
      g.strokeStyle = '#d8b15a';
      g.strokeRect(m * 1.25, m * 1.25, W - m * 2.5, H - m * 2.5);
      const per = 2 * (W + H - m * 2.4);
      const n = Math.max(8, Math.round(per / (cfg.spacing ?? 46)));
      const pat: Pattern = ctx.playing ? cfg.pattern ?? 'chase' : 'steady';
      for (let i = 0; i < n; i++) {
        let d = (i / n) * per;
        const w = W - m * 1.2, h = H - m * 1.2;
        let x: number, y: number;
        if (d < w) { x = m * 0.6 + d; y = m * 0.6; } else if ((d -= w) < h) { x = W - m * 0.6; y = m * 0.6 + d; } else if ((d -= h) < w) { x = W - m * 0.6 - d; y = H - m * 0.6; } else { d -= w; x = m * 0.6; y = H - m * 0.6 - d; }
        bulb(c2, x, y, m * 0.32, 0, pal[i % pal.length], level(pat, i, n, t, 1));
      }
    };
    const l = loop(() => ctx, draw);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; l.kick(); },
      destroy() { l.stop(); off(); },
    };
  },
});

registerModule({
  id: 'candle',
  name: 'Mum',
  description: 'Titreyen bir mum. Üflemek için dokun, yakmak için yine dokun.',
  icon: '🕯️',
  defaultSize: [220, 460],
  defaultConfig: { wax: '#f4e9d8', lit: true },
  emitsLight: true,
  mount(el, ctx0) {
    let ctx = ctx0;
    const smoke: { x: number; y: number; r: number; a: number; vx: number }[] = [];
    let flame = ctx.config.lit === false ? 0 : 1;
    const { cv, c2, begin, off } = setup(el, ctx, () => {
      const lit = ctx.config.lit !== false;
      ctx.saveConfig({ lit: !lit });
      if (lit) {
        play('whoosh', { volume: 0.5 });
        for (let i = 0; i < 14; i++) smoke.push({ x: 0, y: 0, r: 3 + Math.random() * 4, a: 0.5, vx: (Math.random() - 0.5) * 8 });
      } else play('sparkle');
      haptic('light');
    });
    const { g, W, H } = c2;
    const draw = (t: number, dt: number) => {
      const lit = ctx.config.lit !== false;
      flame += ((lit ? 1 : 0) - flame) * Math.min(1, dt * (lit ? 3 : 10));
      begin();
      const cw = W * 0.42, top = H * 0.45, cx = W / 2;
      const wick = { x: cx, y: top - H * 0.02 };
      // glow
      if (flame > 0.02) {
        const f = ctx.playing ? 0.85 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05 : 1;
        const R = W * 0.9 * flame * f;
        g.save();
        g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(cx, wick.y - H * 0.06, 0, cx, wick.y - H * 0.06, R);
        gr.addColorStop(0, `rgba(255,200,110,${0.5 * flame})`);
        gr.addColorStop(1, 'rgba(255,160,60,0)');
        g.fillStyle = gr;
        g.fillRect(cx - R, wick.y - H * 0.06 - R, R * 2, R * 2);
        g.restore();
      }
      // wax body
      const body = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
      const wax = (ctx.config.wax as string) ?? '#f4e9d8';
      body.addColorStop(0, '#cbbca5');
      body.addColorStop(0.35, wax);
      body.addColorStop(0.7, wax);
      body.addColorStop(1, '#b9a98f');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(cx - cw / 2, top);
      g.lineTo(cx - cw / 2, H * 0.97);
      g.ellipse(cx, H * 0.97, cw / 2, cw * 0.12, 0, Math.PI, 0, true);
      g.lineTo(cx + cw / 2, top);
      g.ellipse(cx, top, cw / 2, cw * 0.12, 0, 0, Math.PI, false);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath();
      g.ellipse(cx, top, cw / 2, cw * 0.12, 0, 0, Math.PI * 2);
      g.fill();
      // drip
      g.fillStyle = wax;
      g.beginPath();
      g.ellipse(cx - cw * 0.3, top + H * 0.05, cw * 0.05, H * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      // wick
      g.strokeStyle = '#2b2118';
      g.lineWidth = Math.max(2, W * 0.015);
      g.beginPath();
      g.moveTo(cx, top);
      g.lineTo(wick.x, wick.y);
      g.stroke();
      // flame
      if (flame > 0.02) {
        const sway = ctx.playing ? Math.sin(t * 5.1) * W * 0.02 + Math.sin(t * 11.7) * W * 0.01 : 0;
        const fh = H * 0.17 * flame * (ctx.playing ? 0.92 + Math.sin(t * 17) * 0.05 : 1);
        const fw = W * 0.09 * flame;
        const grd = g.createLinearGradient(0, wick.y, 0, wick.y - fh);
        grd.addColorStop(0, 'rgba(90,120,255,0.9)');
        grd.addColorStop(0.18, 'rgba(255,240,200,1)');
        grd.addColorStop(0.6, 'rgba(255,190,80,0.95)');
        grd.addColorStop(1, 'rgba(255,120,40,0)');
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(wick.x, wick.y + fw * 0.4);
        g.bezierCurveTo(wick.x - fw, wick.y, wick.x - fw * 0.6 + sway * 0.4, wick.y - fh * 0.6, wick.x + sway, wick.y - fh);
        g.bezierCurveTo(wick.x + fw * 0.6 + sway * 0.4, wick.y - fh * 0.6, wick.x + fw, wick.y, wick.x, wick.y + fw * 0.4);
        g.fill();
      }
      // smoke after blowing out
      for (const s of smoke) {
        s.y -= dt * 40;
        s.x += s.vx * dt + Math.sin(s.y * 0.05) * 0.4;
        s.r += dt * 6;
        s.a -= dt * 0.25;
        if (s.a <= 0) continue;
        g.fillStyle = `rgba(150,150,150,${s.a * 0.5})`;
        g.beginPath();
        g.arc(wick.x + s.x, wick.y + s.y, s.r, 0, Math.PI * 2);
        g.fill();
      }
      while (smoke.length && smoke[0].a <= 0) smoke.shift();
    };
    const l = loop(() => ctx, draw);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; l.kick(); },
      destroy() { l.stop(); off(); },
    };
  },
});

registerModule({
  id: 'sparkles',
  name: 'Işıltılar',
  description: 'Yanıp sönen minik yıldızlar. Patlama için dokun.',
  icon: '✨',
  defaultSize: [600, 400],
  defaultConfig: { color: '#fff3b0', density: 18 },
  emitsLight: true,
  mount(el, ctx0) {
    let ctx = ctx0;
    type S = { x: number; y: number; r: number; life: number; age: number };
    const stars: S[] = [];
    let burst = 0;
    const { cv, c2, begin, off } = setup(el, ctx, () => {
      burst = 1;
      play('sparkle');
      haptic('light');
    });
    const { g, W, H } = c2;
    const spawn = (): S => ({ x: Math.random() * W, y: Math.random() * H, r: Math.min(W, H) * (0.02 + Math.random() * 0.04), life: 0.8 + Math.random() * 1.6, age: 0 });
    const draw = (_t: number, dt: number) => {
      const cfg = ctx.config as { color?: string; density?: number };
      const want = Math.round((cfg.density ?? 18) * (1 + burst * 2));
      while (stars.length < want) stars.push({ ...spawn(), age: ctx.playing ? 0 : Math.random() });
      burst = Math.max(0, burst - dt * 0.8);
      begin();
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        if (ctx.playing) s.age += dt;
        const k = Math.sin(Math.min(1, s.age / s.life) * Math.PI);
        if (s.age >= s.life) { stars.splice(i, 1); continue; }
        const r = s.r * (0.4 + 0.6 * k);
        g.fillStyle = rgba(cfg.color ?? '#fff3b0', 0.25 * k);
        g.beginPath();
        g.arc(s.x, s.y, r * 1.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgba(cfg.color ?? '#fff3b0', 0.95 * k);
        g.beginPath();
        g.moveTo(s.x, s.y - r * 2);
        g.quadraticCurveTo(s.x, s.y, s.x + r * 2, s.y);
        g.quadraticCurveTo(s.x, s.y, s.x, s.y + r * 2);
        g.quadraticCurveTo(s.x, s.y, s.x - r * 2, s.y);
        g.quadraticCurveTo(s.x, s.y, s.x, s.y - r * 2);
        g.fill();
      }
      g.restore();
    };
    const l = loop(() => ctx, draw);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; l.kick(); },
      destroy() { l.stop(); off(); },
    };
  },
});
