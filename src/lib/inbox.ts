// Two ways images arrive without the file picker:
//  1. Android "Share → Scrapbook" (MainActivity copies them into scrapbook/inbox)
//  2. Canva packs: designs exported from Canva by Claude and committed to
//     public/packs/canva/, shipped inside the APK and imported once.

import { backend, isNative } from '../storage/backend';
import { useStore } from '../state/store';
import { importImage } from './assets';
import { bumpAssets } from './assetOps';
import { assetsRepo } from '../storage/repo';

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
  heic: 'image/heic',
};
const mimeOf = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'image/png';

let checking = false;

export async function collectInbox() {
  if (!isNative || checking) return;
  checking = true;
  try {
    const files = await backend.list('inbox');
    let n = 0;
    for (const f of files) {
      const blob = await backend.readBlob(`inbox/${f}`, mimeOf(f));
      if (blob) {
        try {
          const nice = f.replace(/^\d+_\d+_/, '');
          await importImage(new Blob([blob], { type: mimeOf(f) }), nice, 'local', 'Shared');
          n++;
        } catch { /* unreadable format (e.g. HEIC on older WebViews) */ }
      }
      await backend.remove(`inbox/${f}`);
    }
    if (n) {
      bumpAssets();
      useStore.getState().notify(`${n} shared image${n > 1 ? 's' : ''} added to Stickers → Shared`);
    }
  } finally {
    checking = false;
  }
}

interface PackItem { id: string; file: string; name: string; tags?: string[] }

export async function syncCanvaPack() {
  let items: PackItem[];
  try {
    const res = await fetch(new URL('packs/canva/manifest.json', window.location.href));
    if (!res.ok) return;
    items = (await res.json()).items ?? [];
  } catch {
    return;
  }
  const done = new Set(useStore.getState().settings.importedPack);
  const fresh = items.filter((i) => !done.has(i.id));
  if (!fresh.length) return;
  for (const it of fresh) {
    try {
      const blob = await (await fetch(new URL(`packs/canva/${it.file}`, window.location.href))).blob();
      const meta = await importImage(blob, it.name, 'canva', 'Canva');
      if (it.tags?.length) await assetsRepo.updateMeta({ ...meta, tags: it.tags });
      done.add(it.id);
    } catch { /* skip broken item */ }
  }
  useStore.getState().updateSettings({ importedPack: [...done] });
  bumpAssets();
  useStore.getState().notify(`${fresh.length} Canva design${fresh.length > 1 ? 's' : ''} added to Stickers → Canva`);
}
