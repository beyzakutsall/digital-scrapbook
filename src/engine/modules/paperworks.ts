// Paper mechanisms that live on a page: a pull-tab waterfall, an envelope with a card
// that slides out, and a petal album whose petals open one after another. They are built
// from DOM elements turned in 3D (no canvas), so they stay crisp at any zoom and look the
// same in the page pictures used for turning.

import { registerModule, type ModuleContext } from '../modules';
import { assetUrl } from '../../lib/assets';
import { play } from '../../fx/sound';
import { haptic } from '../../fx/haptics';
import { staged } from '../../book/paper-eng/folds';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css: Partial<CSSStyleDeclaration> = {}, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  Object.assign(e.style, css);
  parent?.appendChild(e);
  return e;
};

/** A card face: a picture if one was chosen, otherwise colour and a few words. */
function face(parent: HTMLElement, asset: string | undefined, color: string, text: string, css: Partial<CSSStyleDeclaration> = {}) {
  const f = el('div', {
    position: 'absolute', inset: '0', background: color, borderRadius: '6px', overflow: 'hidden', backfaceVisibility: 'hidden',
    display: 'grid', placeItems: 'center', font: '600 28px Caveat, cursive', color: '#3b2a1a', textAlign: 'center', padding: '10px',
    boxSizing: 'border-box', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)', whiteSpace: 'pre-line', lineHeight: '1.15', ...css,
  }, parent);
  f.textContent = text;
  // words scale with the card, so a big envelope gets a readable note
  const pw = parseFloat(parent.style.width);
  if (pw > 0) f.style.fontSize = `${Math.max(20, Math.round(pw * 0.08))}px`;
  if (asset) {
    void assetUrl(asset).then((u) => {
      if (!u) return;
      f.textContent = '';
      Object.assign(f.style, { backgroundImage: `url("${u}")`, backgroundSize: 'cover', backgroundPosition: 'center' });
    });
  }
  return f;
}

/**
 * Shows one side of a two-sided piece of paper. backface-visibility does this in the live
 * page, but the page pictures used while turning ignore it, so the hidden side is switched
 * off by hand too.
 */
function sides(piece: HTMLElement, front: boolean) {
  const [a, b] = Array.from(piece.children) as HTMLElement[];
  if (a) a.style.visibility = front ? 'visible' : 'hidden';
  if (b) b.style.visibility = front ? 'hidden' : 'visible';
}

const strs = (v: unknown, n: number, fill: string) => {
  const a = Array.isArray(v) ? v.map(String) : [];
  return Array.from({ length: n }, (_, i) => a[i] ?? fill);
};
const pointer = (ctx: ModuleContext) => (ctx.playing ? 'auto' : 'none');

// ---- pull-tab waterfall ------------------------------------------------------------------

