import { nanoid } from 'nanoid';
import { newSeed } from '../lib/geometry';
import type {
  Anim3D, ModelGen, ModelLayer,
  CoverSpec, GroupLayer, ImageLayer, InkLayer, Journal, Layer, Page, Palette, PaperSpec, ShapeLayer, ShapeType, Stroke, TextLayer,
} from './types';

export const uid = () => nanoid(10);

export type FontCat = 'hand' | 'script' | 'display' | 'serif' | 'type' | 'sans';

/** Bundled fonts (all open licence). `tr: false` = no ğ/ş/İ glyphs. */
export const FONTS: { family: string; label: string; cat: FontCat; tr?: false }[] = [
  { family: 'Caveat', label: 'Caveat', cat: 'hand' },
  { family: 'Patrick Hand', label: 'Patrick Hand', cat: 'hand' },
  { family: 'Kalam', label: 'Kalam', cat: 'hand' },
  { family: 'Indie Flower', label: 'Indie Flower', cat: 'hand' },
  { family: 'Gloria Hallelujah', label: 'Gloria Hallelujah', cat: 'hand' },
  { family: 'Shadows Into Light', label: 'Shadows Into Light', cat: 'hand' },
  { family: 'Mali', label: 'Mali', cat: 'hand' },
  { family: 'Itim', label: 'Itim', cat: 'hand' },
  { family: 'Sriracha', label: 'Sriracha', cat: 'hand' },
  { family: 'Amatic SC', label: 'Amatic SC', cat: 'hand' },
  { family: 'Dancing Script', label: 'Dancing Script', cat: 'script' },
  { family: 'Great Vibes', label: 'Great Vibes', cat: 'script' },
  { family: 'Pacifico', label: 'Pacifico', cat: 'script' },
  { family: 'Sacramento', label: 'Sacramento', cat: 'script' },
  { family: 'Allura', label: 'Allura', cat: 'script' },
  { family: 'Parisienne', label: 'Parisienne', cat: 'script' },
  { family: 'Courgette', label: 'Courgette', cat: 'script' },
  { family: 'Kaushan Script', label: 'Kaushan Script', cat: 'script' },
  { family: 'Lobster', label: 'Lobster', cat: 'script' },
  { family: 'Alex Brush', label: 'Alex Brush', cat: 'script' },
  { family: 'Charm', label: 'Charm', cat: 'script' },
  { family: 'Homemade Apple', label: 'Homemade Apple', cat: 'script', tr: false },
  { family: 'Abril Fatface', label: 'Abril Fatface', cat: 'display' },
  { family: 'Bebas Neue', label: 'Bebas Neue', cat: 'display' },
  { family: 'Righteous', label: 'Righteous', cat: 'display' },
  { family: 'Comfortaa', label: 'Comfortaa', cat: 'display' },
  { family: 'Bungee', label: 'Bungee', cat: 'display' },
  { family: 'Monoton', label: 'Monoton', cat: 'display' },
  { family: 'Shrikhand', label: 'Shrikhand', cat: 'display' },
  { family: 'DynaPuff', label: 'DynaPuff', cat: 'display' },
  { family: 'Press Start 2P', label: 'Press Start 2P', cat: 'display' },
  { family: 'VT323', label: 'VT323', cat: 'display' },
  { family: 'Playfair Display', label: 'Playfair Display', cat: 'serif' },
  { family: 'DM Serif Display', label: 'DM Serif Display', cat: 'serif' },
  { family: 'Cormorant Garamond', label: 'Cormorant Garamond', cat: 'serif' },
  { family: 'Libre Baskerville', label: 'Libre Baskerville', cat: 'serif' },
  { family: 'Old Standard TT', label: 'Old Standard TT', cat: 'serif' },
  { family: 'Cinzel', label: 'Cinzel', cat: 'serif' },
  { family: 'Special Elite', label: 'Special Elite', cat: 'type' },
  { family: 'Courier Prime', label: 'Courier Prime', cat: 'type' },
  { family: 'Cutive Mono', label: 'Cutive Mono', cat: 'type' },
  { family: 'Nunito', label: 'Nunito', cat: 'sans' },
  { family: 'Quicksand', label: 'Quicksand', cat: 'sans' },
  { family: 'Josefin Sans', label: 'Josefin Sans', cat: 'sans' },
];

export const PAGE_SIZES = [
  { label: 'Dikey (A5)', w: 1240, h: 1754 },
  { label: 'Kare', w: 1500, h: 1500 },
  { label: 'Yatay 4:3', w: 1800, h: 1350 },
  { label: 'Traveler’s defter', w: 1100, h: 2100 },
  { label: 'Geniş 16:9', w: 1920, h: 1080 },
];

export const BUILTIN_PALETTES: Palette[] = [
  { id: 'p-cottage', name: 'Cottagecore', colors: ['#f4ead5', '#c9b79c', '#8a9a5b', '#d98e73', '#6b4f3a', '#f2c6b4'], builtIn: true },
  { id: 'p-vintage', name: 'Vintage ephemera', colors: ['#e8d9b5', '#b5651d', '#7c2d12', '#2f4858', '#c8a96a', '#3b2f2f'], builtIn: true },
  { id: 'p-pastel', name: 'Soft pastel', colors: ['#fde2e4', '#fad2e1', '#e2ece9', '#bee1e6', '#cddafd', '#fff1c1'], builtIn: true },
  { id: 'p-ocean', name: 'Sea glass', colors: ['#e0f2f1', '#9ad1d4', '#3a7ca5', '#16425b', '#d9dcd6', '#f2e8cf'], builtIn: true },
  { id: 'p-autumn', name: 'Autumn walk', colors: ['#f2e3c6', '#e09f3e', '#9e2a2b', '#540b0e', '#335c67', '#fff3b0'], builtIn: true },
  { id: 'p-noir', name: 'Ink & gold', colors: ['#111111', '#2b2b2b', '#f5f0e6', '#c9a227', '#8c6d1f', '#e6e6e6'], builtIn: true },
  { id: 'p-christmas', name: 'Christmas', colors: ['#f7f3e9', '#c1121f', '#780000', '#2d6a4f', '#1b4332', '#e9c46a'], builtIn: true },
];

