// Puts a spread together from its layer pictures, for the 3D page turn. No DOM capture of
// the whole spread: the paper is one cached picture, each layer is its own cached picture,
// and composing them is plain canvas drawing (a few milliseconds). A spread can be shown at
// once with whatever is ready and fills in as missing pictures arrive.
//
// Pieces that stand off the page (pop-dots, high lifts, flaps) are left out of the flat
// picture and handed to the 3D stage, which raises them above the paper with their shadow.

import { createElement } from 'react';
import type { Layer, Page } from '../model/types';
import { PageView } from '../render/PageView';
import { liftOf } from '../render/paperFx';
import { naturalBlend } from '../render/ShapeView';
import { unitPath, type Hole } from '../lib/windows';
import { hash, rasterLayer, rasterNode, type Raster } from './LayerRasterizer';
import { lastFrame, onFrame } from '../engine/frames';

/** A piece that stands off the page, placed by the 3D stage. Page-local units. */
export interface Lifted {
  layer: Layer;
  raster: Raster | null;
  side: 0 | 1;          // 0 = left page, 1 = right page
  x: number;            // centre, from the page's left edge
  y: number;            // centre, from the page's top edge
  rot: number;          // degrees, clockwise on the page
  scale: number;
  lift: number;         // page units above the paper
}

export interface SpreadPicture {
  spread: HTMLCanvasElement;
  left: HTMLCanvasElement;
  right: HTMLCanvasElement;
  lifted: Lifted[];
  complete: boolean;
  version: number;
  /** Resolves when every picture it needs is in. */
  ready: Promise<void>;
  subscribe(fn: () => void): () => void;
}

/** Light from the top left, matching the page shadows drawn in the DOM. */
export const SUN = { x: 0.34, y: 0.58 };

interface Box { x0: number; y0: number; x1: number; y1: number }

/** A layer's footprint on the spread (its rotated rectangle's bounds). */
function boxOf(l: Layer): Box | null {
  const w = (l as { w?: number }).w, h = (l as { h?: number }).h;
  if (!w || !h) return null;
  const a = (l.t.rotation * Math.PI) / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const ex = ((c * w + sn * h) / 2) * l.t.scale, ey = ((sn * w + c * h) / 2) * l.t.scale;
  return { x0: l.t.x - ex, y0: l.t.y - ey, x1: l.t.x + ex, y1: l.t.y + ey };
}
const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

export const isLifted = (l: Layer) =>
  !l.hidden && (l.mount === 'popDot' || (l.lift ?? 0) >= 6 || !!l.behaviors?.some((b) => b.type === 'flap'));

const BLEND: Record<string, GlobalCompositeOperation> = {
  multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten',
  'color-burn': 'color-burn', 'color-dodge': 'color-dodge', 'soft-light': 'soft-light', 'hard-light': 'hard-light',
  difference: 'difference', luminosity: 'luminosity', color: 'color', hue: 'hue', saturation: 'saturation',
};

interface Opts {
  pageW: number; pageH: number; scale: number; holes: Hole[]; urgent?: boolean;
  /** 1 for a single-page journal (the page is the "right" page), 2 for a spread. */
  pages?: 1 | 2;
}

const pictures = new WeakMap<Page, Map<string, SpreadPicture>>();
/** Moves a picture's missing layers to the front of the line (a turn needs them now). */
const boosters = new WeakMap<SpreadPicture, () => void>();

// one listener for every picture with magic boxes; pictures that are gone drop out
interface BoxWatch { boxes: Set<string>; changed: () => void }
const watching = new Set<WeakRef<BoxWatch>>();
const keepAlive = new WeakMap<object, BoxWatch>();
function watchBoxes(owner: object, w: BoxWatch) {
  keepAlive.set(owner, w);
  watching.add(new WeakRef(w));
}
onFrame((id) => {
  for (const ref of watching) {
    const w = ref.deref();
    if (!w) watching.delete(ref);
    else if (w.boxes.has(id)) w.changed();
  }
});

