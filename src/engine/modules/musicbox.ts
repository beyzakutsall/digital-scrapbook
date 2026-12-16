// Music box: turn the crank (drag in circles) or tap to wind it. A pinned drum
// rotates and plucks a comb, playing a melody (traditional "Twinkle, Twinkle")
// with Web Audio, while a little star dancer spins on top.
import { registerModule } from '../modules';

// semitone offsets from C5; -1 = rest. Traditional melody (public domain).
const MELODY = [0, 0, 7, 7, 9, 9, 7, -1, 5, 5, 4, 4, 2, 2, 0, -1, 7, 7, 5, 5, 4, 4, 2, -1, 7, 7, 5, 5, 4, 4, 2, -1];

registerModule({
  id: 'musicbox',
  name: 'Müzik kutusu',
  description: 'Kolu çevir (ya da dokun): balerin dönerken minik bir ezgi çalar.',
  icon: '🎶',
  defaultSize: [560, 520],
  defaultConfig: { wood: '#9c5a3c', lining: '#f2b8c6' },
  mount(el, ctx0) {
    let ctx = ctx0;
    const cv = document.createElement('canvas');
    Object.assign(cv.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none', pointerEvents: ctx.playing ? 'auto' : 'none' });
    el.appendChild(cv);
    const W = Math.round(ctx.width), H = Math.round(ctx.height);
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d')!;
    let audio: AudioContext | null = null;
    let drum = 0;            // position along the melody, in steps
    let speed = 0;           // steps per second
    let lastStep = -1;
    let spin = 0;
    let crankAngle = 0;
    let drag: { a: number } | null = null;
    const crank = { x: W * 0.9, y: H * 0.72 };

    const pluck = (semi: number) => {
      if (!audio) return;
      const f = 523.25 * Math.pow(2, semi / 12);
      const t = audio.currentTime;
      for (const [mult, gain] of [[1, 0.28], [2, 0.08], [3.01, 0.04]] as const) {
        const o = audio.createOscillator();
        const v = audio.createGain();
        o.type = 'sine';
        o.frequency.value = f * mult;
        v.gain.setValueAtTime(gain, t);
        v.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(v).connect(audio.destination);
        o.start(t);
        o.stop(t + 1.7);
      }
    };
    const ensureAudio = () => {
      audio ??= new AudioContext();
      void audio.resume();
    };
    const angleAt = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
      return Math.atan2(y - crank.y, x - crank.x);
    };
    const onDown = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      ensureAudio();
      cv.setPointerCapture(e.pointerId);
      drag = { a: angleAt(e) };
      speed = Math.max(speed, 2.2); // a tap winds it a little
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const a = angleAt(e);
      let d = a - drag.a;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      drag.a = a;
      crankAngle += d;
      speed = Math.min(6, Math.max(speed, Math.abs(d) * 30));
    };
    const onUp = () => (drag = null);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);

    let last = performance.now(), raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!drag) speed *= Math.pow(0.55, dt); // spring winds down
      if (speed < 0.15) speed = 0;
      drum += speed * dt;
      crankAngle += speed * dt * 0.9;
      spin += speed * dt * 1.6;
      const step = Math.floor(drum) % MELODY.length;
      if (step !== lastStep && speed > 0) {
        lastStep = step;
        if (MELODY[step] >= 0) pluck(MELODY[step]);
      }

      g.clearRect(0, 0, W, H);
      const wood = String(ctx.config.wood ?? '#9c5a3c');
      const lining = String(ctx.config.lining ?? '#f2b8c6');
      const bx = W * 0.08, by = H * 0.5, bw = W * 0.76, bh = H * 0.42;
      // open lid with mirror
      g.fillStyle = wood;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw * 0.94, H * 0.08); g.lineTo(bx + bw * 0.06, H * 0.08); g.closePath(); g.fill();
      const mg = g.createLinearGradient(bx, H * 0.1, bx + bw, by);
      mg.addColorStop(0, '#e9eef5'); mg.addColorStop(0.5, '#ffffff'); mg.addColorStop(1, '#c9d3df');
      g.fillStyle = mg;
      g.beginPath(); g.moveTo(bx + bw * 0.08, by - H * 0.03); g.lineTo(bx + bw * 0.92, by - H * 0.03); g.lineTo(bx + bw * 0.88, H * 0.12); g.lineTo(bx + bw * 0.12, H * 0.12); g.closePath(); g.fill();
      // box body
      const bg = g.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, wood); bg.addColorStop(1, '#5a2f1d');
      g.fillStyle = bg;
      g.fillRect(bx, by, bw, bh);
      g.fillStyle = lining;
      g.fillRect(bx + 10, by + 6, bw - 20, bh * 0.25);
      g.strokeStyle = '#e6c27a'; g.lineWidth = 3;
      g.strokeRect(bx + 14, by + bh * 0.4, bw - 28, bh * 0.5);
      // keyhole
      g.fillStyle = '#e6c27a';
      g.beginPath(); g.arc(bx + bw / 2, by + bh * 0.62, 7, 0, Math.PI * 2); g.fill();
      g.fillRect(bx + bw / 2 - 3, by + bh * 0.62, 6, 16);
      // dancer: a spinning star on a pedestal (squashes horizontally as it turns)
      const dx = bx + bw / 2, dy = by - 8;
      g.fillStyle = '#e6c27a';
      g.fillRect(dx - 4, dy - 40, 8, 40);
      g.save();
      g.translate(dx, dy - 90);
      g.scale(Math.cos(spin) * 0.85 + (Math.cos(spin) >= 0 ? 0.15 : -0.15), 1);
      g.fillStyle = '#ffd84a';
      g.strokeStyle = '#c98a00'; g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? 22 : 52;
        const aa = (i * Math.PI) / 5 - Math.PI / 2;
        g.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
      }
      g.closePath(); g.fill(); g.stroke();
      g.restore();
      // floating notes while playing
      if (speed > 0.3) {
        g.fillStyle = `rgba(90,40,60,${Math.min(1, speed / 3)})`;
        g.font = `${Math.round(H * 0.07)}px serif`;
        for (let i = 0; i < 3; i++) {
          const t = (now / 1000 + i * 0.7) % 2;
          g.globalAlpha = 1 - t / 2;
          g.fillText('♪', dx + 60 + i * 30 + Math.sin(t * 3) * 10, dy - 70 - t * 60);
        }
        g.globalAlpha = 1;
      }
      // crank
      g.strokeStyle = '#c9a227'; g.lineWidth = 9; g.lineCap = 'round';
      const ex = crank.x + Math.cos(crankAngle) * W * 0.06, ey = crank.y + Math.sin(crankAngle) * W * 0.06;
      g.beginPath(); g.moveTo(bx + bw, crank.y); g.lineTo(crank.x, crank.y); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = '#7a3e2a';
      g.beginPath(); g.arc(ex, ey, 11, 0, Math.PI * 2); g.fill();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return {
      update(c) { ctx = c; cv.style.pointerEvents = c.playing ? 'auto' : 'none'; },
      destroy() {
        cancelAnimationFrame(raf);
        void audio?.close();
        cv.remove();
      },
    };
  },
});
