// Liquid lava lamp (inspired by the liquid-filled shaker pages in physical
// scrapbooks). Metaball blobs rise when hot, sink when cool, and slosh when you
// tilt the tablet. Tap to warm it up.
import { registerModule } from '../modules';

registerModule({
  id: 'lavalamp',
  name: 'Lav lambası',
  description: 'Yükselen, birleşen ve eğimle çalkalanan parlak damlalar. Isıtmak için dokun.',
  icon: '🫧',
  defaultSize: [360, 640],
  defaultConfig: { blob: '#2f4bd6', liquid: '#eef0ff', base: '#c9b6ec' },
  mount(el, ctx0) {
    let ctx = ctx0;
    const cv = document.createElement('canvas');
    Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', pointerEvents: ctx.playing ? 'auto' : 'none' });
    el.appendChild(cv);
    const W = Math.round(ctx.width), H = Math.round(ctx.height);
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    // the field is computed at low resolution, then scaled up smoothly
    const FW = 72, FH = Math.round((72 * H) / W);
    const field = document.createElement('canvas');
    field.width = FW;
    field.height = FH;
    const fg = field.getContext('2d')!;
    const img = fg.createImageData(FW, FH);

    // glass silhouette (classic lamp: narrow top, wide middle, cone base)
    const glass = new Path2D();
    glass.moveTo(W * 0.36, H * 0.02);
    glass.lineTo(W * 0.64, H * 0.02);
    glass.lineTo(W * 0.86, H * 0.74);
    glass.lineTo(W * 0.14, H * 0.74);
    glass.closePath();
    const base = new Path2D();
    base.moveTo(W * 0.14, H * 0.74);
    base.lineTo(W * 0.86, H * 0.74);
    base.lineTo(W * 0.72, H * 0.88);
    base.lineTo(W * 0.92, H * 0.99);
    base.lineTo(W * 0.08, H * 0.99);
    base.lineTo(W * 0.28, H * 0.88);
    base.closePath();

    const blobs = Array.from({ length: 7 }, (_, i) => ({
      x: 0.3 + Math.random() * 0.4, y: 0.3 + i * 0.06, r: 0.07 + Math.random() * 0.06, temp: Math.random(), vy: 0, vx: 0,
    }));
    let heat = 0.4, tiltX = 0, t = 0, last = performance.now(), raf = 0;
    const onTilt = (e: DeviceOrientationEvent) => { if (e.gamma != null) tiltX = Math.max(-1, Math.min(1, e.gamma / 30)); };
    window.addEventListener('deviceorientation', onTilt);
    const onDown = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      heat = Math.min(1.5, heat + 0.5);
      for (const b of blobs) b.vy -= 0.05 + Math.random() * 0.08;
    };
    cv.addEventListener('pointerdown', onDown);

    const hex = (c: string) => {
      const n = parseInt(c.replace('#', ''), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      heat += (0.45 - heat) * dt * 0.15;
      for (const b of blobs) {
        // heated at the bottom, cools at the top
        b.temp += ((b.y > 0.62 ? 1 : b.y < 0.2 ? 0 : b.temp) - b.temp) * dt * 0.35 * heat;
        b.vy += (0.5 - b.temp) * 0.09 * dt;
        b.vx += (tiltX * 0.06 + Math.sin(t * 0.7 + b.r * 40) * 0.01) * dt;
        b.vx += (0.5 - b.x) * 0.05 * dt;
        b.vx *= 0.97;
        b.vy *= 0.985;
        b.x += b.vx * dt * 2;
        b.y += b.vy * dt * 2;
        const halfW = 0.14 + b.y * 0.27; // the glass widens downward
        b.x = Math.max(0.5 - halfW + b.r * 0.6, Math.min(0.5 + halfW - b.r * 0.6, b.x));
        if (b.y < 0.08) { b.y = 0.08; b.vy = Math.abs(b.vy) * 0.3; }
        if (b.y > 0.68) { b.y = 0.68; b.vy = -Math.abs(b.vy) * 0.3; }
      }

      const [br, bgc, bb] = hex(String(ctx.config.blob ?? '#2f4bd6'));
      const [lr, lg, lb] = hex(String(ctx.config.liquid ?? '#eef0ff'));
      const d = img.data;
      const aspect = H / W;
      for (let y = 0; y < FH; y++) {
        for (let x = 0; x < FW; x++) {
          const u = x / FW, v = y / FH;
          let f = 0;
          for (const b of blobs) {
            const dx = u - b.x, dy = (v - b.y) * aspect;
            f += (b.r * b.r) / (dx * dx + dy * dy + 1e-4);
          }
          const o = (y * FW + x) * 4;
          const k = Math.max(0, Math.min(1, (f - 0.9) * 2.2));
          const edge = Math.max(0, 1 - Math.abs(f - 1.05) * 3) * 0.3;
          d[o] = lr + (br - lr) * k + edge * 60;
          d[o + 1] = lg + (bgc - lg) * k + edge * 60;
          d[o + 2] = lb + (bb - lb) * k + edge * 60;
          d[o + 3] = 255;
        }
      }
      fg.putImageData(img, 0, 0);

      g.clearRect(0, 0, W, H);
      // warm glow behind the glass
      const glow = g.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.5, W * 0.7);
      glow.addColorStop(0, `rgba(255,240,200,${0.25 + heat * 0.15})`);
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
      g.save();
      g.clip(glass);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(field, 0, 0, W, H * 0.74);
      // glass highlights
      const hl = g.createLinearGradient(0, 0, W, 0);
      hl.addColorStop(0.25, 'rgba(255,255,255,0)');
      hl.addColorStop(0.33, 'rgba(255,255,255,.45)');
      hl.addColorStop(0.4, 'rgba(255,255,255,0)');
      g.fillStyle = hl;
      g.fillRect(0, 0, W, H);
      g.restore();
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(120,110,160,.5)';
      g.stroke(glass);
      // base
      const bc = String(ctx.config.base ?? '#c9b6ec');
      const bgr = g.createLinearGradient(0, H * 0.74, W, H);
      bgr.addColorStop(0, bc);
      bgr.addColorStop(0.5, '#ffffff');
      bgr.addColorStop(1, bc);
      g.fillStyle = bgr;
      g.fill(base);
      g.fillStyle = 'rgba(0,0,0,.08)';
      g.fillRect(W * 0.28, H * 0.86, W * 0.44, H * 0.02);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; },
      destroy() {
        cancelAnimationFrame(raf);
        window.removeEventListener('deviceorientation', onTilt);
        cv.removeEventListener('pointerdown', onDown);
        cv.remove();
      },
    };
  },
});
