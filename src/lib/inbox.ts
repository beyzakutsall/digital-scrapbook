// Two ways images arrive without the file picker:
//  1. Android "Share → Scrapbook" (MainActivity copies them into scrapbook/inbox)
//  2. Canva packs: designs exported from Canva by Claude and committed to
//     public/packs/canva/, shipped inside the APK and imported once.

import { backend, isNative } from '../storage/backend';
import { useStore } from '../state/store';
import { importImage } from './assets';
import { bumpAssets } from './assetOps';
import { assetsRepo } from '../storage/repo';
import { importFromLink } from './linkImport';
import { stickersFromPin } from './pinSticker';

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
    const folderFor = (f: string, fallback = 'Shared') => {
      const tag = f.split('~')[0];
      return tag === 'canva' ? 'Canva' : tag === 'pinterest' ? 'Pinterest' : fallback;
    };
    for (const f of files) {
      if (f.endsWith('.link')) {
        // a shared link (e.g. a Pinterest pin): fetch the image behind it
        const text = await backend.readText(`inbox/${f}`);
        await backend.remove(`inbox/${f}`);
        if (text) {
          useStore.setState({ busy: 'Paylaşılan pin alınıyor…' });
          try {
            await importFromLink(text, /pin\.it|pinterest\./i.test(text) ? 'Pinterest' : folderFor(f));
            n++;
          } catch (e) {
            useStore.getState().notify(`Bu bağlantı alınamadı: ${(e as Error).message}`);
          } finally {
            useStore.setState({ busy: null });
          }
        }
        continue;
      }
      const blob = await backend.readBlob(`inbox/${f}`, mimeOf(f));
      if (blob) {
        try {
          const nice = f.replace(/^[a-z]+~/, '').replace(/^\d+_\d+_/, '');
          const folder = folderFor(f);
          const m = await importImage(new Blob([blob], { type: mimeOf(f) }), nice, folder === 'Canva' ? 'canva' : 'local', folder);
          if (folder === 'Pinterest') await stickersFromPin(m, useStore.getState().settings, (msg) => useStore.setState({ busy: msg }));
          useStore.setState({ busy: null });
          n++;
        } catch { /* unreadable format (e.g. HEIC on older WebViews) */ }
      }
      await backend.remove(`inbox/${f}`);
    }
    if (n) {
      bumpAssets();
      useStore.getState().notify(`${n} paylaşılan resim envantere eklendi`);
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
  useStore.getState().notify(`${fresh.length} Canva tasarımı Stickerlar → Canva klasörüne eklendi`);
}
