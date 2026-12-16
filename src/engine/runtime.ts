// Interactive runtime for one page in Play mode.
//
// Every layer element carries an inner "anim" node. Behaviours never touch React
// state per frame: each frame the runtime resets an AnimState per layer, lets every
// behaviour add its contribution, then writes one CSS transform per layer.
// Behaviours talk to each other through named *channels* (0..1 signals): a pull-tab
// drives "tree", a climber follows a path by "tree", a star appears at "tree" ≥ 0.95…

import type { BehaviorSpec, Layer, Page } from '../model/types';
import { Spring } from './physics';
import { getBehavior } from './behaviors';

export interface AnimState {
  tx: number; ty: number; tz: number;   // page units
  rot: number; rx: number; ry: number;   // degrees
  scale: number;
  opacity: number;
  origin: string;
  brightness: number;
  glow: number;                          // 0..1 warm glow
  lift: number;                          // 0..1 extra shadow (peeling)
}

const blank = (): AnimState => ({
  tx: 0, ty: 0, tz: 0, rot: 0, rx: 0, ry: 0, scale: 1, opacity: 1, origin: '50% 50%', brightness: 1, glow: 0, lift: 0,
});

export interface LayerHandle {
  layer: Layer;
  outer: HTMLElement;
  anim: HTMLElement;
  state: AnimState;
  /** Absolute page position of the layer centre (accounts for its parent group). */
  cx: number;
  cy: number;
  worldRot: number;
  worldScale: number;
}

export interface PointerInfo {
  x: number; y: number;          // page units
  id: number;
  type: string;
}

export interface BehaviorInstance {
  /** Pointer pressed on this layer; return true to capture the gesture. */
  down?(p: PointerInfo): boolean;
  move?(p: PointerInfo): void;
  up?(p: PointerInfo): void;
  frame?(dt: number, rt: Runtime): void;
  destroy?(): void;
  /** True if this behaviour wants touches (marks the layer interactive). */
  interactive?: boolean;
}

export interface BehaviorContext {
  rt: Runtime;
  h: LayerHandle;
  spec: BehaviorSpec;
  params: Record<string, unknown>;
}

export class Channel {
  spring = new Spring(0, 140, 20);
  /** Direct (unsmoothed) value, e.g. where the finger is. */
  raw = 0;
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  get value() {
    return this.spring.value;
  }
  set(v: number, immediate = false) {
    this.raw = v;
    this.spring.target = v;
    if (immediate) this.spring.snap(v);
  }
}

export class Runtime {
  channels = new Map<string, Channel>();
  handles = new Map<string, LayerHandle>();
  private instances: { h: LayerHandle; b: BehaviorInstance }[] = [];
  private raf = 0;
  private last = 0;
  tilt = { x: 0, y: 0 };               // -1..1 from the gyroscope (or pointer hover on desktop)
  private tiltTarget = { x: 0, y: 0 };
  private cssTilt = { x: 0, y: 0 };
  private captured = new Map<number, BehaviorInstance>();
  time = 0;
  /** Fired the first time the page is shown (pop-ups unfold). */
  opened = false;

  root: HTMLElement;
  page: Page;
  pageW: number;
  pageH: number;
  overlay: HTMLCanvasElement | null;
  constructor(root: HTMLElement, page: Page, pageW: number, pageH: number, overlay: HTMLCanvasElement | null) {
    this.root = root;
    this.page = page;
    this.pageW = pageW;
    this.pageH = pageH;
    this.overlay = overlay;
  }

  channel(name: string) {
    let c = this.channels.get(name);
    if (!c) {
      c = new Channel(name);
      this.channels.set(name, c);
    }
    return c;
  }

  /** Converts a client point to page units. */
  toPage(clientX: number, clientY: number) {
    const r = this.root.getBoundingClientRect();
    const k = r.width / this.pageW;
    return { x: (clientX - r.left) / k, y: (clientY - r.top) / k };
  }

  get pxPerUnit() {
    return this.root.getBoundingClientRect().width / this.pageW;
  }

