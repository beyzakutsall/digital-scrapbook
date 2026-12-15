// Textures for pop-up pieces (flowers, cards…): asset images rasterised to a canvas
// (crisp SVGs, capped size) and uploaded once. `get` returns at once; the image fills
// in when it has loaded and `onLoad` asks the stage for another frame.

import * as THREE from 'three';
import { assetUrl, loadImage } from '../lib/assets';
import type { PopupTextures } from './BookStage';

const MAX = 1024;

export class AssetTextures implements PopupTextures {
  private map = new Map<string, THREE.Texture>();
  onLoad: (() => void) | null = null;

  get(assetId: string): THREE.Texture {
    let t = this.map.get(assetId);
    if (t) return t;
    t = new THREE.Texture();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.map.set(assetId, t);
    const tex = t;
    void (async () => {
      const url = await assetUrl(assetId);
      if (!url) return;
      const img = await loadImage(url);
      const w0 = img.naturalWidth || 512, h0 = img.naturalHeight || 512;
      // SVGs rasterise at 2× their size for sharp petals, photos are capped
      const k = Math.min(MAX / Math.max(w0, h0), url.includes('svg') || img.src.startsWith('blob:') ? 2 : 1);
      const c = document.createElement('canvas');
      c.width = Math.max(2, Math.round(w0 * k));
      c.height = Math.max(2, Math.round(h0 * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      tex.image = c;
      tex.needsUpdate = true;
      this.onLoad?.();
    })().catch(() => undefined);
    return t;
  }

  dispose() {
    for (const t of this.map.values()) t.dispose();
    this.map.clear();
  }
}
