// Living aquarium: autonomous fish, swaying weed, rising bubbles, caustic light.
// Tap the glass: a ripple, a cloud of bubbles, and every fish darts away.
import { registerModule } from '../modules';

interface Fish {
  x: number; y: number; vx: number; vy: number; size: number; hue: number; phase: number;
  turn: number; scared: number; kind: number;
}
interface Bubble { x: number; y: number; r: number; v: number; wob: number }

registerModule({
  id: 'aquarium',
  name: 'Aquarium',
  description: 'A tiny living fish tank. Fish swim on their own and dart away when you tap the glass.',
  icon: '🐠',
  defaultSize: [720, 520],
  defaultConfig: { fish: 9, water: '#2a8fb8', sand: '#e8d3a0' },
  mount(el, ctx0) {
    let ctx = ctx0;
    const cv = document.createElement('canvas');
    Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', pointerEvents: ctx.playing ? 'auto' : 'none' });
    el.appendChild(cv);
    const g = cv.getContext('2d')!;
    const W = Math.round(ctx.width), H = Math.round(ctx.height);
    cv.width = W;
    cv.height = H;
    const sandY = H * 0.84;

    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const fish: Fish[] = Array.from({ length: Number(ctx.config.fish ?? 9) }, (_, i) => ({
      x: rnd(W * 0.1, W * 0.9), y: rnd(H * 0.15, sandY - 40), vx: rnd(-40, 40) || 20, vy: rnd(-8, 8),
      size: rnd(18, 34) * (W / 720), hue: [12, 32, 48, 200, 330, 280, 160, 20, 50][i % 9], phase: rnd(0, 6), turn: 0, scared: 0,
      kind: i % 3,
    }));
    const bubbles: Bubble[] = [];
    const weeds = Array.from({ length: 9 }, (_, i) => ({
      x: (i + 0.5) * (W / 9) + rnd(-20, 20), h: rnd(H * 0.25, H * 0.55), hue: rnd(95, 150), ph: rnd(0, 6), w: rnd(8, 16),
    }));
    const pebbles = Array.from({ length: 40 }, () => ({ x: rnd(0, W), y: rnd(sandY + 6, H), r: rnd(3, 9), l: rnd(55, 80) }));
    const ripples: { x: number; y: number; t: number }[] = [];
    let t = 0, last = performance.now(), raf = 0;

    const onDown = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      const r = cv.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
      ripples.push({ x, y, t: 0 });
      for (let i = 0; i < 14; i++) bubbles.push({ x: x + rnd(-20, 20), y: y + rnd(-10, 10), r: rnd(3, 9), v: rnd(50, 120), wob: rnd(0, 6) });
      for (const f of fish) {
        const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
        if (d < W * 0.6) {
          const k = (1 - d / (W * 0.6)) * 420;
          f.vx += (dx / d) * k;
          f.vy += (dy / d) * k * 0.6;
          f.scared = 1;
        }
      }
    };
    cv.addEventListener('pointerdown', onDown);

    const drawFish = (f: Fish) => {
      const dir = f.vx >= 0 ? 1 : -1;
      const s = f.size;
      const wag = Math.sin(f.phase) * 0.35;
      g.save();
      g.translate(f.x, f.y);
      g.scale(dir, 1);
      g.rotate(Math.atan2(f.vy, Math.abs(f.vx)) * 0.5);
      // tail
      g.fillStyle = `hsl(${f.hue + 15} 85% 55%)`;
      g.beginPath();
      g.moveTo(-s * 0.8, 0);
      g.lineTo(-s * 1.5, -s * (0.55 + wag));
      g.lineTo(-s * 1.35, 0);
      g.lineTo(-s * 1.5, s * (0.55 - wag));
      g.closePath();
      g.fill();
      // body
      const grad = g.createLinearGradient(0, -s * 0.6, 0, s * 0.6);
      grad.addColorStop(0, `hsl(${f.hue} 90% 62%)`);
      grad.addColorStop(1, `hsl(${f.hue + 10} 80% 45%)`);
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(0, 0, s, s * (f.kind === 1 ? 0.75 : 0.55), 0, 0, Math.PI * 2);
      g.fill();
      if (f.kind === 0) {
        // clownfish stripes
        g.fillStyle = 'rgba(255,255,255,.9)';
        g.fillRect(-s * 0.15, -s * 0.55, s * 0.2, s * 1.1);
        g.fillRect(s * 0.45, -s * 0.4, s * 0.14, s * 0.8);
      } else if (f.kind === 1) {
        g.strokeStyle = `hsl(${f.hue + 40} 90% 75% / .7)`;
        g.lineWidth = s * 0.08;
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(-s * 0.1, i * s * 0.2, s * 0.5, -0.6, 0.6); g.stroke(); }
      }
      // fin
      g.fillStyle = `hsl(${f.hue + 20} 85% 60% / .8)`;
      g.beginPath();
      g.moveTo(-s * 0.2, -s * 0.45);
      g.quadraticCurveTo(s * 0.1, -s * (1 + wag * 0.3), s * 0.35, -s * 0.4);
      g.fill();
      // eye
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(s * 0.55, -s * 0.12, s * 0.17, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1b1b2a';
      g.beginPath(); g.arc(s * 0.6, -s * 0.12, s * 0.09, 0, Math.PI * 2); g.fill();
      g.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      // water
      const water = String(ctx.config.water ?? '#2a8fb8');
      const wg = g.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, '#bfeefc');
      wg.addColorStop(0.18, water);
      wg.addColorStop(1, '#0d3b5a');
      g.fillStyle = wg;
      g.fillRect(0, 0, W, H);
      // light rays
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const x = (i + 0.5) * (W / 5) + Math.sin(t * 0.3 + i) * 40;
        const rg = g.createLinearGradient(x, 0, x + 60, H);
        rg.addColorStop(0, 'rgba(255,255,255,.18)');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.moveTo(x - 25, 0); g.lineTo(x + 25, 0); g.lineTo(x + 140, H); g.lineTo(x + 40, H);
        g.fill();
      }
      g.restore();

      // sand + pebbles
      g.fillStyle = String(ctx.config.sand ?? '#e8d3a0');
      g.beginPath();
      g.moveTo(0, sandY);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, sandY + Math.sin(x * 0.02) * 6);
      g.lineTo(W, H); g.lineTo(0, H);
      g.fill();
      for (const p of pebbles) {
        g.fillStyle = `hsl(30 25% ${p.l}%)`;
        g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.7, 0, 0, Math.PI * 2); g.fill();
      }

      // weed (sways; leans away from nearby fish)
      for (const w of weeds) {
        g.strokeStyle = `hsl(${w.hue} 55% 35%)`;
        g.lineWidth = w.w * (W / 720);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(w.x, sandY + 4);
        const sway = Math.sin(t * 1.1 + w.ph) * 26;
        g.bezierCurveTo(w.x + sway * 0.3, sandY - w.h * 0.35, w.x - sway * 0.6, sandY - w.h * 0.7, w.x + sway, sandY - w.h);
        g.stroke();
        g.strokeStyle = `hsl(${w.hue + 10} 60% 48%)`;
        g.lineWidth *= 0.45;
        g.stroke();
      }

      // fish: wander + stay inside + flee decay
      for (const f of fish) {
        f.turn += (Math.random() - 0.5) * dt * 2;
        f.turn *= 0.98;
        const base = 38 + f.size;
        const sp = Math.hypot(f.vx, f.vy);
        const want = base * (1 + f.scared * 3);
        const k = sp > 0 ? want / sp : 1;
        f.vx += (f.vx * k - f.vx) * dt * 1.5;
        f.vy += (f.vy * k - f.vy) * dt * 1.5 + f.turn * 20 * dt;
        f.vy *= 0.985;
        if (f.x < W * 0.06) f.vx += 140 * dt * 4;
        if (f.x > W * 0.94) f.vx -= 140 * dt * 4;
        if (f.y < H * 0.12) f.vy += 80 * dt * 4;
        if (f.y > sandY - 30) f.vy -= 80 * dt * 4;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.scared = Math.max(0, f.scared - dt * 0.7);
        f.phase += dt * (6 + Math.hypot(f.vx, f.vy) * 0.08);
        if (Math.random() < dt * 0.25) bubbles.push({ x: f.x, y: f.y - f.size * 0.2, r: 2.5, v: 50, wob: 0 });
        drawFish(f);
      }

      // bubbles
      if (Math.random() < dt * 3) bubbles.push({ x: W * 0.82 + rnd(-6, 6), y: sandY, r: rnd(3, 7), v: rnd(60, 110), wob: rnd(0, 6) });
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.wob += dt * 4;
        b.x += Math.sin(b.wob) * 0.6;
        if (b.y < H * 0.04) { bubbles.splice(i, 1); continue; }
        g.strokeStyle = 'rgba(255,255,255,.85)';
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.5)';
        g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); g.fill();
      }

      // tap ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.t += dt;
        if (r.t > 1) { ripples.splice(i, 1); continue; }
        g.strokeStyle = `rgba(255,255,255,${0.6 * (1 - r.t)})`;
        g.lineWidth = 3;
        g.beginPath(); g.arc(r.x, r.y, r.t * W * 0.25, 0, Math.PI * 2); g.stroke();
      }

      // glass shine + water surface
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.fillRect(0, H * 0.035, W, 3);
      const sh = g.createLinearGradient(0, 0, W, H);
      sh.addColorStop(0, 'rgba(255,255,255,.22)');
      sh.addColorStop(0.25, 'rgba(255,255,255,0)');
      sh.addColorStop(0.8, 'rgba(255,255,255,0)');
      sh.addColorStop(1, 'rgba(255,255,255,.12)');
      g.fillStyle = sh;
      g.fillRect(0, 0, W, H);

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      update(c) {
        ctx = c;
        cv.style.pointerEvents = c.playing ? 'auto' : 'none';
      },
      destroy() {
        cancelAnimationFrame(raf);
        cv.removeEventListener('pointerdown', onDown);
        cv.remove();
      },
    };
  },
});
