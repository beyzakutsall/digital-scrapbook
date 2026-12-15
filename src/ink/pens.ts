// The pen box. Each pen is a stroke shape (perfect-freehand options) plus a look
// (texture, glow, sparkle…) applied by the renderer in draw.ts.

import type { PenType } from '../model/types';

export interface PenDef {
  id: PenType;
  label: string;
  size: number;            // default width, page units
  min: number;
  max: number;
  opacity: number;
  thinning: number;        // how much pressure changes the width
  smoothing: number;
  streamline: number;
  taperStart?: number;     // px of taper (× size)
  taperEnd?: number;
  flatCap?: boolean;
}

export const PENS: PenDef[] = [
  { id: 'ballpoint', label: 'Ballpoint', size: 4, min: 1.5, max: 12, opacity: 1, thinning: 0.55, smoothing: 0.5, streamline: 0.45 },
  { id: 'fineliner', label: 'Fineliner', size: 5, min: 1.5, max: 16, opacity: 1, thinning: 0, smoothing: 0.5, streamline: 0.5 },
  { id: 'gel', label: 'Gel pen', size: 7, min: 3, max: 20, opacity: 1, thinning: 0.3, smoothing: 0.55, streamline: 0.5 },
  { id: 'brush', label: 'Brush pen', size: 16, min: 4, max: 60, opacity: 1, thinning: 0.8, smoothing: 0.6, streamline: 0.55, taperStart: 3, taperEnd: 5 },
  { id: 'marker', label: 'Marker', size: 18, min: 6, max: 50, opacity: 0.9, thinning: 0.05, smoothing: 0.6, streamline: 0.6 },
  { id: 'highlighter', label: 'Highlighter', size: 30, min: 10, max: 70, opacity: 0.42, thinning: 0, smoothing: 0.6, streamline: 0.7, flatCap: true },
  { id: 'pencil', label: 'Pencil', size: 4, min: 1.5, max: 14, opacity: 0.9, thinning: 0.35, smoothing: 0.5, streamline: 0.4 },
  { id: 'crayon', label: 'Crayon', size: 13, min: 5, max: 40, opacity: 0.95, thinning: 0.25, smoothing: 0.5, streamline: 0.5 },
  { id: 'chalk', label: 'Chalk', size: 16, min: 6, max: 50, opacity: 0.92, thinning: 0.1, smoothing: 0.5, streamline: 0.5 },
  { id: 'watercolor', label: 'Watercolour', size: 26, min: 8, max: 90, opacity: 0.32, thinning: 0.45, smoothing: 0.65, streamline: 0.6 },
  { id: 'glitter', label: 'Glitter gel', size: 10, min: 4, max: 32, opacity: 1, thinning: 0.25, smoothing: 0.55, streamline: 0.5 },
  { id: 'neon', label: 'Neon', size: 7, min: 3, max: 24, opacity: 1, thinning: 0.1, smoothing: 0.6, streamline: 0.55 },
  { id: 'metallic', label: 'Metallic', size: 10, min: 4, max: 32, opacity: 1, thinning: 0.2, smoothing: 0.55, streamline: 0.5 },
  { id: 'calligraphy', label: 'Calligraphy', size: 16, min: 6, max: 48, opacity: 1, thinning: 0, smoothing: 0.55, streamline: 0.5 },
  { id: 'stitch', label: 'Stitches', size: 5, min: 2, max: 14, opacity: 1, thinning: 0, smoothing: 0.6, streamline: 0.65 },
  { id: 'spray', label: 'Spray', size: 34, min: 10, max: 120, opacity: 0.85, thinning: 0, smoothing: 0.5, streamline: 0.4 },
];

export const penDef = (id: PenType): PenDef => PENS.find((p) => p.id === id) ?? PENS[0];

export const INK_COLOURS = [
  '#2b2b2b', '#4a3728', '#7c2d12', '#c0392b', '#e2508c', '#f08a5d', '#f2b33d', '#f7e04a',
  '#6aa84f', '#2e7d6b', '#3b82c4', '#1f3a68', '#8a6ad6', '#ffffff', '#c9a24a', '#a8b0b8',
];
