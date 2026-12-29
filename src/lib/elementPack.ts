// The app's own realistic scrapbook elements (tools/elements: built in code and
// photographed in a studio there, original and free to use). They ship in
// public/elements; on start they are copied into the inventory once per pack version,
// and the Showcase's older drawings and the fasteners are swapped for the new pictures.

import type { AssetMeta } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { forgetAssetUrl } from './assets';

interface PackFile { assetId: string; file: string; name: string; folder: string; tags: string[]; w: number; h: number }
interface PackIndex { version: number; items: PackFile[]; replace: PackFile[]; fx: PackFile[] }

const url = (p: string) => new URL(`elements/${p}`, window.location.href).toString();

/** Copies the element pack into the inventory if the installed one is older. Returns the version installed. */
export async function syncElementPack(installed: number): Promise<number | null> {
  let idx: PackIndex;
  try {
    const r = await fetch(url('index.json'));
    if (!r.ok) return null;
    idx = await r.json();
  } catch {
    return null;
  }
  if (installed >= idx.version) return null;
  for (const f of [...idx.items, ...idx.replace, ...idx.fx]) {
    try {
      const blob = await (await fetch(url(f.file))).blob();
      const meta: AssetMeta = {
        id: f.assetId, name: f.name, mime: 'image/webp', kind: 'image', w: f.w, h: f.h, folder: f.folder,
        tags: f.tags, source: 'generated', createdAt: Date.now(),
      };
      await assetsRepo.put(meta, blob);
      forgetAssetUrl(f.assetId);
    } catch (e) {
      console.warn('element pack', f.file, e);
    }
  }
  return idx.version;
}
