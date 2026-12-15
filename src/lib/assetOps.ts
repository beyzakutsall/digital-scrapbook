import { useStore } from '../state/store';
import { uid } from '../model/factory';
import type { AssetMeta, ImageLayer } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { loadImage } from './assets';
import { makeSticker, removeBackground, trimTransparent, type StickerOptions } from './imageOps';

export const FOLDERS = ['Stickers', 'Cutouts', 'Washi', 'Frames', 'Backgrounds', 'Photos', 'Canva', 'Pinterest', 'Shared'];

export const bumpAssets = () => useStore.setState((s) => ({ assetsVersion: s.assetsVersion + 1 }));

async function saveDerived(from: AssetMeta, blob: Blob, suffix: string, folder: string): Promise<AssetMeta> {
  const url = URL.createObjectURL(blob);
  const img = await loadImage(url);
  URL.revokeObjectURL(url);
  const meta: AssetMeta = {
    id: uid(), name: `${from.name} ${suffix}`.trim(), mime: 'image/png', kind: 'image',
    w: img.naturalWidth, h: img.naturalHeight, folder, tags: [...(from.tags ?? [])], source: 'generated', createdAt: Date.now(),
  };
  await assetsRepo.put(meta, blob);
  bumpAssets();
  return meta;
}

async function withBusy<T>(msg: string, fn: (set: (m: string) => void) => Promise<T>): Promise<T | null> {
  const set = (m: string) => useStore.setState({ busy: m });
  set(msg);
  try {
    return await fn(set);
  } catch (e) {
    console.error(e);
    useStore.getState().notify(`Something went wrong: ${(e as Error).message}`);
    return null;
  } finally {
    useStore.setState({ busy: null });
  }
}

export function cutOut(meta: AssetMeta) {
  return withBusy('Removing background…', async (set) => {
    const src = await assetsRepo.blob(meta.id, meta.mime);
    if (!src) throw new Error('image missing');
    const raw = await removeBackground(src, (p) => set(`Loading the cut-out model… ${p}%`));
    set('Tidying edges…');
    const url = URL.createObjectURL(raw);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    cv.getContext('2d')!.drawImage(img, 0, 0);
    const trimmed = trimTransparent(cv, 2);
    const blob = await new Promise<Blob>((r) => trimmed.toBlob((b) => r(b!), 'image/png'));
    return saveDerived(meta, blob, '(cut-out)', 'Cutouts');
  });
}

export function stickerize(meta: AssetMeta, opt: StickerOptions) {
  return withBusy('Making sticker…', async () => {
    const src = await assetsRepo.blob(meta.id, meta.mime);
    if (!src) throw new Error('image missing');
    // keep the border width proportional to the image size
    const scale = Math.max(meta.w ?? 800, meta.h ?? 800) / 800;
    const blob = await makeSticker(src, { ...opt, border: opt.border * scale, smooth: opt.smooth * scale });
    return saveDerived(meta, blob, '(sticker)', 'Stickers');
  });
}

/** Swap an image layer to a new asset, keeping its on-page size for the visible content. */
export function replaceLayerAsset(l: ImageLayer, next: AssetMeta) {
  const s = useStore.getState();
  const k = l.w / Math.max(1, l.h);
  const ratio = (next.w ?? 1) / Math.max(1, next.h ?? 1);
  const w = l.w, h = Math.round(w / ratio);
  s.updateLayer(l.id, { assetId: next.id, w, h: isFinite(h) ? h : l.w / k, outline: undefined } as Partial<ImageLayer>);
}

/** One-tap actions on the selected photo layer. */
export async function cutOutLayer(l: ImageLayer, sticker?: StickerOptions) {
  const meta = await assetsRepo.get(l.assetId);
  if (!meta) return;
  const cut = await cutOut(meta);
  if (!cut) return;
  const final = sticker ? await stickerize(cut, sticker) : cut;
  if (final) {
    replaceLayerAsset(l, final);
    useStore.getState().notify(sticker ? 'Sticker made ✂︎ (saved to Stickers)' : 'Background removed (saved to Cutouts)');
  }
}

export async function stickerizeLayer(l: ImageLayer, opt: StickerOptions) {
  const meta = await assetsRepo.get(l.assetId);
  if (!meta) return;
  const st = await stickerize(meta, opt);
  if (st) {
    replaceLayerAsset(l, st);
    useStore.getState().notify('Sticker made (saved to Stickers)');
  }
}

export const DEFAULT_STICKER: StickerOptions = { border: 14, color: '#ffffff', shadow: true, smooth: 3 };