export function defaultPaper(): PaperSpec {
  return { texture: 'plain', color: '#fbf8f1', edge: 'clean', seed: newSeed() };
}

export function newPage(paper?: Partial<PaperSpec>, spread = false): Page {
  const p: Page = { id: uid(), paper: { ...defaultPaper(), ...paper }, layers: [] };
  if (spread) p.paperRight = { ...p.paper, seed: newSeed() };
  return p;
}

export function defaultCover(title: string): CoverSpec {
  return {
    material: 'linen', color: '#7a8b6f', title, titleFont: 'Playfair Display', titleColor: '#f6f0e2', strap: true,
  };
}

export function newJournal(title: string, w: number, h: number, layout: Journal['layout'] = 'spread'): Journal {
  const now = Date.now();
  const spread = layout === 'spread';
  return {
    id: uid(), title, schema: 3, layout, binding: 'stitched', pageW: w, pageH: h, cover: defaultCover(title),
    pages: [newPage({}, spread), newPage({ texture: 'dotgrid', color: '#fbfaf6' }, spread)],
    createdAt: now, updatedAt: now,
  };
}

/** Width of the editing canvas: one page, or two side by side. */
export const canvasW = (j: Pick<Journal, 'layout' | 'pageW'>) => (j.layout === 'spread' ? j.pageW * 2 : j.pageW);
export const isSpread = (j: Pick<Journal, 'layout'>) => j.layout === 'spread';
/** Where new things land: page centre, or the right-hand page of a spread. */
export const dropPoint = (j: Pick<Journal, 'layout' | 'pageW' | 'pageH'>): [number, number] =>
  [isSpread(j) ? j.pageW * 1.5 : j.pageW / 2, j.pageH / 2];

const base = (name: string, w: number, h: number, x: number, y: number) => ({
  id: uid(), name, w, h, t: { x, y, rotation: 0, scale: 1 }, opacity: 1, blend: 'normal' as const,
});

export function inkLayer(w: number, h: number, strokes: Stroke[] = []): InkLayer {
  return {
    id: uid(), name: 'Drawing', kind: 'ink', strokes, w, h,
    t: { x: w / 2, y: h / 2, rotation: 0, scale: 1 }, opacity: 1, blend: 'normal',
  };
}

export function textLayer(x: number, y: number, text = 'Dear diary…', font = 'Caveat'): TextLayer {
  return {
    ...base('Text', 520, 140, x, y), kind: 'text', text, font, size: 72, color: '#3b2f2f', weight: 400,
    align: 'center', curve: 0, letterSpacing: 0, lineHeight: 1.15,
  };
}

export function shapeLayer(shape: ShapeType, x: number, y: number, fill = '#f2c6b4'): ShapeLayer {
  const dims: Record<ShapeType, [number, number]> = {
    rect: [420, 300], circle: [320, 320], heart: [320, 290], star: [320, 320], scallop: [340, 340],
    tape: [460, 110], blob: [380, 340], ticket: [480, 220],
  };
  const [w, h] = dims[shape];
  return {
    ...base(shape[0].toUpperCase() + shape.slice(1), w, h, x, y), kind: 'shape', shape, fill,
    stroke: 'transparent', strokeWidth: 0, radius: 0, seed: newSeed(),
    pattern: shape === 'tape' ? 'stripes' : 'none', patternColor: 'rgba(255,255,255,0.55)',
    opacity: shape === 'tape' ? 0.85 : 1,
  };
}

export function imageLayer(assetId: string, name: string, w: number, h: number, x: number, y: number): ImageLayer {
  return { ...base(name, w, h, x, y), kind: 'image', assetId };
}

/** A 3D model standing on the page (from the 3D library, or made from a picture). */
export function modelLayer(src: { modelId?: string; gen?: ModelGen }, name: string, w: number, h: number, x: number, y: number): ModelLayer {
  return { ...base(name, w, h, x, y), kind: 'model', ...src, rot3: { x: 0, y: 0, z: 0 }, z: 0, unfold: true, outOfEdges: false };
}

/** A fresh animation setting for a model (starts when the page opens). */
export function defaultAnim3D(): Anim3D {
  return { moves: [], trigger: 'open', openAt: 60, order: 'together', repeat: true };
}

export function groupLayer(children: Layer[], name = 'Group'): GroupLayer {
  // Bounding box of the children (ignoring rotation for simplicity of the box).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of children) {
    const hw = (c.w * c.t.scale) / 2, hh = (c.h * c.t.scale) / 2;
    minX = Math.min(minX, c.t.x - hw); maxX = Math.max(maxX, c.t.x + hw);
    minY = Math.min(minY, c.t.y - hh); maxY = Math.max(maxY, c.t.y + hh);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return {
    ...base(name, maxX - minX, maxY - minY, cx, cy), kind: 'group',
    children: children.map((c) => ({ ...c, t: { ...c.t, x: c.t.x - cx, y: c.t.y - cy } })),
  };
}

/** Deep copy with fresh ids (duplicate / paste). */
export function cloneLayer<T extends Layer>(l: T): T {
  const copy = structuredClone(l);
  const reid = (x: Layer) => {
    x.id = uid();
    if (x.kind === 'group') x.children.forEach(reid);
  };
  reid(copy);
  return copy;
}