registerModule({
  id: 'waterfall',
  name: 'Şelale kart',
  description: 'Alttaki şeridi aşağı çek: kartlar birbiri ardına devrilir.',
  icon: '🌊',
  defaultSize: [420, 560],
  defaultConfig: { count: 4, cards: [], texts: ['bir', 'iki', 'üç', 'dört'], colors: ['#f7c6d4', '#cddafd', '#fdf0c4', '#cfe8d0'], back: '#f3ead8', tab: '#c96f4a' },
  mount(root, ctx0) {
    let ctx = ctx0;
    const W = ctx.width, H = ctx.height;
    const stage = el('div', { position: 'absolute', inset: '0', perspective: `${W * 2.4}px`, touchAction: 'none' }, root);
    const cardH = H * 0.7, cardTop = H * 0.04;
    const tab = el('div', {
      position: 'absolute', left: `${W * 0.32}px`, width: `${W * 0.36}px`, top: `${cardTop + cardH - 10}px`, height: `${H * 0.22}px`,
      borderRadius: '0 0 12px 12px', boxShadow: '0 3px 6px rgba(0,0,0,.2)', display: 'grid', placeItems: 'end center',
      paddingBottom: '8px', boxSizing: 'border-box', font: '700 24px Caveat, cursive', color: '#fff', cursor: 'grab',
      pointerEvents: pointer(ctx),
    }, stage);
    tab.textContent = 'çek ↓';
    let cards: HTMLElement[] = [];
    let progress = 0;
    let flipped = 0;
    const build = () => {
      for (const c of cards) c.remove();
      const c = ctx.config;
      const n = Math.max(2, Math.min(6, Number(c.count) || 4));
      const assets = strs(c.cards, n, '');
      const texts = strs(c.texts, n, '');
      const colors = strs(c.colors, n, '#f3ead8');
      tab.style.background = String(c.tab ?? '#c96f4a');
      cards = [];
      for (let i = n - 1; i >= 0; i--) {
        const card = el('div', {
          position: 'absolute', left: `${W * 0.08}px`, top: `${cardTop}px`, width: `${W * 0.84}px`, height: `${cardH}px`,
          transformStyle: 'preserve-3d', transformOrigin: '50% 100%', zIndex: String(10 + n - i),
          boxShadow: '0 2px 5px rgba(0,0,0,.18)', borderRadius: '6px',
        });
        stage.insertBefore(card, tab);
        face(card, assets[i] || undefined, colors[i], texts[i]);
        face(card, undefined, String(c.back ?? '#f3ead8'), '', { transform: 'rotateX(180deg)' });
        cards.unshift(card);
      }
      draw();
    };
    const draw = () => {
      const n = cards.length;
      // the last card stays: the others fall over its bottom edge one after another
      let done = 0;
      cards.forEach((card, i) => {
        const t = i === n - 1 ? 0 : staged(progress, i, n - 1);
        if (t >= 0.5) done++;
        const drop = progress * H * 0.14;
        card.style.transform = `translateY(${drop}px) rotateX(${-180 * t}deg)`;
        sides(card, t < 0.5);
        card.style.zIndex = String(t > 0.5 ? 40 + i : 10 + n - i);
      });
      tab.style.transform = `translateY(${progress * H * 0.14}px)`;
      if (done !== flipped) {
        if (ctx.playing) {
          play('page', { pitch: 1.3 + Math.random() * 0.2, volume: 0.5 });
          haptic('tick');
        }
        flipped = done;
      }
    };
    let drag: { y: number; p: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      tab.setPointerCapture(e.pointerId);
      drag = { y: e.clientY, p: progress };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const scale = root.getBoundingClientRect().height / H || 1;
      progress = Math.max(0, Math.min(1, drag.p + (e.clientY - drag.y) / (H * 0.42 * scale)));
      draw();
    };
    const onUp = () => {
      if (!drag) return;
      // a tap on a pulled tab pushes it back up
      if (Math.abs(progress - drag.p) < 0.02 && progress > 0.95) {
        const from = progress, t0 = performance.now();
        const back = (now: number) => {
          progress = from * (1 - Math.min(1, (now - t0) / 600));
          draw();
          if (progress > 0) requestAnimationFrame(back);
        };
        requestAnimationFrame(back);
      }
      drag = null;
    };
    tab.addEventListener('pointerdown', onDown);
    tab.addEventListener('pointermove', onMove);
    tab.addEventListener('pointerup', onUp);
    tab.addEventListener('pointercancel', onUp);
    build();
    let last = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        tab.style.pointerEvents = pointer(c);
        const now = JSON.stringify(c.config);
        if (now !== last) { last = now; build(); }
        if (!c.playing && progress) { progress = 0; draw(); }
      },
      destroy() { stage.remove(); },
    };
  },
});

// ---- envelope ----------------------------------------------------------------------------