  start() {
    // Collect every layer (including inside groups) that has an element.
    const walk = (layers: Layer[], ox: number, oy: number, orot: number, oscale: number) => {
      for (const l of layers) {
        const outer = this.root.querySelector<HTMLElement>(`[data-layer-id="${l.id}"]`);
        const anim = outer?.querySelector<HTMLElement>(':scope > [data-anim]');
        if (outer && anim) {
          const a = (orot * Math.PI) / 180;
          const cx = ox + (l.t.x * Math.cos(a) - l.t.y * Math.sin(a)) * oscale;
          const cy = oy + (l.t.x * Math.sin(a) + l.t.y * Math.cos(a)) * oscale;
          const h: LayerHandle = {
            layer: l, outer, anim, state: blank(), cx, cy, worldRot: orot + l.t.rotation, worldScale: oscale * l.t.scale,
          };
          this.handles.set(l.id, h);
          if (l.kind === 'group') walk(l.children, cx, cy, orot + l.t.rotation, oscale * l.t.scale);
        }
      }
    };
    walk(this.page.layers, 0, 0, 0, 1);

    for (const h of this.handles.values()) {
      if (h.layer.kind === 'module') h.outer.dataset.interactive = '1';
      for (const spec of h.layer.behaviors ?? []) {
        const def = getBehavior(spec.type);
        if (!def) continue;
        const params = { ...def.defaults, ...spec.params };
        const b = def.attach({ rt: this, h, spec, params });
        this.instances.push({ h, b });
        if (b.interactive) h.outer.dataset.interactive = '1';
      }
    }

    this.root.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    window.addEventListener('deviceorientation', this.onTilt);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.root.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('deviceorientation', this.onTilt);
    for (const { b } of this.instances) b.destroy?.();
    this.root.style.removeProperty('--tx');
    this.root.style.removeProperty('--ty');
    for (const h of this.handles.values()) {
      h.anim.style.transform = '';
      h.anim.style.opacity = '';
      h.anim.style.filter = '';
      delete h.outer.dataset.interactive;
    }
    this.instances = [];
    this.handles.clear();
  }

