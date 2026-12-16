// Soft shadows under pieces that stand off the page. A piece's own outline, blurred and
// darkened, is laid on the paper below it, pushed away from the light by its height —
// the same rule the DOM pages use, so a pop-dot looks the same at rest and mid-turn.

import * as THREE from 'three';

const made = new WeakMap<HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

/** A blurred, black silhouette of `src` (blur in source pixels, rounded to steps of 2). */
export function shadowCanvas(src: HTMLCanvasElement, blur: number): HTMLCanvasElement {
  const b = Math.max(1, Math.round(blur / 2) * 2);
  let byBlur = made.get(src);
  if (!byBlur) made.set(src, (byBlur = new Map()));
  const hit = byBlur.get(b);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.filter = `blur(${b}px)`;
  g.drawImage(src, 0, 0);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#28190a';
  g.fillRect(0, 0, c.width, c.height);
  byBlur.set(b, c);
  return c;
}

export function shadowMaterial(src: HTMLCanvasElement, blur: number, opacity: number) {
  const t = new THREE.CanvasTexture(shadowCanvas(src, blur));
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false });
}
