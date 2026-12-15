// Eyedropper that works inside the Android WebView (which has no EyeDropper API).
// It finds the topmost visible layer under the point and reads its colour:
// real pixels for images, the fill/colour for shapes and text, else the paper.

import type { Layer, Page } from '../model/types';
import { rot } from './geometry';
import { assetUrl, loadImage } from './assets';

function toLocal(l: Layer, px: number, py: number): [number, number] {
  const [lx, ly] = rot(px - l.t.x, py - l.t.y, -l.t.rotation);
  let u = lx / l.t.scale + l.w / 2;
  const v = ly / l.t.scale + l.h / 2;
  if (l.t.flipX) u = l.w - u;
  return [u, v];
}

const rgbHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;

async function samplePixel(assetId: string, u: number, v: number): Promise<{ hex: string; alpha: number } | null> {
  const url = await assetUrl(assetId);
  if (!url) return null;
  const img = await loadImage(url);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, -Math.floor(u * img.naturalWidth), -Math.floor(v * img.naturalHeight));
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { hex: rgbHex(r, g, b), alpha: a };
}

export async function sampleColor(page: Page, px: number, py: number): Promise<string> {
  const check = async (l: Layer, x: number, y: number): Promise<string | null> => {
    if (l.hidden || l.opacity < 0.05) return null;
    const [u, v] = toLocal(l, x, y);
    if (u < 0 || v < 0 || u > l.w || v > l.h) return null;
    switch (l.kind) {
      case 'image': {
        const s = await samplePixel(l.assetId, u / l.w, v / l.h);
        return s && s.alpha > 40 ? s.hex : null;
      }
      case 'shape':
        return l.fill;
      case 'text':
        return l.color;
      case 'group':
        for (let i = l.children.length - 1; i >= 0; i--) {
          const c = await check(l.children[i], u - l.w / 2, v - l.h / 2);
          if (c) return c;
        }
        return null;
      default:
        return null;
    }
  };
  for (let i = page.layers.length - 1; i >= 0; i--) {
    const c = await check(page.layers[i], px, py);
    if (c) return c;
  }
  return page.paper.color;
}
