// Models published in the repo's packs/3d folder: they show up in the app without any
// update (the index is read from GitHub; the copy that shipped with the app is used offline).

import { backend } from '../../storage/backend';
import { getBinary, getJson, type RemoteModel } from './http';
import { saveGlb } from '../loaders';
import { modelsRepo, type ModelMeta } from '../store';

const REMOTE = 'https://raw.githubusercontent.com/beyzakutsall/digital-scrapbook/main/packs/';
const LOCAL = () => new URL('packs/', window.location.href).href;

interface Entry {
  id: string; file: string; thumb?: string; name: string; category?: string; tags?: string[];
  clips?: string[]; license?: string; author?: string; url?: string; attribution?: string;
}

let memo: { at: number; list: Entry[]; base: string } | null = null;

async function index(): Promise<{ list: Entry[]; base: string }> {
  if (memo && Date.now() - memo.at < 10 * 60 * 1000) return memo;
  for (const base of [REMOTE, LOCAL()]) {
    try {
      const data = await getJson<{ models?: Entry[] }>(`${base}3d/index.json`);
      const list = data.models ?? [];
      if (base === REMOTE) await backend.writeText('packs/3d-index.json', JSON.stringify(data)).catch(() => undefined);
      memo = { at: Date.now(), list, base };
      return memo;
    } catch { /* try the next place */ }
  }
  const cached = await backend.readText('packs/3d-index.json').catch(() => null);
  const list = cached ? ((JSON.parse(cached) as { models?: Entry[] }).models ?? []) : [];
  memo = { at: Date.now(), list, base: REMOTE };
  return memo;
}

const norm = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

export async function searchPacks(q: string, category?: string): Promise<RemoteModel[]> {
  const { list, base } = await index();
  const words = norm(q).split(/\s+/).filter(Boolean);
  return list
    .filter((e) => !category || e.category === category)
    .filter((e) => {
      const hay = norm([e.name, e.category ?? '', ...(e.tags ?? [])].join(' '));
      return words.every((w) => hay.includes(w));
    })
    .map((e) => ({
      source: 'pack' as const, libId: e.id, name: e.name, author: e.author, license: e.license, category: e.category,
      thumb: e.thumb ? base + e.thumb : undefined, url: e.url, animated: !!e.clips?.length, attribution: e.attribution,
      ref: { file: e.file, base, tags: e.tags },
    }));
}

export async function packCategories(): Promise<string[]> {
  const { list } = await index();
  return [...new Set(list.map((e) => e.category).filter((c): c is string => !!c))];
}

export async function downloadPack(r: RemoteModel): Promise<ModelMeta> {
  const have = await modelsRepo.get(r.libId);
  if (have) return have;
  const ref = r.ref as { file: string; base: string; tags?: string[] };
  let buf: ArrayBuffer;
  try {
    buf = await getBinary(ref.base + ref.file);
  } catch {
    buf = await getBinary(LOCAL() + ref.file);
  }
  return saveGlb(buf, {
    name: r.name, source: 'pack', author: r.author, license: r.license, url: r.url, attribution: r.attribution, category: r.category, tags: ref.tags,
  }, r.libId);
}