registerModule({
  id: 'envelope',
  name: 'Zarf',
  description: 'Dokun: kapak kalkar, içindeki kart(lar) kayarak çıkar ve yelpaze gibi açılır; yine dokun, geri girer.',
  icon: '✉️',
  defaultSize: [520, 400],
  defaultConfig: { color: '#e9cfa6', lining: '#c96f4a', card: '', text: 'iyi ki varsın', cardColor: '#fffaf0', count: 1, cards: [], texts: [] },
  mount(root, ctx0) {
    let ctx = ctx0;
    const W = ctx.width, H = ctx.height;
    const stage = el('div', { position: 'absolute', inset: '0', perspective: `${W * 2.2}px`, cursor: 'pointer', pointerEvents: pointer(ctx) }, root);
    const bodyTop = H * 0.32, bodyH = H * 0.66;
    let back: HTMLElement, pocket: HTMLElement, flap: HTMLElement;
    let cards: HTMLElement[] = [];
    let state = 0;          // 0 closed … 1 flap open … 2 card out
    let anim = { flap: 0, card: 0 };
    const FANS: Record<number, number[]> = { 1: [0], 2: [-9, 9], 3: [-15, 0, 15] };
    const build = () => {
      stage.innerHTML = '';
      const c = ctx.config;
      const color = String(c.color ?? '#e9cfa6'), lining = String(c.lining ?? '#c96f4a');
      const n = Math.max(1, Math.min(3, Number(c.count) || 1));
      back = el('div', { position: 'absolute', left: '0', top: `${bodyTop}px`, width: `${W}px`, height: `${bodyH}px`, background: lining, borderRadius: '4px', boxShadow: '0 3px 8px rgba(0,0,0,.25)' }, stage);
      // the cards inside: the first from card/text, more from `cards` (pictures) and `texts`
      const extra = Array.isArray(c.cards) ? (c.cards as unknown[]).map(String) : [];
      const texts = Array.isArray(c.texts) ? (c.texts as unknown[]).map(String) : [];
      const tints = ['#fffaf0', '#fdf1f4', '#f1f6fb'];
      cards = [];
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? 0.8 : 0.86;
        const cw = W * k, ch = bodyH * k;
        const card = el('div', {
          position: 'absolute', left: `${(W - cw) / 2}px`, top: `${bodyTop + H * 0.05}px`, width: `${cw}px`, height: `${ch}px`,
          boxShadow: '0 2px 6px rgba(0,0,0,.22)', borderRadius: '6px', transformOrigin: '50% 100%',
        }, stage);
        const asset = i === 0 ? String(c.card ?? '') : extra[i] ?? '';
        const text = i === 0 ? String(c.text ?? '') : texts[i] ?? '';
        face(card, asset || undefined, i === 0 ? String(c.cardColor ?? '#fffaf0') : tints[i], text, { backfaceVisibility: 'visible' });
        cards.push(card);
      }
      pocket = el('div', {
        position: 'absolute', left: '0', top: `${bodyTop}px`, width: `${W}px`, height: `${bodyH}px`, background: color, borderRadius: '4px',
        clipPath: 'polygon(0 0, 50% 52%, 100% 0, 100% 100%, 0 100%)', boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.08)',
      }, stage);
      el('div', { position: 'absolute', inset: '0', background: 'linear-gradient(160deg, rgba(255,255,255,.18), rgba(0,0,0,.06))', clipPath: 'polygon(0 100%, 50% 52%, 100% 100%)' }, pocket);
      flap = el('div', {
        position: 'absolute', left: '0', top: `${bodyTop}px`, width: `${W}px`, height: `${bodyH * 0.58}px`, transformOrigin: '50% 0',
        transformStyle: 'preserve-3d',
      }, stage);
      el('div', { position: 'absolute', inset: '0', background: color, clipPath: 'polygon(0 0, 100% 0, 50% 100%)', backfaceVisibility: 'hidden', filter: 'brightness(1.04)' }, flap);
      el('div', { position: 'absolute', inset: '0', background: lining, clipPath: 'polygon(0 100%, 100% 100%, 50% 0)', backfaceVisibility: 'hidden', transform: 'rotateX(180deg)' }, flap);
      draw();
    };
    const draw = () => {
      flap.style.transform = `rotateX(${anim.flap * 178}deg)`;
      sides(flap, anim.flap < 0.505);
      // once the flap is up it is behind the card
      flap.style.zIndex = anim.flap > 0.5 ? '0' : '5';
      back.style.zIndex = '1';
      pocket.style.zIndex = '3';
      const n = cards.length, fan = FANS[n] ?? [0];
      cards.forEach((card, i) => {
        // they come out one after another, then fan open like a hand of cards
        const t = Math.max(0, Math.min(1, (anim.card - i * 0.12) / (1 - 0.12 * (n - 1))));
        const e = t * t * (3 - 2 * t);
        const spread = Math.max(0, Math.min(1, (t - 0.55) / 0.45));
        const sp = spread * spread * (3 - 2 * spread);
        card.style.zIndex = String(2);
        card.style.transform = `translate(${fan[i] * sp * W * 0.012}px, ${-e * bodyH * (0.72 - i * 0.03)}px) rotate(${fan[i] * sp}deg)`;
      });
    };
    let raf = 0;
    const to = (target: { flap: number; card: number }, ms: number, then?: () => void) => {
      cancelAnimationFrame(raf);
      const from = { ...anim }, t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ms), e = t * t * (3 - 2 * t);
        anim = { flap: from.flap + (target.flap - from.flap) * e, card: from.card + (target.card - from.card) * e };
        draw();
        if (t < 1) raf = requestAnimationFrame(step);
        else then?.();
      };
      raf = requestAnimationFrame(step);
    };
    const onTap = (e: PointerEvent) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      if (state === 0) {
        state = 1;
        play('peel', { volume: 0.6 });
        haptic('light');
        to({ flap: 1, card: 0 }, 420, () => {
          state = 2;
          play('whoosh', { volume: 0.4 });
          to({ flap: 1, card: 1 }, 520 + 180 * (cards.length - 1));
        });
      } else {
        state = 0;
        play('whoosh', { volume: 0.35, pitch: 0.8 });
        to({ flap: 1, card: 0 }, 420, () => {
          play('place', { volume: 0.5 });
          haptic('tick');
          to({ flap: 0, card: 0 }, 380);
        });
      }
    };
    stage.addEventListener('pointerdown', onTap);
    build();
    let last = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        stage.style.pointerEvents = pointer(c);
        const now = JSON.stringify(c.config);
        if (now !== last) { last = now; build(); }
        if (!c.playing && state) { state = 0; anim = { flap: 0, card: 0 }; draw(); }
      },
      destroy() { cancelAnimationFrame(raf); stage.remove(); },
    };
  },
});

