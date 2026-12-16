// Snow globe: shake it (swipe across it, or shake the tablet) and the snow swirls,
// then slowly settles on the little village inside.
import { registerModule } from '../modules';

registerModule({
  id: 'snowglobe',
  name: 'Kar küresi',
  description: 'Karı karıştırmak için kaydır ya da salla; kar yavaşça iner ve yerleşir.',
  icon: '❄',
  defaultSize: [520, 600],
  defaultConfig: { sky: '#1f3a68', base: '#7a3e2a' },
  mount(el, ctx0) {
    let ctx = ctx0;
    const cv = document.createElement('canvas');
    Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', pointerEvents: ctx.playing ? 'auto' : 'none' });
    el.appendChild(cv);
    const W = Math.round(ctx.width), H = Math.round(ctx.height);
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    const R = W * 0.46, cx = W / 2, cy = R + W * 0.03;
    const groundY = cy + R * 0.55;
    const flakes = Array.from({ length: 220 }, () => {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.92;
      return { x: cx + Math.cos(a) * r, y: groundY - Math.random() * 6, vx: 0, vy: 0, s: 1.5 + Math.random() * 3 };
    });
    let last = performance.now(), raf = 0, prev: { x: number; y: number } | null = null;
    let shake = 0;
    const stir = (dx: number, dy: number) => {
      for (const f of flakes) {
        f.vx += dx * (0.5 + Math.random()) * 6 + (Math.random() - 0.5) * 220;
        f.vy += dy * (0.5 + Math.random()) * 6 - Math.random() * 260;
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      cv.setPointerCapture(e.pointerId);
      prev = { x: e.clientX, y: e.clientY };
      stir(0, -10);
    };
    const onMove = (e: PointerEvent) => {
      if (!prev) return;
      stir((e.clientX - prev.x) * 0.5, (e.clientY - prev.y) * 0.5);
      shake = Math.min(1, shake + 0.08);
      prev = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => (prev = null);
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration;
      if (!a || a.x == null || a.y == null) return;
      const m = Math.hypot(a.x, a.y);
      if (m > 6) stir(a.x * 4, -a.y * 4);
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    window.addEventListener('devicemotion', onMotion);

    const house = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(x - w / 2, y - h, w, h);
      g.fillStyle = '#5b2a1d';
      g.beginPath(); g.moveTo(x - w * 0.62, y - h); g.lineTo(x, y - h - w * 0.55); g.lineTo(x + w * 0.62, y - h); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.moveTo(x - w * 0.62, y - h); g.lineTo(x, y - h - w * 0.55); g.lineTo(x + w * 0.62, y - h);
      g.lineTo(x + w * 0.45, y - h - w * 0.05); g.lineTo(x, y - h - w * 0.42); g.lineTo(x - w * 0.45, y - h - w * 0.05); g.fill();
      g.fillStyle = '#ffd56b';
      g.fillRect(x - w * 0.18, y - h * 0.6, w * 0.36, h * 0.32);
    };
    const tree = (x: number, y: number, s: number) => {
      g.fillStyle = '#1f5e3b';
      for (let i = 0; i < 3; i++) {
        const yy = y - i * s * 0.32;
        g.beginPath(); g.moveTo(x - s * (0.45 - i * 0.1), yy); g.lineTo(x, yy - s * 0.5); g.lineTo(x + s * (0.45 - i * 0.1), yy); g.fill();
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      shake = Math.max(0, shake - dt);
      g.clearRect(0, 0, W, H);
      g.save();
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
      const sky = g.createLinearGradient(0, cy - R, 0, cy + R);
      sky.addColorStop(0, String(ctx.config.sky ?? '#1f3a68'));
      sky.addColorStop(1, '#7fa6d6');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      // snowy ground and village
      g.fillStyle = '#f4f7fb';
      g.beginPath(); g.ellipse(cx, groundY + R * 0.3, R * 1.1, R * 0.42, 0, Math.PI, 0); g.lineTo(cx + R, H); g.lineTo(cx - R, H); g.fill();
      tree(cx - R * 0.55, groundY + 4, R * 0.5);
      house(cx - R * 0.12, groundY + 8, R * 0.34, R * 0.26, '#c0573e');
      house(cx + R * 0.3, groundY + 2, R * 0.26, R * 0.2, '#e0b04f');
      tree(cx + R * 0.66, groundY, R * 0.38);
      // flakes
      g.fillStyle = '#fff';
      for (const f of flakes) {
        f.vy += 26 * dt;                         // gentle gravity in glycerine
        f.vx *= 1 - dt * 1.6;
        f.vy *= 1 - dt * 1.6;
        f.vx += Math.sin(now / 900 + f.s * 7) * 6 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        const dx = f.x - cx, dy = f.y - cy, d = Math.hypot(dx, dy);
        if (d > R * 0.95) { f.x = cx + (dx / d) * R * 0.95; f.y = cy + (dy / d) * R * 0.95; f.vx *= -0.3; f.vy *= -0.3; }
        if (f.y > groundY + Math.abs(dx) * 0.05) { f.y = groundY + Math.abs(dx) * 0.05; f.vy = 0; f.vx *= 0.5; }
        g.globalAlpha = 0.85;
        g.beginPath(); g.arc(f.x, f.y, f.s, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      g.restore();
      // glass
      const gl = g.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R);
      gl.addColorStop(0, 'rgba(255,255,255,.55)');
      gl.addColorStop(0.25, 'rgba(255,255,255,.08)');
      gl.addColorStop(0.9, 'rgba(255,255,255,.04)');
      gl.addColorStop(1, 'rgba(255,255,255,.4)');
      g.fillStyle = gl;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.7)';
      g.lineWidth = 3;
      g.stroke();
      // wooden base
      const bc = String(ctx.config.base ?? '#7a3e2a');
      const by = cy + R * 0.82;
      const bg = g.createLinearGradient(0, by, 0, H);
      bg.addColorStop(0, bc);
      bg.addColorStop(1, '#3d1d12');
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(cx - R * 0.72, by);
      g.lineTo(cx + R * 0.72, by);
      g.lineTo(cx + R * 0.9, H - 4);
      g.lineTo(cx - R * 0.9, H - 4);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,215,140,.85)';
      g.fillRect(cx - R * 0.5, by + (H - by) * 0.45, R, 3);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; },
      destroy() {
        cancelAnimationFrame(raf);
        window.removeEventListener('devicemotion', onMotion);
        cv.remove();
      },
    };
  },
});
