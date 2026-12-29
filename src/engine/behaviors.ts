// Attach-anywhere interactive behaviours. Each one is a small controller that the
// runtime calls every frame. They compose: a layer can be a pull-tab AND glow, a
// group can pop up AND react to tilt. New behaviours = one registerBehavior() call.

import type { BehaviorContext, BehaviorInstance, PointerInfo } from './runtime';
import { Spline, Spring, clamp01, smoothstep, type Pt } from './physics';
import { assetUrl } from '../lib/assets';

export type ParamKind = 'number' | 'channel' | 'select' | 'bool' | 'path' | 'audio' | 'color' | 'image' | 'text';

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
  label: 'Çekme şeridi / ip',
  icon: '⇣',
  description: 'Bir yöne sürükledikçe bir kanalı 0’dan 1’e götürür. Diğer katmanlar bu kanalı izleyebilir.',
  params: [
    { key: 'channel', label: 'Kanal', kind: 'channel' },
    { key: 'direction', label: 'Çekme yönü', kind: 'select', options: [{ value: 'down', label: 'aşağı' }, { value: 'up', label: 'yukarı' }, { value: 'left', label: 'sola' }, { value: 'right', label: 'sağa' }] },
    { key: 'distance', label: 'Çekme mesafesi', kind: 'number', min: 40, max: 1500, step: 10 },
    { key: 'springBack', label: 'Bırakınca geri yaylanır', kind: 'bool' },
    { key: 'latch', label: 'Sonuna kadar çekilince öyle kalır', kind: 'bool' },
    { key: 'stretch', label: 'Esnek ip görünümü', kind: 'bool' },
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
  label: 'Yolu izle',
  icon: '〰',
  description: 'Kanal 0’dan 1’e giderken çizdiğin yol boyunca ilerler (ör. ağaca tırmanan bir karakter).',
  params: [
    { key: 'channel', label: 'Süren kanal', kind: 'channel' },
    { key: 'points', label: 'Yol', kind: 'path', hint: '“Yol çiz”e dokun, sonra sayfada noktalara dokun.' },
    { key: 'orient', label: 'Yola doğru dön', kind: 'bool' },
    { key: 'hop', label: 'Giderken küçük zıplamalar', kind: 'number', min: 0, max: 40 },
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
  label: 'Kanalla belir',
  icon: '✦',
  description: 'Bir kanal eşiği geçince belirir, fırlar, büyür ya da parlar; ör. tepede yanan bir yıldız.',
  params: [
    { key: 'channel', label: 'Kanal', kind: 'channel' },
    { key: 'from', label: 'Başlangıç', kind: 'number', min: 0, max: 1, step: 0.01 },
    { key: 'to', label: 'Tamamen göründüğü an', kind: 'number', min: 0, max: 1, step: 0.01 },
    {
      key: 'effect', label: 'Efekt', kind: 'select',
      options: [{ value: 'pop', label: 'Fırla (yaylı)' }, { value: 'fade', label: 'Yavaşça belir' }, { value: 'grow', label: 'Büyü' }, { value: 'glow', label: 'Parla' }, { value: 'drop', label: 'Yerine düş' }],
    },
    { key: 'sparkle', label: 'Bitince ışıltı patlaması', kind: 'bool' },
    { key: 'reverse', label: 'Tersine: kaybol', kind: 'bool' },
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
  label: 'Kanalla dön',
  icon: '↻',
  description: 'Kanal değiştikçe döner.',
  params: [
    { key: 'channel', label: 'Kanal', kind: 'channel' },
    { key: 'degrees', label: '1’deki açı', kind: 'number', min: -1080, max: 1080, step: 5 },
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
  label: 'Menteşeli kapak',
  icon: '⌐',
  description: 'Kağıt kapak ya da zarf kapağı gibi menteşesinden 3D açılır. Açıp kapamak için dokun ya da sürükle.',
  params: [
    { key: 'hinge', label: 'Menteşe tarafı', kind: 'select', options: [{ value: 'top', label: 'üst' }, { value: 'left', label: 'sol' }, { value: 'right', label: 'sağ' }, { value: 'bottom', label: 'alt' }] },
    { key: 'angle', label: 'Açılma açısı', kind: 'number', min: 30, max: 180, step: 5 },
    { key: 'channel', label: 'Kanalı da sür', kind: 'channel' },
    { key: 'backColor', label: 'Kağıdın arkası', kind: 'color' },
    { key: 'backImage', label: 'Arkadaki resim', kind: 'image' },
    { key: 'thickness', label: 'Kalınlık', kind: 'number', min: 0, max: 8, step: 0.5 },
  ],
  defaults: { hinge: 'left', angle: 160, channel: '', backColor: '#f3e9d7', backImage: '', thickness: 2 },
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
    const back = document.createElement('div');
    const flipAxis = hinge === 'left' || hinge === 'right' ? 'rotateY(180deg)' : 'rotateX(180deg)';
    Object.assign(back.style, {
      position: 'absolute', inset: '0', borderRadius: '10px', transform: flipAxis, visibility: 'hidden',
      background: str(params.backColor, '#f3e9d7'),
      boxShadow: 'inset 0 0 30px rgba(120,90,50,.25)',
    });
    h.anim.appendChild(back);
    // a picture on the back (two-sided content)
    const backImg = str(params.backImage, '');
    if (backImg) {
      void assetUrl(backImg).then((u) => {
        if (u) Object.assign(back.style, { backgroundImage: `url("${u}")`, backgroundSize: 'cover', backgroundPosition: 'center' });
      });
    }
    // the free edge of the card shows its thickness while it swings
    const T = num(params.thickness, 2) / Math.max(0.2, h.worldScale);
    const edge = document.createElement('div');
    const vertical = hinge === 'left' || hinge === 'right';
    const far = hinge === 'left' ? { right: '0', top: '0', width: `${T}px`, height: '100%', transformOrigin: '100% 50%', transform: 'rotateY(-90deg)' }
      : hinge === 'right' ? { left: '0', top: '0', width: `${T}px`, height: '100%', transformOrigin: '0% 50%', transform: 'rotateY(90deg)' }
        : hinge === 'top' ? { left: '0', bottom: '0', width: '100%', height: `${T}px`, transformOrigin: '50% 100%', transform: 'rotateX(90deg)' }
          : { left: '0', top: '0', width: '100%', height: `${T}px`, transformOrigin: '50% 0%', transform: 'rotateX(-90deg)' };
    Object.assign(edge.style, { position: 'absolute', background: `linear-gradient(${vertical ? '90deg' : '0deg'}, #d9ccb4, #f4ecdc, #cdbfa4)`, ...far });
    if (T > 0) h.anim.appendChild(edge);
    return {
      destroy() { back.remove(); edge.remove(); if (front) front.style.visibility = ''; },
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
        // which side faces us (set by hand too: backface-visibility is unreliable on filtered paper)
        const facing = a < 90;
        if (front) front.style.visibility = facing ? '' : 'hidden';
        back.style.visibility = facing ? 'hidden' : 'visible';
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
  description: 'Sayfa açılınca ya da dokununca derinlikle sayfadan açılır. En iyi bir grupta çalışır (her alt katman bir derinlik katmanı olur).',
  params: [
    { key: 'trigger', label: 'Açılır', kind: 'select', options: [{ value: 'open', label: 'sayfa açılınca' }, { value: 'tap', label: 'dokununca' }] },
    { key: 'depth', label: 'Derinlik', kind: 'number', min: 0, max: 200 },
    { key: 'stagger', label: 'Gecikme aralığı (sn)', kind: 'number', min: 0, max: 0.5, step: 0.01 },
    { key: 'tilt', label: 'Tablet eğilince tepki verir', kind: 'bool' },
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
  label: 'Eğim paralaksı',
  icon: '◫',
  description: 'Tabletin jiroskopuyla kayar; sanki sayfanın üstünde yüzüyor ya da içine gömülüyor.',
  params: [{ key: 'depth', label: 'Derinlik (− altında, + üstünde)', kind: 'number', min: -1, max: 1, step: 0.05 }],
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
  label: 'Kendiliğinden hareket',
  icon: '∿',
  description: 'Kendi kendine hafifçe hareket eder.',
  params: [
    { key: 'kind', label: 'Hareket', kind: 'select', options: [{ value: 'float', label: 'süzül' }, { value: 'sway', label: 'salın' }, { value: 'pulse', label: 'nabız' }, { value: 'spin', label: 'dön' }, { value: 'flicker', label: 'titreş' }, { value: 'swim', label: 'yüz' }] },
    { key: 'speed', label: 'Hız', kind: 'number', min: 0.1, max: 4, step: 0.1 },
    { key: 'amount', label: 'Miktar', kind: 'number', min: 0, max: 60 },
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
  label: 'Dokun, konfeti',
  icon: '✺',
  description: 'Dokununca kalp, yıldız ya da konfeti saçar ve hafifçe zıplar.',
  params: [{ key: 'shape', label: 'Parçacık', kind: 'select', options: [{ value: 'heart', label: 'kalp' }, { value: 'star', label: 'yıldız' }, { value: 'confetti', label: 'konfeti' }, { value: 'dot', label: 'nokta' }] }],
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
  label: 'Soyulabilir sticker',
  icon: '⤤',
  description: 'Okuma modunda kaldırıp taşıyabilir ve yeniden yapıştırabilirsin.',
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
  label: 'Kazı kazan folyo',
  icon: '▦',
  description: 'Bu katmanı parmağınla kazıdığın bir folyoyla örter.',
  params: [
    { key: 'foil', label: 'Folyo', kind: 'select', options: [{ value: 'silver', label: 'gümüş' }, { value: 'gold', label: 'altın' }, { value: 'holo', label: 'hologram' }, { value: 'pink', label: 'pembe' }] },
    { key: 'brush', label: 'Parmak boyu', kind: 'number', min: 10, max: 120 },
    { key: 'label', label: '“kazı beni” yazsın', kind: 'bool' },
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
      ctx.fillText('kazı beni ✦', W / 2, H / 2);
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
  label: 'Ses notu / müzik',
  icon: '♪',
  description: 'Kaydettiğin ya da içe aktardığın sesi çalmak için dokun. Çalarken kıpırdar.',
  params: [{ key: 'assetId', label: 'Ses', kind: 'audio' }],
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
  label: 'Çalkalama / yerçekimi',
  icon: '◎',
  description: 'Tableti eğdikçe küçük bir alanda kayar ve yuvarlanır; shaker kart konfetisi gibi.',
  params: [{ key: 'range', label: 'Alan', kind: 'number', min: 10, max: 400 }],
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

// ---------------------------------------------------------------------------
// FLIP: a two-sided card that turns over about its middle when tapped (a postcard).
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'flip',
  label: 'Çevrilen kart',
  icon: '⟲',
  description: 'Dokununca ortasından döner ve arkasını gösterir; kartpostal gibi. Arkasına resim ya da birkaç satır yazabilirsin.',
  params: [
    { key: 'axis', label: 'Dönüş', kind: 'select', options: [{ value: 'y', label: 'sağa-sola' }, { value: 'x', label: 'yukarı-aşağı' }] },
    { key: 'style', label: 'Arka yüz', kind: 'select', options: [{ value: 'postcard', label: 'kartpostal' }, { value: 'plain', label: 'düz kağıt' }] },
    { key: 'backText', label: 'Arkadaki yazı', kind: 'text' },
    { key: 'backColor', label: 'Arka yüzün rengi', kind: 'color' },
    { key: 'backImage', label: 'Arkadaki resim', kind: 'image' },
  ],
  defaults: { axis: 'y', style: 'postcard', backText: 'sevgilerimle…', backColor: '#f6f1e7', backImage: '' },
  attach({ h, params }) {
    const axis = str(params.axis, 'y');
    const s = new Spring(0, 90, 13);
    const front = h.anim.firstElementChild as HTMLElement | null;
    const back = document.createElement('div');
    const turn = axis === 'x' ? 'rotateX(180deg)' : 'rotateY(180deg)';
    Object.assign(back.style, {
      position: 'absolute', inset: '0', borderRadius: '4px', transform: turn, overflow: 'hidden',
      background: str(params.backColor, '#f6f1e7'), boxShadow: 'inset 0 0 0 1px rgba(80,60,40,.12), inset 0 0 24px rgba(120,90,50,.12)',
      display: 'grid', gridTemplateColumns: '1fr', boxSizing: 'border-box', padding: '7%',
    });
    const W = h.layer.w, H = h.layer.h;
    const text = str(params.backText, '');
    const postcard = str(params.style, 'postcard') === 'postcard';
    const note = document.createElement('div');
    Object.assign(note.style, {
      font: `600 ${Math.max(18, Math.round(Math.min(W, H) * 0.075))}px Caveat, cursive`, color: '#3b2f28', whiteSpace: 'pre-line',
      lineHeight: '1.25', alignSelf: postcard ? 'center' : 'center', textAlign: postcard ? 'left' : 'center',
      width: postcard ? '54%' : '100%',
    });
    note.textContent = text;
    back.appendChild(note);
    if (postcard) {
      // a postcard back: a dividing line, lines for the address and a box for the stamp
      const deco = document.createElement('div');
      deco.innerHTML = `<svg viewBox="0 0 100 64" preserveAspectRatio="none" width="100%" height="100%" style="position:absolute;inset:0">
        <line x1="58" y1="10" x2="58" y2="56" stroke="#8a7a6a" stroke-width=".35"/>
        <g stroke="#8a7a6a" stroke-width=".3"><line x1="63" y1="34" x2="93" y2="34"/><line x1="63" y1="42" x2="93" y2="42"/><line x1="63" y1="50" x2="93" y2="50"/></g>
        <rect x="80" y="7" width="13" height="16" fill="none" stroke="#a08f7e" stroke-width=".35" stroke-dasharray="1 .8"/></svg>`;
      Object.assign(deco.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
      back.appendChild(deco);
    }
    const img = str(params.backImage, '');
    if (img) {
      void assetUrl(img).then((u) => {
        if (!u) return;
        Object.assign(back.style, { backgroundImage: `url("${u}")`, backgroundSize: 'cover', backgroundPosition: 'center' });
        note.style.textShadow = '0 1px 2px rgba(255,255,255,.8)';
      });
    }
    back.style.visibility = 'hidden';
    h.anim.appendChild(back);
    let drag: { x: number; y: number; v0: number; moved: boolean } | null = null;
    const size = (axis === 'x' ? H : W) * h.worldScale;
    return {
      destroy() { back.remove(); if (front) front.style.visibility = ''; },
      interactive: true,
      down(p) { drag = { x: p.x, y: p.y, v0: s.target, moved: false }; return true; },
      move(p) {
        if (!drag) return;
        const d = axis === 'x' ? (drag.y - p.y) : (p.x - drag.x);
        if (Math.abs(d) > 8) drag.moved = true;
        if (drag.moved) { s.target = clamp01(drag.v0 + d / size); s.value = s.target; }
      },
      up() {
        if (!drag) return;
        s.target = drag.moved ? (s.target > 0.5 ? 1 : 0) : (s.target > 0.5 ? 0 : 1);
        drag = null;
      },
      frame(dt) {
        s.step(dt);
        const a = s.value * 180;
        const st = h.state;
        st.origin = '50% 50%';
        if (axis === 'x') st.rx += a; else st.ry += a;
        const up = Math.sin((a * Math.PI) / 180);
        st.tz += up * 60;
        st.scale *= 1 + up * 0.04;
        st.lift = Math.max(st.lift, up * 0.8);
        // which side faces us (set by hand too: backface-visibility is unreliable on filtered paper)
        const lit = Math.cos((a * Math.PI) / 180);
        if (front) front.style.visibility = lit >= 0 ? '' : 'hidden';
        back.style.visibility = lit >= 0 ? 'hidden' : 'visible';
        back.style.filter = `brightness(${(0.8 + 0.2 * Math.max(0, -lit)).toFixed(3)})`;
      },
    };
  },
});

// ---------------------------------------------------------------------------
// SWING: something hanging from a pin (a badge on a lanyard, a locket, a frame on a
// ribbon) that swings when touched, can be pushed about, and settles slowly.
// ---------------------------------------------------------------------------
registerBehavior({
  type: 'swing',
  label: 'Asılı salınım',
  icon: '⚲',
  description: 'Bir iğneye asılı gibi: dokununca sallanır, parmakla itip bırakabilirsin; yavaşça durulur. İstersen hafif bir esinti de olur.',
  params: [
    { key: 'pivot', label: 'Asıldığı yer', kind: 'select', options: [{ value: 'top', label: 'üst orta' }, { value: 'top-left', label: 'sol üst köşe' }, { value: 'top-right', label: 'sağ üst köşe' }] },
    { key: 'breeze', label: 'Esinti', kind: 'number', min: 0, max: 8, step: 0.5 },
    { key: 'bounce', label: 'Esnek ip (yaylanır)', kind: 'bool' },
    { key: 'tilt', label: 'Tablet eğilince sarkar', kind: 'bool' },
  ],
  defaults: { pivot: 'top', breeze: 2, bounce: true, tilt: true },
  attach({ rt, h, params }) {
    const pivot = str(params.pivot, 'top');
    const breeze = num(params.breeze, 2);
    const bounce = bool(params.bounce, true);
    const tilt = bool(params.tilt, true);
    const len = h.layer.h * h.worldScale;
    const w = 2 * Math.PI / (1.1 + len / 700);      // bigger things swing slower
    const zeta = 0.09;
    let a = 0, va = 0, dy = 0, vy = 0;
    const ph = Math.random() * 10;
    // where the pin is on the page
    const pin = () => {
      const lx = pivot === 'top-left' ? -h.layer.w / 2 : pivot === 'top-right' ? h.layer.w / 2 : 0;
      const ly = -h.layer.h / 2;
      const r = (h.worldRot * Math.PI) / 180;
      return { x: h.cx + (lx * Math.cos(r) - ly * Math.sin(r)) * h.worldScale, y: h.cy + (lx * Math.sin(r) + ly * Math.cos(r)) * h.worldScale };
    };
    let drag: { ang: number; dist: number; a0: number; dy0: number; moved: boolean; t: number; last: number; lastDy: number } | null = null;
    const ang = (p: PointerInfo) => { const q = pin(); return Math.atan2(p.x - q.x, p.y - q.y) * 180 / Math.PI; };
    const dist = (p: PointerInfo) => { const q = pin(); return Math.hypot(p.x - q.x, p.y - q.y); };
    const soft = (v: number, lim: number) => lim * Math.tanh(v / lim);
    return {
      interactive: true,
      down(p) {
        drag = { ang: ang(p), dist: dist(p), a0: a, dy0: dy, moved: false, t: rt.time, last: a, lastDy: dy };
        va = 0; vy = 0;
        return true;
      },
      move(p) {
        if (!drag) return;
        const na = soft(drag.a0 - (ang(p) - drag.ang), 40);
        const nd = bounce ? soft(Math.max(0, dist(p) - drag.dist) + drag.dy0, 60) : 0;
        if (Math.abs(na - drag.a0) > 1.5 || nd > 4) drag.moved = true;
        const dt = Math.max(0.008, rt.time - drag.t);
        va = (na - drag.last) / dt;
        vy = (nd - drag.lastDy) / dt;
        a = na; dy = nd;
        drag.last = na; drag.lastDy = nd; drag.t = rt.time;
      },
      up(p) {
        if (!drag) return;
        if (!drag.moved) {
          // a tap pushes it away from the finger
          const q = pin();
          va += (p.x < q.x + (h.cx - q.x) ? -1 : 1) * 70;
          vy += 120;
        } else {
          va = Math.max(-260, Math.min(260, va));
          vy = Math.max(-500, Math.min(500, vy));
        }
        drag = null;
      },
      frame(dt) {
        if (!drag) {
          const t = rt.time + ph;
          const wind = breeze * (Math.sin(t * 1.1) + 0.45 * Math.sin(t * 2.7 + 1.3));
          const lean = tilt ? -rt.tilt.x * 14 : 0;
          const steps = 4, k = dt / steps;
          for (let i = 0; i < steps; i++) {
            va += (-w * w * (a - lean - wind) - 2 * zeta * w * va) * k;
            a += va * k;
            if (bounce) {
              const w2 = 2 * Math.PI / 0.45;
              vy += (-w2 * w2 * dy - 0.5 * w2 * vy) * k;
              dy += vy * k;
            } else dy = 0;
          }
        }
        const st = h.state;
        st.origin = pivot === 'top-left' ? '0% 0%' : pivot === 'top-right' ? '100% 0%' : '50% 0%';
        st.rot += a;
        st.ty += dy;
        st.lift = Math.max(st.lift, Math.min(0.4, Math.abs(va) / 400));
      },
    };
  },
});
