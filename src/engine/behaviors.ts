// Attach-anywhere interactive behaviours. Each one is a small controller that the
// runtime calls every frame. They compose: a layer can be a pull-tab AND glow, a
// group can pop up AND react to tilt. New behaviours = one registerBehavior() call.

import type { BehaviorContext, BehaviorInstance, PointerInfo } from './runtime';
import { Spline, Spring, clamp01, smoothstep, type Pt } from './physics';
import { assetUrl } from '../lib/assets';

export type ParamKind = 'number' | 'channel' | 'select' | 'bool' | 'path' | 'audio' | 'color';

export interface ParamSpec {
  key: string;
  label: string;
  kind: ParamKind;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  hint?: string;
}

export interface BehaviorDefinition {
  type: string;
  label: string;
  icon: string;
  description: string;
  params: ParamSpec[];
  defaults: Record<string, unknown>;
  attach(ctx: BehaviorContext): BehaviorInstance;
}

const registry = new Map<string, BehaviorDefinition>();
export const registerBehavior = (d: BehaviorDefinition) => registry.set(d.type, d);
export const getBehavior = (t: string) => registry.get(t);
export const listBehaviors = () => [...registry.values()];

const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

// ---------------------------------------------------------------------------
// PULL-TAB: drag the layer along an axis or a drawn path; drives a channel.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'pull',
  label: 'Pull-tab / string',
  icon: '⇣',
  description: 'Drag this along a direction to drive a channel from 0 to 1. Other layers can follow the channel.',
  params: [
    { key: 'channel', label: 'Channel', kind: 'channel' },
    { key: 'direction', label: 'Pull direction', kind: 'select', options: ['down', 'up', 'left', 'right'].map((v) => ({ value: v, label: v })) },
    { key: 'distance', label: 'Pull distance', kind: 'number', min: 40, max: 1500, step: 10 },
    { key: 'springBack', label: 'Springs back when released', kind: 'bool' },
    { key: 'latch', label: 'Stays done once fully pulled', kind: 'bool' },
    { key: 'stretch', label: 'Elastic string look', kind: 'bool' },
  ],
  defaults: { channel: 'pull', direction: 'down', distance: 300, springBack: true, latch: false, stretch: true },
  attach({ rt, h, params }) {
    const ch = rt.channel(str(params.channel, 'pull'));
    const dir = str(params.direction, 'down');
    const dist = num(params.distance, 300);
    const [ax, ay] = dir === 'down' ? [0, 1] : dir === 'up' ? [0, -1] : dir === 'left' ? [-1, 0] : [1, 0];
    let start: { x: number; y: number; v0: number } | null = null;
    let latched = false;
    return {
      interactive: true,
      down(p) {
        if (latched) {
          rt.burst(h.cx, h.cy, { count: 10, shape: 'dot' });
          return true;
        }
        start = { x: p.x, y: p.y, v0: ch.raw };
        return true;
      },
      move(p) {
        if (!start) return;
        const d = (p.x - start.x) * ax + (p.y - start.y) * ay;
        // rubber band beyond the end
        let v = start.v0 + d / dist;
        if (v > 1) v = 1 + (v - 1) * 0.15;
        if (v < 0) v = v * 0.15;
        ch.set(v, true);
      },
      up() {
        if (!start) return;
        start = null;
        if (ch.raw >= 0.97 && bool(params.latch, false)) {
          latched = true;
          ch.set(1);
          return;
        }
        if (bool(params.springBack, true)) ch.set(0);
        else ch.set(clamp01(ch.raw));
      },
      frame() {
        const v = ch.value;
        h.state.tx += ax * v * dist;
        h.state.ty += ay * v * dist;
        if (bool(params.stretch, true)) {
          // a little elastic stretch while moving
          const speed = Math.min(1, Math.abs(ch.spring.velocity) * 0.3);
          if (ay) h.state.scale *= 1 + speed * 0.06;
        }
      },
    };
  },
});

