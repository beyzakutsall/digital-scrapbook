import { useStore } from '../state/store';
import { dropPoint, imageLayer } from '../model/factory';
import { importImage, pickFiles } from '../lib/assets';
import type { AssetMeta } from '../model/types';
import { bumpAssets } from '../lib/assetOps';

/** Drops an asset onto the current page, sized to a comfortable fraction of it. */
export function placeAsset(meta: AssetMeta, offset = 0) {
  const s = useStore.getState();
  const j = s.journal;
  if (!j) return;
  const w0 = meta.w ?? 600, h0 = meta.h ?? 600;
  const k = Math.min((j.pageW * 0.5) / w0, (j.pageH * 0.5) / h0, 1.5);
  const [cx, cy] = dropPoint(j);
  const l = imageLayer(meta.id, meta.name, Math.round(w0 * k), Math.round(h0 * k), cx + offset, cy + offset);
  s.addLayer(l);
}

export async function addImagesFromFiles(files: File[], source: AssetMeta['source'] = 'local', folder = 'Photos') {
  const s = useStore.getState();
  let i = 0;
  for (const f of files) {
    try {
      const meta = await importImage(f, f.name, source, folder);
      placeAsset(meta, i++ * 40);
    } catch (e) {
      s.notify((e as Error).message);
    }
  }
  bumpAssets();
}

export async function addImagesFromPicker() {
  const files = await pickFiles('image/*');
  if (files.length) await addImagesFromFiles(files);
}

/** Reads an image from the system clipboard (button) — paste events are handled globally too. */
export async function pasteFromClipboard() {
  const s = useStore.getState();
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const type = it.types.find((t) => t.startsWith('image/'));
      if (type) {
        const blob = await it.getType(type);
        await addImagesFromFiles([new File([blob], 'Pasted image', { type })], 'clipboard');
        return;
      }
    }
    s.notify('No image on the clipboard');
  } catch {
    s.notify('Clipboard access was blocked — try long-press → Paste');
  }
}