  private onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    // tablet held at a natural reading angle (~35° back) is the neutral pose
    this.tiltTarget.x = Math.max(-1, Math.min(1, e.gamma / 25));
    this.tiltTarget.y = Math.max(-1, Math.min(1, (e.beta - 35) / 25));
  };

  private pointer(e: PointerEvent): PointerInfo {
    const p = this.toPage(e.clientX, e.clientY);
    return { ...p, id: e.pointerId, type: e.pointerType };
  }

  private onDown = (e: PointerEvent) => {
    const tried = new Set<string>();
    const tryFrom = (el: HTMLElement | null) => {
      // walk outward so a behaviour on a group also catches touches on its children
      let node: HTMLElement | null = el;
      while (node && this.root.contains(node)) {
        const id = node.dataset.layerId;
        if (id && !tried.has(id)) {
          tried.add(id);
          const candidates = this.instances.filter((x) => x.h.layer.id === id && x.b.down);
          for (const { b } of candidates.reverse()) {
            if (b.down!(this.pointer(e))) {
              this.captured.set(e.pointerId, b);
              e.stopPropagation();
              e.preventDefault();
              return true;
            }
          }
        }
        node = node.parentElement?.closest<HTMLElement>('[data-layer-id]') ?? null;
      }
      return false;
    };
    if (tryFrom((e.target as HTMLElement).closest<HTMLElement>('[data-layer-id]'))) return;
    // words or a sticker lying on a flap shouldn't stop it opening: look underneath
    for (const under of document.elementsFromPoint(e.clientX, e.clientY)) {
      if (!this.root.contains(under)) continue;
      const el = (under as HTMLElement).closest<HTMLElement>('[data-layer-id]');
      if (el && el.dataset.interactive && tryFrom(el)) return;
    }
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !this.captured.size) {
      // desktop: let the mouse stand in for the gyroscope
      const r = this.root.getBoundingClientRect();
      this.tiltTarget.x = ((e.clientX - r.left) / r.width - 0.5) * 1.2;
      this.tiltTarget.y = ((e.clientY - r.top) / r.height - 0.5) * 1.2;
    }
    this.captured.get(e.pointerId)?.move?.(this.pointer(e));
  };

  private onUp = (e: PointerEvent) => {
    const b = this.captured.get(e.pointerId);
    if (b) {
      this.captured.delete(e.pointerId);
      b.up?.(this.pointer(e));
    }
  };

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.tilt.x += (this.tiltTarget.x - this.tilt.x) * Math.min(1, dt * 6);
    this.tilt.y += (this.tiltTarget.y - this.tilt.y) * Math.min(1, dt * 6);
    // pop-dots, shadows and shine read the tilt from CSS: only touch them when it moved
    if (Math.abs(this.tilt.x - this.cssTilt.x) > 0.004 || Math.abs(this.tilt.y - this.cssTilt.y) > 0.004) {
      this.cssTilt = { ...this.tilt };
      this.root.style.setProperty('--tx', this.tilt.x.toFixed(3));
      this.root.style.setProperty('--ty', this.tilt.y.toFixed(3));
    }
    for (const c of this.channels.values()) c.spring.step(dt);
    for (const h of this.handles.values()) h.state = blank();
    for (const { b } of this.instances) b.frame?.(dt, this);
    if (!this.opened) this.opened = true;
    for (const h of this.handles.values()) this.write(h);
    this.raf = requestAnimationFrame(this.loop);
  };

  private write(h: LayerHandle) {
    const s = h.state;
    const has = s.tx || s.ty || s.tz || s.rot || s.rx || s.ry || s.scale !== 1;
    if (!has && s.opacity === 1 && s.brightness === 1 && !s.glow && !s.lift) {
      if (h.anim.style.transform) {
        h.anim.style.transform = '';
        h.anim.style.opacity = '';
        h.anim.style.filter = '';
      }
      return;
    }
    // page-space offset → the layer's own rotated/scaled frame
    const a = (-h.worldRot * Math.PI) / 180;
    const lx = (s.tx * Math.cos(a) - s.ty * Math.sin(a)) / h.worldScale;
    const ly = (s.tx * Math.sin(a) + s.ty * Math.cos(a)) / h.worldScale;
    h.anim.style.transformOrigin = s.origin;
    h.anim.style.transform =
      `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, ${s.tz.toFixed(1)}px) rotate(${s.rot.toFixed(2)}deg) ` +
      `perspective(1400px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg) scale(${s.scale.toFixed(4)})`;
    h.anim.style.opacity = s.opacity < 1 ? String(Math.max(0, s.opacity)) : '';
    const f: string[] = [];
    if (s.brightness !== 1) f.push(`brightness(${s.brightness.toFixed(3)})`);
    if (s.glow > 0.01) f.push(`drop-shadow(0 0 ${(s.glow * 26).toFixed(1)}px rgba(255, 214, 90, ${Math.min(1, s.glow).toFixed(2)}))`);
    if (s.lift > 0.01) f.push(`drop-shadow(${(s.lift * 10).toFixed(1)}px ${(s.lift * 18).toFixed(1)}px ${(s.lift * 22).toFixed(1)}px rgba(40,25,10,${(0.35 * s.lift).toFixed(2)}))`);
    h.anim.style.filter = f.join(' ');
  }

  // ----- page-level particle overlay -----
  private particles: { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; shape: string; spin: number; r: number }[] = [];
  private particleRaf = 0;

  burst(x: number, y: number, opts: { count?: number; colors?: string[]; shape?: 'star' | 'heart' | 'dot' | 'confetti'; spread?: number } = {}) {
    if (!this.overlay) return;
    const colors = opts.colors ?? ['#ffd36b', '#ff8fab', '#ffffff', '#9ad1d4'];
    const n = opts.count ?? 24;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.spread ?? 420) * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, life: 0, max: 0.9 + Math.random() * 0.7,
        color: colors[i % colors.length], size: 10 + Math.random() * 16, shape: opts.shape ?? 'star',
        spin: (Math.random() - 0.5) * 8, r: Math.random() * 6,
      });
    }
    if (!this.particleRaf) {
      let last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        this.drawParticles(dt);
        this.particleRaf = this.particles.length ? requestAnimationFrame(tick) : 0;
      };
      this.particleRaf = requestAnimationFrame(tick);
    }
  }

  private drawParticles(dt: number) {
    const cv = this.overlay!;
    const ctx = cv.getContext('2d')!;
    const k = cv.width / this.pageW;
    ctx.clearRect(0, 0, cv.width, cv.height);
    this.particles = this.particles.filter((p) => (p.life += dt) < p.max);
    for (const p of this.particles) {
      p.vy += 900 * dt;
      p.vx *= 1 - dt * 1.5;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.spin * dt;
      const fade = 1 - p.life / p.max;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x * k, p.y * k);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      const s = p.size * k;
      ctx.beginPath();
      if (p.shape === 'heart') {
        ctx.moveTo(0, s * 0.3);
        ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.3, -s, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.3, -s, s, -s * 0.4, 0, s * 0.3);
      } else if (p.shape === 'dot') {
        ctx.arc(0, 0, s / 3, 0, Math.PI * 2);
      } else if (p.shape === 'confetti') {
        ctx.rect(-s / 2, -s / 5, s, s / 2.5);
      } else {
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? s * 0.22 : s * 0.5;
          const aa = (i * Math.PI) / 5;
          ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
        }
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}
