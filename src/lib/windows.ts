// Peek-through windows: holes cut in a right-hand page. At that spread you see the
// next page through the hole; after turning, the same hole (now on the left) shows
// the page you came from.

import type { Page, WindowCut } from '../model/types';
import { maskPath } from './geometry';

export interface Hole { shape: WindowCut['shape']; x: number; y: number; w: number; h: number }

const ARCH = 'M0,1 L0,0.5 A0.5,0.5 0 0 1 1,0.5 L1,1 Z';
const RECT = 'M0.03,0 L0.97,0 Q1,0 1,0.03 L1,0.97 Q1,1 0.97,1 L0.03,1 Q0,1 0,0.97 L0,0.03 Q0,0 0.03,0 Z';

export function unitPath(shape: Hole['shape']) {
  if (shape === 'arch') return ARCH;
  if (shape === 'rect') return RECT;
  return maskPath(shape, 1, 1, 1) ?? RECT;
}

/** Holes in spread i: its own windows, plus the previous spread's windows mirrored onto the left page. */
export function holesFor(pages: Page[], i: number, pageW: number): Hole[] {
  const own = (pages[i]?.windows ?? []).map((w) => ({ shape: w.shape, x: w.x, y: w.y, w: w.w, h: w.h }));
  const back = (pages[i - 1]?.windows ?? []).map((w) => ({ shape: w.shape, x: 2 * pageW - w.x - w.w, y: w.y, w: w.w, h: w.h }));
  return [...own, ...back];
}

const shapes = (holes: Hole[], fill: string, extra = '') =>
  holes.map((h) => `<path d='${unitPath(h.shape)}' transform='translate(${h.x} ${h.y}) scale(${h.w} ${h.h})' fill='${fill}' ${extra}/>`).join('');

/** CSS mask: everything visible except the holes. */
export function holeMask(holes: Hole[], W: number, H: number) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' viewBox='0 0 ${W} ${H}'><defs><mask id='m'><rect width='${W}' height='${H}' fill='white'/>${shapes(holes, 'black')}</mask></defs><rect width='${W}' height='${H}' fill='white' mask='url(%23m)'/></svg>`;
  return `url("data:image/svg+xml;utf8,${svg.replace(/"/g, "'").replace(/#/g, '%23').replace(/%23m\)/g, '%23m)')}")`;
}

/** The cut paper edge drawn around each hole. */
export function holeEdges(holes: Hole[]) {
  return shapes(holes, 'none', "vector-effect='non-scaling-stroke' stroke='rgba(255,252,244,.9)' stroke-width='3'")
    + shapes(holes, 'none', "vector-effect='non-scaling-stroke' stroke='rgba(60,40,20,.25)' stroke-width='1.2'");
}