// ---- petal album ---------------------------------------------------------------------------

registerModule({
  id: 'petal',
  name: 'Yaprak albüm',
  description: 'Dokun: yapraklar sırayla açılır, içindeki fotoğraf görünür; yine dokun, ters sırayla kapanır.',
  icon: '🌸',
  defaultSize: [560, 560],
  defaultConfig: { petals: 4, photo: '', outside: '#f2b8c6', inside: '#fffaf0', pattern: true, text: 'aç beni' },
  mount(root, ctx0) {
    let ctx = ctx0;
    const S = Math.min(ctx.width, ctx.height);
    const stage = el('div', {
      position: 'absolute', left: `${(ctx.width - S) / 2}px`, top: `${(ctx.height - S) / 2}px`, width: `${S}px`, height: `${S}px`,
      perspective: `${S * 2.6}px`, cursor: 'pointer', pointerEvents: pointer(ctx),
    }, root);
    let petals: HTMLElement[] = [];
    let open: number[] = [];
    let target = 0;
    let raf = 0;
    const build = () => {
      stage.innerHTML = '';
      const c = ctx.config;
      const n = [4, 6, 8].includes(Number(c.petals)) ? Number(c.petals) : 4;
      // the centre is a regular polygon; each petal is a triangle hinged on one side
      const R = S * 0.25;                                   // centre's circumradius
      const side = 2 * R * Math.sin(Math.PI / n);
      const apo = R * Math.cos(Math.PI / n);
      const centre = el('div', {
        position: 'absolute', left: `${S / 2 - R}px`, top: `${S / 2 - R}px`, width: `${2 * R}px`, height: `${2 * R}px`,
        clipPath: `polygon(${Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2 + Math.PI / n;
          return `${50 + 50 * Math.cos(a)}% ${50 + 50 * Math.sin(a)}%`;
        }).join(',')})`,
      }, stage);
      face(centre, String(c.photo ?? '') || undefined, String(c.inside ?? '#fffaf0'), '', { borderRadius: '0' });
      petals = [];
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * 360;
        const hinge = el('div', {
          position: 'absolute', left: `${S / 2 - side / 2}px`, top: `${S / 2}px`, width: `${side}px`, height: '0',
          transformStyle: 'preserve-3d', transform: `rotate(${ang}deg) translateY(${-apo}px)`, zIndex: String(n - i),
        }, stage);
        const petal = el('div', {
          position: 'absolute', left: '0', bottom: '0', width: `${side}px`, height: `${apo}px`, transformOrigin: '50% 100%',
          transformStyle: 'preserve-3d',
        }, hinge);
        const tri = 'polygon(0 100%, 100% 100%, 50% 0)';
        const out = el('div', { position: 'absolute', inset: '0', clipPath: tri, backfaceVisibility: 'hidden', background: String(c.inside ?? '#fffaf0') }, petal);
        out.style.boxShadow = 'inset 0 0 0 2px rgba(0,0,0,.05)';
        // the back is turned over about its own middle, so its triangle points the other way
        const back = el('div', {
          position: 'absolute', inset: '0', clipPath: 'polygon(0 0, 100% 0, 50% 100%)', backfaceVisibility: 'hidden', transform: 'rotateX(180deg)',
          background: c.pattern ? `radial-gradient(circle at 30% 30%, rgba(255,255,255,.45) 0 3px, transparent 4px) 0 0 / 16px 16px, ${String(c.outside ?? '#f2b8c6')}` : String(c.outside ?? '#f2b8c6'),
        }, petal);
        if (i === 0 && c.text) {
          const t = el('div', { position: 'absolute', left: '0', right: '0', top: '10%', textAlign: 'center', font: `700 ${Math.round(S * 0.05)}px Caveat, cursive`, color: '#5a3517' }, back);
          t.textContent = String(c.text);
        }
        petals.push(petal);
      }
      open = petals.map(() => target);
      draw();
    };
    const draw = () => {
      petals.forEach((p, i) => {
        // closed = folded over the centre (180°), open = lying flat around it
        p.style.transform = `rotateX(${-180 * (1 - open[i])}deg)`;
        sides(p, open[i] > 0.5);
        (p.parentElement as HTMLElement).style.zIndex = String(open[i] > 0.5 ? 1 : 20 + i);
      });
    };
    const run = () => {
      cancelAnimationFrame(raf);
      const n = petals.length;
      const t0 = performance.now();
      const from = open.slice();
      const step = (now: number) => {
        const el2 = (now - t0) / 1000;
        let busy = false;
        for (let i = 0; i < n; i++) {
          // open in order, close in reverse order
          const k = target ? i : n - 1 - i;
          const t = Math.max(0, Math.min(1, (el2 - k * 0.22) / 0.45));
          const e = t * t * (3 - 2 * t);
          const v = from[i] + (target - from[i]) * e;
          if (Math.round(open[i] * 2) !== Math.round(v * 2) && ctx.playing) { play('unfold', { volume: 0.35, pitch: 1.2 + i * 0.05 }); haptic('tick'); }
          open[i] = v;
          if (t < 1) busy = true;
        }
        draw();
        if (busy) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    stage.addEventListener('pointerdown', (e) => {
      if (!ctx.playing) return;
      e.stopPropagation();
      target = target ? 0 : 1;
      run();
    });
    build();
    let last = JSON.stringify(ctx.config);
    return {
      update(c) {
        ctx = c;
        stage.style.pointerEvents = pointer(c);
        const now = JSON.stringify(c.config);
        if (now !== last) { last = now; build(); }
        if (!c.playing && target) { target = 0; open = petals.map(() => 0); draw(); }
      },
      destroy() { cancelAnimationFrame(raf); stage.remove(); },
    };
  },
});
