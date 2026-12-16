import { useStore } from '../state/store';
import { uid } from '../model/factory';
import type { AssetMeta, ImageLayer } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { loadImage } from './assets';
import { remapCut } from './cutpath';
import { makeSticker, removeBackground, trimWithRect, type StickerOptions } from './imageOps';

export interface Crop { x: number; y: number; w: number; h: number; srcW: number; srcH: number }
const lastCrop = new Map<string, Crop>();

export const FOLDERS = ['Stickers', 'Cutouts', 'Washi', 'Frames', 'Backgrounds', 'Photos', 'Canva', 'Pinterest', 'Shared'];

export const bumpAssets = () => useStore.setState((s) => ({ assetsVersion: s.assetsVersion + 1 }));

export async function saveDerived(from: AssetMeta, blob: Blob, suffix: string, folder: string): Promise<AssetMeta> {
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
    useStore.getState().notify(`Bir şeyler ters gitti: ${(e as Error).message}`);
    return null;
  } finally {
    useStore.setState({ busy: null });
  }
}

export function cutOut(meta: AssetMeta) {
  return withBusy('Arka plan siliniyor…', async (set) => {
    const src = await assetsRepo.blob(meta.id, meta.mime);
    if (!src) throw new Error('resim bulunamadı');
    const raw = await removeBackground(src, (p) => set(`Loading the cut-out model… ${p}%`));
    set('Kenarlar düzeltiliyor…');
    const url = URL.createObjectURL(raw);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    cv.getContext('2d')!.drawImage(img, 0, 0);
    // ignore faint residue (shadows, steam) when deciding the new bounds
    const { canvas: trimmed, rect } = trimWithRect(cv, 2, 40);
    const blob = await new Promise<Blob>((r) => trimmed.toBlob((b) => r(b!), 'image/png'));
    const saved = await saveDerived(meta, blob, '(cut-out)', 'Cutouts');
    lastCrop.set(saved.id, { ...rect, srcW: cv.width, srcH: cv.height });
    return saved;
  });
}

export function stickerize(meta: AssetMeta, opt: StickerOptions) {
  return withBusy('Sticker yapılıyor…', async () => {
    const src = await assetsRepo.blob(meta.id, meta.mime);
    if (!src) throw new Error('resim bulunamadı');
    // keep the border width proportional to the image size
    const scale = Math.max(meta.w ?? 800, meta.h ?? 800) / 800;
    const blob = await makeSticker(src, { ...opt, border: opt.border * scale, smooth: opt.smooth * scale });
    return saveDerived(meta, blob, '(sticker)', 'Stickers');
  });
}

/** Swap an image layer to a new asset. If the new image is a crop of the old one,
 *  the layer shrinks and shifts so the subject stays exactly where it was. */
export function replaceLayerAsset(l: ImageLayer, next: AssetMeta, crop?: Crop) {
  const s = useStore.getState();
  if (crop) {
    const kx = l.w / crop.srcW, ky = l.h / crop.srcH;
    const w = crop.w * kx, h = crop.h * ky;
    // offset of the crop centre from the old centre, in layer space → page space
    let ox = (crop.x + crop.w / 2 - crop.srcW / 2) * kx * l.t.scale;
    const oy = (crop.y + crop.h / 2 - crop.srcH / 2) * ky * l.t.scale;
    if (l.t.flipX) ox = -ox;
    const a = (l.t.rotation * Math.PI) / 180;
    const dx = ox * Math.cos(a) - oy * Math.sin(a), dy = ox * Math.sin(a) + oy * Math.cos(a);
    // cut outlines stay where they were on the page
    const kept = l.cut || l.holes?.length
      ? remapCut(l, crop.x / crop.srcW, crop.y / crop.srcH, crop.w / crop.srcW, crop.h / crop.srcH) : {};
    s.updateLayer(l.id, {
      assetId: next.id, w, h, outline: undefined, t: { ...l.t, x: l.t.x + dx, y: l.t.y + dy }, ...kept,
    } as Partial<ImageLayer>);
    return;
  }
  const ratio = (next.w ?? 1) / Math.max(1, next.h ?? 1);
  s.updateLayer(l.id, { assetId: next.id, w: l.w, h: Math.round(l.w / ratio), outline: undefined } as Partial<ImageLayer>);
}

/** One-tap actions on the selected photo layer. */
export async function cutOutLayer(l: ImageLayer, sticker?: StickerOptions) {
  const meta = await assetsRepo.get(l.assetId);
  if (!meta) return;
  const cut = await cutOut(meta);
  if (!cut) return;
  const crop = lastCrop.get(cut.id);
  const final = sticker ? await stickerize(cut, sticker) : cut;
  if (final) {
    if (final === cut) replaceLayerAsset(l, final, crop);
    else {
      // sticker adds a border around the cut-out: keep the subject size, grow the box
      replaceLayerAsset(l, cut, crop);
      const after = useStore.getState().findLayer(l.id) as ImageLayer;
      const k = (final.w ?? 1) / Math.max(1, cut.w ?? 1);
      useStore.getState().updateLayer(l.id, { assetId: final.id, w: after.w * k, h: after.w * k * ((final.h ?? 1) / Math.max(1, final.w ?? 1)) } as Partial<ImageLayer>);
    }
    useStore.getState().notify(sticker ? 'Sticker hazır ✂︎ (Stickerlar klasöründe)' : 'Arka plan silindi (Kesikler klasöründe)');
  }
}

export async function stickerizeLayer(l: ImageLayer, opt: StickerOptions) {
  const meta = await assetsRepo.get(l.assetId);
  if (!meta) return;
  const st = await stickerize(meta, opt);
  if (st) {
    replaceLayerAsset(l, st);
    useStore.getState().notify('Sticker hazır (Stickerlar klasöründe)');
  }
}

export const DEFAULT_STICKER: StickerOptions = { border: 14, color: '#ffffff', shadow: true, smooth: 3 };