// ---------------------------------------------------------------------------
// FOLLOW PATH: the layer travels along a drawn spline as a channel goes 0 → 1.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'path',
  label: 'Follow a path',
  icon: '〰',
  description: 'Moves along a path you draw as the channel goes from 0 to 1 (e.g. a character climbing a tree).',
  params: [
    { key: 'channel', label: 'Driven by channel', kind: 'channel' },
    { key: 'points', label: 'Path', kind: 'path', hint: 'Tap “Draw path” then tap points on the page.' },
    { key: 'orient', label: 'Turn to face the path', kind: 'bool' },
    { key: 'hop', label: 'Little hops while moving', kind: 'number', min: 0, max: 40 },
  ],
  defaults: { channel: 'pull', points: [], orient: false, hop: 10 },
  attach({ rt, h, params }) {
    const pts = (params.points as Pt[]) ?? [];
    const spline = new Spline(pts.length ? pts : [[h.cx, h.cy]]);
    const ch = rt.channel(str(params.channel, 'pull'));
    const hop = num(params.hop, 10);
    return {
      frame() {
        if (pts.length < 2) return;
        const v = clamp01(ch.value);
        const p = spline.at(v);
        const p0 = spline.at(0);
        h.state.tx += p.x - p0.x;
        h.state.ty += p.y - p0.y;
        // climb/hop rhythm proportional to distance travelled
        if (hop) {
          const phase = v * spline.length / 60;
          const moving = Math.min(1, Math.abs(ch.spring.velocity) * 2);
          h.state.ty -= Math.abs(Math.sin(phase * Math.PI)) * hop * moving;
          h.state.rot += Math.sin(phase * Math.PI) * 6 * moving;
        }
        if (bool(params.orient, false)) h.state.rot += p.angle - spline.at(0).angle;
      },
    };
  },
});

// ---------------------------------------------------------------------------
// APPEAR: fades / pops / glows when a channel enters a range.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'appear',
  label: 'Appear on channel',
  icon: '✦',
  description: 'Shows, pops, grows or glows when a channel passes a threshold — e.g. a star lighting up at the top.',
  params: [
    { key: 'channel', label: 'Channel', kind: 'channel' },
    { key: 'from', label: 'Start at', kind: 'number', min: 0, max: 1, step: 0.01 },
    { key: 'to', label: 'Fully shown at', kind: 'number', min: 0, max: 1, step: 0.01 },
    {
      key: 'effect', label: 'Effect', kind: 'select',
      options: [{ value: 'pop', label: 'Pop in (springy)' }, { value: 'fade', label: 'Fade in' }, { value: 'grow', label: 'Grow' }, { value: 'glow', label: 'Glow' }, { value: 'drop', label: 'Drop into place' }],
    },
    { key: 'sparkle', label: 'Sparkle burst when complete', kind: 'bool' },
    { key: 'reverse', label: 'Disappear instead', kind: 'bool' },
  ],
  defaults: { channel: 'pull', from: 0.85, to: 1, effect: 'pop', sparkle: true, reverse: false },
  attach({ rt, h, params }) {
    const ch = rt.channel(str(params.channel, 'pull'));
    const from = num(params.from, 0.85), to = num(params.to, 1);
    const effect = str(params.effect, 'pop');
    const s = new Spring(0, 220, 14);
    let fired = false;
    return {
      frame(dt) {
        const v0 = smoothstep(from, to, ch.value);
        const v = bool(params.reverse, false) ? 1 - v0 : v0;
        s.target = v;
        s.step(dt);
        const k = s.value;
        if (effect === 'pop') {
          h.state.scale *= Math.max(0, k);
          h.state.opacity *= clamp01(k * 3);
        } else if (effect === 'fade') {
          h.state.opacity *= clamp01(v);
        } else if (effect === 'grow') {
          h.state.scale *= 0.2 + 0.8 * clamp01(v);
          h.state.opacity *= clamp01(v * 4);
        } else if (effect === 'drop') {
          h.state.ty -= (1 - k) * 200;
          h.state.opacity *= clamp01(v * 3);
        }
        if (effect === 'glow' || (effect === 'pop' && v > 0.99)) {
          h.state.glow = Math.max(h.state.glow, v * (0.75 + 0.25 * Math.sin(rt.time * 4)));
          h.state.brightness *= 1 + v * 0.15;
        }
        if (v > 0.99 && !fired) {
          fired = true;
          if (bool(params.sparkle, true)) rt.burst(h.cx, h.cy, { count: 30, shape: 'star' });
        } else if (v < 0.5) fired = false;
      },
    };
  },
});