/** The picture of spread `page` (both pages side by side), built progressively. */
export function spreadPicture(page: Page, o: Opts): SpreadPicture {
  let byKey = pictures.get(page);
  if (!byKey) pictures.set(page, (byKey = new Map()));
  const key = `${o.scale}|${o.pages ?? 2}|${JSON.stringify(o.holes)}`;
  const hit = byKey.get(key);
  if (hit) {
    if (o.urgent && !hit.complete) boosters.get(hit)?.();
    return hit;
  }
  const pic = build(page, o);
  byKey.set(key, pic);
  return pic;
}

function build(page: Page, o: Opts): SpreadPicture {
  const W = o.pageW, H = o.pageH, s = o.scale;
  const n = o.pages ?? 2;
  const spread = document.createElement('canvas');
  spread.width = Math.round(n * W * s);
  spread.height = Math.round(H * s);
  const half = (x: number) => {
    const c = document.createElement('canvas');
    c.width = Math.round(W * s);
    c.height = spread.height;
    return { c, x };
  };
  const L = half(0), R = half(n === 2 ? W : 0);
  const subs = new Set<() => void>();

  // ---- what to draw, in order -----------------------------------------------------
  const ids = new Set(page.layers.map((l) => l.id));
  const backs = new Map<string, Layer[]>();
  const held = new Set<string>();
  for (const l of page.layers) {
    if (l.kind === 'image' && l.fastener && l.attachTo && ids.has(l.attachTo)) {
      backs.set(l.attachTo, [...(backs.get(l.attachTo) ?? []), l]);
      held.add(l.id);
    }
  }
  type Item = { l: Layer; part?: 'back'; r: Raster | null };
  const items: Item[] = [];
  const lifted: Lifted[] = [];
  const pending: Promise<unknown>[] = [];
  const want = (it: Item) => {
    pending.push(rasterLayer(it.l, s, { part: it.part, held: held.has(it.l.id), urgent: o.urgent })
      .then((r) => { it.r = r; changed(); }, () => undefined));
  };
  // a lifted piece stands over the page, so whatever lies on top of it (words on a flap,
  // a sticker on a pop-dot card) has to ride on it — otherwise the card would hide it
  const raised: { b: Box; lift: number }[] = [];
  for (const l of page.layers) {
    if (l.hidden) continue;
    // 3D models are real models on the stage, not pictures
    if (l.kind === 'model') continue;
    for (const f of backs.get(l.id) ?? []) {
      const it: Item = { l: f, part: 'back', r: null };
      items.push(it);
      want(it);
    }
    const b = boxOf(l);
    const under = b ? raised.filter((r) => overlap(b, r.b) >= 0.4 * area(b)) : [];
    if (isLifted(l) || under.length) {
      const side: 0 | 1 = n === 1 || l.t.x >= W ? 1 : 0;
      const lift = isLifted(l) ? Math.max(2, liftOf(l)) : 0;
      const lf: Lifted = {
        layer: l, raster: null, side, x: l.t.x - (n === 2 ? side * W : 0), y: l.t.y, rot: l.t.rotation, scale: l.t.scale,
        lift: Math.max(lift, ...under.map((r) => r.lift + 1)),
      };
      if (b) raised.push({ b, lift: lf.lift });
      lifted.push(lf);
      pending.push(rasterLayer(l, s, { held: held.has(l.id), urgent: o.urgent }).then((r) => { lf.raster = r; changed(); }, () => undefined));
      continue;
    }
    const it: Item = { l, r: null };
    items.push(it);
    want(it);
  }

  // the paper (with gutter shading and window edges) is one cached picture
  let paper: HTMLCanvasElement | null = null;
  const bare: Page = { ...page, layers: [], popups: undefined };
  const paperKey = `P${n}${hash(JSON.stringify([page.paper, page.paperRight ?? null, o.holes]))}`;
  pending.push(rasterNode(paperKey, createElement(PageView, { page: bare, w: n * W, h: H, env: { playing: false, snapshot: true }, clip: true, holes: o.holes }), n * W, H, s, { urgent: o.urgent })
    .then((c) => { paper = c; changed(); }, () => undefined));

  // ---- drawing ------------------------------------------------------------------------
  const g = spread.getContext('2d')!;
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, spread.width, spread.height);
    if (paper) g.drawImage(paper, 0, 0, spread.width, spread.height);
    else {
      g.fillStyle = page.paper.color;
      g.fillRect(0, 0, W * s, H * s);
      if (n === 2) {
        g.fillStyle = (page.paperRight ?? page.paper).color;
        g.fillRect(W * s, 0, W * s, H * s);
      }
    }
    for (const it of items) {
      const l = it.l;
      const frame = l.kind === 'module' && l.moduleId === 'magicbox' ? lastFrame(l.id) : null;
      if (!it.r && !frame) continue;
      g.save();
      g.globalAlpha = l.opacity;
      const blend = l.blend === 'normal' ? naturalBlend(l) : l.blend;
      g.globalCompositeOperation = (blend && BLEND[blend]) || 'source-over';
      const lift = liftOf(l);
      if (lift > 0 && !it.part) {
        // shadows are drawn in page space: offsets are not turned with the layer
        g.shadowColor = `rgba(40,25,10,${Math.max(0.14, 0.32 - lift * 0.003).toFixed(3)})`;
        g.shadowBlur = (1 + lift * 0.95) * s;
        g.shadowOffsetX = SUN.x * lift * s;
        g.shadowOffsetY = SUN.y * lift * s;
      }
      g.translate(l.t.x * s, l.t.y * s);
      g.rotate((l.t.rotation * Math.PI) / 180);
      g.scale(l.t.scale, l.t.scale);
      if (frame) {
        if (l.t.flipX) g.scale(-1, 1);
        g.drawImage(frame, (-l.w / 2) * s, (-l.h / 2) * s, l.w * s, l.h * s);
      } else if (it.r) {
        const p = it.r.pad;
        g.drawImage(it.r.canvas, (-l.w / 2 - p) * s, (-l.h / 2 - p) * s, (l.w + 2 * p) * s, (l.h + 2 * p) * s);
      }
      g.restore();
    }
    // windows go through everything on the page
    if (o.holes.length) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      for (const h of o.holes) {
        g.setTransform(h.w * s, 0, 0, h.h * s, h.x * s, h.y * s);
        g.fill(new Path2D(unitPath(h.shape)));
      }
      g.restore();
      g.save();
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(255,252,244,.9)';
      for (const h of o.holes) {
        const p = new Path2D();
        p.addPath(new Path2D(unitPath(h.shape)), new DOMMatrix([h.w * s, 0, 0, h.h * s, h.x * s, h.y * s]));
        g.stroke(p);
      }
      g.restore();
    }
    for (const side of [L, R]) {
      const cg = side.c.getContext('2d')!;
      cg.clearRect(0, 0, side.c.width, side.c.height);
      cg.drawImage(spread, side.x * s, 0, side.c.width, side.c.height, 0, 0, side.c.width, side.c.height);
    }
    pic.version++;
    subs.forEach((f) => f());
  };

  // redraws are batched: at most about five a second while pictures stream in
  let scheduled = false;
  let lastDraw = 0;
  function changed() {
    if (scheduled) return;
    scheduled = true;
    const wait = Math.max(0, 200 - (performance.now() - lastDraw));
    setTimeout(() => requestAnimationFrame(() => {
      scheduled = false;
      lastDraw = performance.now();
      draw();
    }), wait);
  }

  // a magic box that sends a fresh frame redraws the page
  const boxes = new Set(page.layers.filter((l) => l.kind === 'module' && l.moduleId === 'magicbox').map((l) => l.id));

  const pic: SpreadPicture = {
    spread, left: L.c, right: R.c, lifted, complete: false, version: 0,
    ready: Promise.all(pending).then(() => { pic.complete = true; }),
    subscribe(fn) {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
  };
  if (boxes.size) watchBoxes(pic, { boxes, changed });
  boosters.set(pic, () => {
    for (const l of page.layers) if (!l.hidden) void rasterLayer(l, s, { held: held.has(l.id), urgent: true }).catch(() => undefined);
    for (const fs of backs.values()) for (const f of fs) void rasterLayer(f, s, { part: 'back', held: true, urgent: true }).catch(() => undefined);
    void rasterNode(paperKey, null, n * W, H, s, { urgent: true }).catch(() => undefined);
  });
  draw();
  return pic;
}
