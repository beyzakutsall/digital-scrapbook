import { useEffect, useState } from 'react';
import { uid } from '../model/factory';
import type { AssetMeta } from '../model/types';
import { assetsRepo } from '../storage/repo';

const urlCache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

export async function assetUrl(id: string): Promise<string | null> {
  const hit = urlCache.get(id);
  if (hit) return hit;
  let p = pending.get(id);
  if (!p) {
    p = (async () => {
      const meta = await assetsRepo.get(id);
      const url = await assetsRepo.url(id, meta?.mime ?? 'image/png');
      if (url) urlCache.set(id, url);
      return url;
    })();
    pending.set(id, p);
  }
  return p;
}

/** Drops a cached picture so the next use reads the (replaced) asset again. */
export function forgetAssetUrl(id: string) {
  const u = urlCache.get(id);
  if (u) URL.revokeObjectURL(u);
  urlCache.delete(id);
  pending.delete(id);
}

export function useAssetUrl(id: string | undefined) {
  const [url, setUrl] = useState<string | null>(id ? urlCache.get(id) ?? null : null);
  useEffect(() => {
    let alive = true;
    if (!id) return;
    void assetUrl(id).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [id]);
  return url;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not read that image.'));
    img.src = src;
  });
}

const MAX_SIDE = 2400;

/** Stores an image as an asset, scaling very large photos down so pages stay fast. */
export async function importImage(
  file: Blob, name: string, source: AssetMeta['source'] = 'local', folder?: string,
): Promise<AssetMeta> {
  const tmp = URL.createObjectURL(file);
  try {
    const img = await loadImage(tmp);
    let blob: Blob = file;
    let w = img.naturalWidth, h = img.naturalHeight;
    const isVector = file.type === 'image/svg+xml';
    if (!isVector && Math.max(w, h) > MAX_SIDE) {
      const k = MAX_SIDE / Math.max(w, h);
      w = Math.round(w * k);
      h = Math.round(h * k);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      cv.getContext('2d')!.drawImage(img, 0, 0, w, h);
      // keep transparency for PNG/WebP sources, JPEG for photos
      const keepAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif';
      blob = await new Promise<Blob>((r) => cv.toBlob((b) => r(b!), keepAlpha ? 'image/png' : 'image/jpeg', 0.9));
    }
    const meta: AssetMeta = {
      id: uid(), name: name.replace(/\.[^.]+$/, '') || 'Image', mime: blob.type || 'image/png', kind: 'image',
      w: w || 512, h: h || 512, source, folder, tags: [], createdAt: Date.now(),
    };
    await assetsRepo.put(meta, blob);
    return meta;
  } finally {
    URL.revokeObjectURL(tmp);
  }
}

export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

// ---------- custom fonts ----------
const loadedFonts = new Set<string>();

export async function registerFontAsset(meta: AssetMeta) {
  if (loadedFonts.has(meta.id)) return;
  const blob = await assetsRepo.blob(meta.id, meta.mime);
  if (!blob) return;
  const face = new FontFace(meta.name, await blob.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  loadedFonts.add(meta.id);
}

export async function registerAllCustomFonts() {
  const list = await assetsRepo.list();
  await Promise.all(list.filter((a) => a.kind === 'font').map((a) => registerFontAsset(a).catch(() => undefined)));
  return list.filter((a) => a.kind === 'font').map((a) => a.name);
}

export async function importFont(file: File): Promise<AssetMeta> {
  const meta: AssetMeta = {
    id: uid(), name: file.name.replace(/\.[^.]+$/, ''), mime: file.type || 'font/ttf', kind: 'font', createdAt: Date.now(),
  };
  await assetsRepo.put(meta, file);
  await registerFontAsset(meta);
  return meta;
}