// ---------------------------------------------------------------------------
// SPIN with a channel (a wheel, a clock hand, a flower opening).
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'spin',
  label: 'Rotate with channel',
  icon: '↻',
  description: 'Rotates as a channel changes.',
  params: [
    { key: 'channel', label: 'Channel', kind: 'channel' },
    { key: 'degrees', label: 'Degrees at 1', kind: 'number', min: -1080, max: 1080, step: 5 },
  ],
  defaults: { channel: 'pull', degrees: 360 },
  attach({ rt, h, params }) {
    const ch = rt.channel(str(params.channel, 'pull'));
    return { frame() { h.state.rot += ch.value * num(params.degrees, 360); } };
  },
});

// ---------------------------------------------------------------------------
// FLAP: a hinged paper flap / card / envelope lid. Tap to toggle, drag to scrub.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'flap',
  label: 'Hinged flap',
  icon: '⌐',
  description: 'Opens on a hinge in 3D like a paper flap or envelope lid. Tap to open/close, or drag it.',
  params: [
    { key: 'hinge', label: 'Hinge side', kind: 'select', options: ['top', 'left', 'right', 'bottom'].map((v) => ({ value: v, label: v })) },
    { key: 'angle', label: 'Open angle', kind: 'number', min: 30, max: 180, step: 5 },
    { key: 'channel', label: 'Also drive channel', kind: 'channel' },
    { key: 'backColor', label: 'Back of the paper', kind: 'color' },
  ],
  defaults: { hinge: 'left', angle: 160, channel: '', backColor: '#f3e9d7' },
  attach({ rt, h, params }) {
    const hinge = str(params.hinge, 'left');
    const maxA = num(params.angle, 160);
    const s = new Spring(0, 120, 16);
    const ch = str(params.channel, '') ? rt.channel(str(params.channel, '')) : null;
    let drag: { x: number; y: number; v0: number; moved: boolean } | null = null;
    const size = hinge === 'left' || hinge === 'right' ? h.layer.w * h.worldScale : h.layer.h * h.worldScale;
    const sign = hinge === 'left' || hinge === 'top' ? 1 : -1;
    // Paper has two sides: hide the front when it faces away and show a plain back.
    const front = h.anim.firstElementChild as HTMLElement | null;
    if (front) front.style.backfaceVisibility = 'hidden';
    const back = document.createElement('div');
    const flipAxis = hinge === 'left' || hinge === 'right' ? 'rotateY(180deg)' : 'rotateX(180deg)';
    Object.assign(back.style, {
      position: 'absolute', inset: '0', borderRadius: '10px', backfaceVisibility: 'hidden', transform: flipAxis,
      background: str(params.backColor, '#f3e9d7'),
      boxShadow: 'inset 0 0 30px rgba(120,90,50,.25)',
    });
    h.anim.appendChild(back);
    return {
      destroy() { back.remove(); if (front) front.style.backfaceVisibility = ''; },
      interactive: true,
      down(p) {
        drag = { x: p.x, y: p.y, v0: s.target, moved: false };
        return true;
      },
      move(p) {
        if (!drag) return;
        const d = hinge === 'left' || hinge === 'right' ? (p.x - drag.x) * -sign : (p.y - drag.y) * -sign;
        if (Math.abs(d) > 6) drag.moved = true;
        s.target = clamp01(drag.v0 + d / (size * 1.2));
        s.value = s.target;
      },
      up() {
        if (!drag) return;
        s.target = drag.moved ? (s.target > 0.4 ? 1 : 0) : s.target > 0.5 ? 0 : 1;
        drag = null;
      },
      frame(dt) {
        s.step(dt);
        const a = s.value * maxA;
        const st = h.state;
        if (hinge === 'left') { st.origin = '0% 50%'; st.ry -= a; }
        if (hinge === 'right') { st.origin = '100% 50%'; st.ry += a; }
        if (hinge === 'top') { st.origin = '50% 0%'; st.rx += a; }
        if (hinge === 'bottom') { st.origin = '50% 100%'; st.rx -= a; }
        // shade the paper directly (a filter on the animated node would flatten the 3D)
        const shade = 1 - Math.sin((a * Math.PI) / 180) * 0.25;
        if (front) front.style.filter = shade < 0.999 ? `brightness(${shade.toFixed(3)})` : '';
        back.style.filter = `brightness(${(0.8 + 0.2 * (a / 180)).toFixed(3)})`;
        st.tz += Math.sin((a * Math.PI) / 180) * 30;
        ch?.set(s.value, true);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// POP-UP: a group (or single layer) unfolds out of the page in 2.5D.
// Children rise from flat in a staggered spring, with depth & tilt parallax.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'popup',
  label: '2.5D pop-up',
  icon: '❀',
  description: 'Unfolds out of the page with depth when the page opens or when tapped. Works best on a group (each child becomes a layer of depth).',
  params: [
    { key: 'trigger', label: 'Unfolds', kind: 'select', options: [{ value: 'open', label: 'when the page opens' }, { value: 'tap', label: 'when tapped' }] },
    { key: 'depth', label: 'Depth', kind: 'number', min: 0, max: 200 },
    { key: 'stagger', label: 'Stagger (s)', kind: 'number', min: 0, max: 0.5, step: 0.01 },
    { key: 'tilt', label: 'Reacts to tilting the tablet', kind: 'bool' },
  ],
  defaults: { trigger: 'open', depth: 70, stagger: 0.12, tilt: true },
  attach({ rt, h, params }) {
    const kids = h.layer.kind === 'group'
      ? h.layer.children.map((c) => rt.handles.get(c.id)).filter((x): x is NonNullable<typeof x> => !!x)
      : [h];
    const springs = kids.map(() => new Spring(0, 90, 11));
    const depth = num(params.depth, 70);
    const stagger = num(params.stagger, 0.12);
    let openAt = str(params.trigger, 'open') === 'open' ? 0.25 : Infinity;
    let open = false;
    let clock = 0;
    return {
      interactive: true,
      down() {
        if (!open && openAt === Infinity) openAt = clock;
        else if (open) {
          // tap again: fold flat, then spring back up
          open = false;
          springs.forEach((s) => (s.target = 0));
          openAt = clock + 0.7;
        }
        return true;
      },
      frame(dt) {
        clock += dt;
        if (clock >= openAt && !open) {
          open = true;
          springs.forEach((s, i) => setTimeout(() => (s.target = 1), i * stagger * 1000));
        }
        const tilt = bool(params.tilt, true) ? rt.tilt : { x: 0, y: 0 };
        kids.forEach((k, i) => {
          const s = springs[i];
          s.step(dt);
          const v = s.value;
          const layerDepth = (i + 1) / kids.length;
          const st = k.state;
          st.origin = '50% 100%';
          st.rx += (1 - v) * 88;                      // lies flat when folded
          st.tz += v * depth * layerDepth;
          st.tx += tilt.x * 18 * layerDepth * v;       // parallax
          st.ty += tilt.y * 12 * layerDepth * v;
          st.ry += tilt.x * 8 * v;
          st.brightness *= 0.75 + 0.25 * v;
          st.lift = Math.max(st.lift, v * 0.5 * layerDepth);
        });
        // whole piece breathes slightly in the light
        h.state.rot += Math.sin(clock * 1.3) * 0.4 * (open ? 1 : 0);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// PARALLAX: depth that reacts to tilting the tablet.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'parallax',
  label: 'Tilt parallax',
  icon: '◫',
  description: 'Shifts with the tablet’s gyroscope, as if it floats above or sinks below the page.',
  params: [{ key: 'depth', label: 'Depth (− below, + above)', kind: 'number', min: -1, max: 1, step: 0.05 }],
  defaults: { depth: 0.5 },
  attach({ rt, h, params }) {
    const d = num(params.depth, 0.5);
    return {
      frame() {
        h.state.tx += rt.tilt.x * 40 * d;
        h.state.ty += rt.tilt.y * 30 * d;
        if (d > 0) h.state.lift = Math.max(h.state.lift, d * 0.6);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// AMBIENT motion: float, sway, pulse, spin, flicker.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'ambient',
  label: 'Ambient motion',
  icon: '∿',
  description: 'Keeps gently moving on its own.',
  params: [
    { key: 'kind', label: 'Motion', kind: 'select', options: ['float', 'sway', 'pulse', 'spin', 'flicker', 'swim'].map((v) => ({ value: v, label: v })) },
    { key: 'speed', label: 'Speed', kind: 'number', min: 0.1, max: 4, step: 0.1 },
    { key: 'amount', label: 'Amount', kind: 'number', min: 0, max: 60 },
  ],
  defaults: { kind: 'float', speed: 1, amount: 12 },
  attach({ rt, h, params }) {
    const kind = str(params.kind, 'float');
    const sp = num(params.speed, 1), am = num(params.amount, 12);
    const ph = Math.random() * 10;
    return {
      frame() {
        const t = rt.time * sp + ph;
        const st = h.state;
        if (kind === 'float') { st.ty += Math.sin(t * 1.6) * am; st.rot += Math.sin(t * 0.9) * am * 0.12; }
        if (kind === 'sway') { st.origin = '50% 100%'; st.rot += Math.sin(t * 1.4) * am * 0.5; }
        if (kind === 'pulse') st.scale *= 1 + Math.sin(t * 3) * am * 0.004;
        if (kind === 'spin') st.rot += t * am * 6;
        if (kind === 'flicker') { st.glow = Math.max(st.glow, 0.45 + 0.35 * Math.sin(t * 7) * Math.sin(t * 2.3)); st.opacity *= 0.85 + 0.15 * Math.sin(t * 9); }
        if (kind === 'swim') { st.tx += Math.sin(t * 0.7) * am * 3; st.ty += Math.sin(t * 1.9) * am * 0.4; }
      },
    };
  },
});

// ---------------------------------------------------------------------------
// TAP BURST: confetti / hearts / sparkles on tap.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'burst',
  label: 'Tap for confetti',
  icon: '✺',
  description: 'Tapping it bursts hearts, stars or confetti and gives a little bounce.',
  params: [{ key: 'shape', label: 'Particles', kind: 'select', options: ['heart', 'star', 'confetti', 'dot'].map((v) => ({ value: v, label: v })) }],
  defaults: { shape: 'heart' },
  attach({ rt, h, params }) {
    const s = new Spring(1, 400, 12);
    return {
      interactive: true,
      down(p) {
        rt.burst(p.x, p.y, { shape: str(params.shape, 'heart') as 'heart', colors: ['#ff8fab', '#ffc2d1', '#e2508c', '#fff'] });
        s.value = 0.85;
        return true;
      },
      frame(dt) { s.step(dt); h.state.scale *= s.value; },
    };
  },
});

// ---------------------------------------------------------------------------
// PEEL: lift a sticker off the page, carry it, and press it down somewhere new.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'peel',
  label: 'Peelable sticker',
  icon: '⤤',
  description: 'In reading mode you can peel it up, move it and stick it down again.',
  params: [],
  defaults: {},
  attach({ h }) {
    const lift = new Spring(0, 260, 20);
    const off = { x: 0, y: 0 };
    let drag: { x: number; y: number; ox: number; oy: number } | null = null;
    return {
      interactive: true,
      down(p: PointerInfo) {
        drag = { x: p.x, y: p.y, ox: off.x, oy: off.y };
        lift.target = 1;
        return true;
      },
      move(p) {
        if (!drag) return;
        off.x = drag.ox + p.x - drag.x;
        off.y = drag.oy + p.y - drag.y;
      },
      up() {
        drag = null;
        lift.target = 0;
      },
      frame(dt) {
        lift.step(dt);
        const v = lift.value;
        h.state.tx += off.x;
        h.state.ty += off.y;
        h.state.scale *= 1 + v * 0.07;
        h.state.rx += v * 14;           // corner curling up
        h.state.ry -= v * 10;
        h.state.origin = '100% 100%';
        h.state.lift = Math.max(h.state.lift, v);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// SCRATCH-OFF: a foil layer you rub away with a finger to reveal what's beneath.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'scratch',
  label: 'Scratch-off foil',
  icon: '▦',
  description: 'Covers this layer with foil you scratch away with your finger.',
  params: [
    { key: 'foil', label: 'Foil', kind: 'select', options: ['silver', 'gold', 'holo', 'pink'].map((v) => ({ value: v, label: v })) },
    { key: 'brush', label: 'Finger size', kind: 'number', min: 10, max: 120 },
    { key: 'label', label: 'Show “scratch me”', kind: 'bool' },
  ],
  defaults: { foil: 'silver', brush: 44, label: true },
  attach({ rt, h, params }) {
    const cv = document.createElement('canvas');
    const W = Math.max(16, Math.round(h.layer.w / 2)), H = Math.max(16, Math.round(h.layer.h / 2));
    cv.width = W;
    cv.height = H;
    Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', borderRadius: '6px', touchAction: 'none' });
    const ctx = cv.getContext('2d')!;
    const foil = str(params.foil, 'silver');
    const stops: Record<string, string[]> = {
      silver: ['#d9dde2', '#a7adb6', '#eef0f3', '#9aa1aa', '#d5d9de'],
      gold: ['#f6dc8c', '#c9a227', '#fff1b8', '#b8901f', '#f2d27a'],
      holo: ['#c7f0ff', '#f6c7ff', '#fff6c7', '#c7ffd8', '#d4c7ff'],
      pink: ['#ffd1dc', '#f497b1', '#ffe4ec', '#e87d9b', '#ffc8d6'],
    };
    const g = ctx.createLinearGradient(0, 0, W, H);
    stops[foil].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.04; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.35})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }
    if (bool(params.label, true)) {
      ctx.fillStyle = 'rgba(70,60,60,.55)';
      ctx.font = `${Math.round(Math.min(W / 7, H / 3))}px Caveat, cursive`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('scratch me ✦', W / 2, H / 2);
    }
    h.anim.appendChild(cv);
    const brush = num(params.brush, 44) / 2;
    let last: { x: number; y: number } | null = null;
    const toLocal = (p: PointerInfo) => {
      const a = (-h.worldRot * Math.PI) / 180;
      const dx = p.x - h.cx, dy = p.y - h.cy;
      const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / h.worldScale + h.layer.w / 2;
      const ly = (dx * Math.sin(a) + dy * Math.cos(a)) / h.worldScale + h.layer.h / 2;
      return { x: lx / 2, y: ly / 2 };
    };
    const scratch = (p: PointerInfo) => {
      const q = toLocal(p);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineWidth = brush;
      ctx.beginPath();
      ctx.moveTo(last?.x ?? q.x, last?.y ?? q.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      last = q;
    };
    let strokes = 0;
    return {
      interactive: true,
      down(p) { last = null; scratch(p); return true; },
      move(p) {
        scratch(p);
        if (++strokes % 40 === 0) {
          // once mostly revealed, let the remaining flakes fall away
          const d = ctx.getImageData(0, 0, W, H).data;
          let left = 0;
          for (let i = 3; i < d.length; i += 16) if (d[i] > 0) left++;
          if (left / (d.length / 16) < 0.25) {
            cv.style.transition = 'opacity .6s';
            cv.style.opacity = '0';
            rt.burst(h.cx, h.cy, { count: 20, shape: 'dot', colors: stops[foil] });
          }
        }
      },
      up() { last = null; },
      destroy() { cv.remove(); },
    };
  },
});

// ---------------------------------------------------------------------------
// SOUND: tap to play a voice memo or music snippet.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'sound',
  label: 'Voice memo / music',
  icon: '♪',
  description: 'Tap to play an audio clip you recorded or imported. It wiggles while playing.',
  params: [{ key: 'assetId', label: 'Audio', kind: 'audio' }],
  defaults: { assetId: '' },
  attach({ rt, h, params }) {
    let audio: HTMLAudioElement | null = null;
    let playing = false;
    return {
      interactive: true,
      down() {
        const id = str(params.assetId, '');
        if (!id) return true;
        void (async () => {
          if (!audio) {
            const url = await assetUrl(id);
            if (!url) return;
            audio = new Audio(url);
            audio.onended = () => (playing = false);
          }
          if (playing) { audio.pause(); playing = false; }
          else { audio.currentTime = 0; await audio.play(); playing = true; }
        })();
        return true;
      },
      frame() {
        if (playing) {
          h.state.rot += Math.sin(rt.time * 14) * 3;
          h.state.scale *= 1.03 + Math.sin(rt.time * 9) * 0.02;
        }
      },
      destroy() { audio?.pause(); },
    };
  },
});

// ---------------------------------------------------------------------------
// TILT SLIDE: physical "shaker" items that slide/roll with gravity when tilting.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'shaker',
  label: 'Shaker / gravity',
  icon: '◎',
  description: 'Slides and rolls with gravity as you tilt the tablet, inside a small range — like shaker-card confetti.',
  params: [{ key: 'range', label: 'Range', kind: 'number', min: 10, max: 400 }],
  defaults: { range: 80 },
  attach({ rt, h, params }) {
    const r = num(params.range, 80);
    const x = new Spring(0, 30, 3), y = new Spring(0, 30, 3);
    return {
      frame(dt) {
        x.target = rt.tilt.x * r;
        y.target = rt.tilt.y * r;
        x.step(dt);
        y.step(dt);
        h.state.tx += x.value;
        h.state.ty += y.value;
        h.state.rot += x.value * 0.8;
      },
    };
  },
});
