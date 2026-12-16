// Icosa Gallery (icosa.gallery): the open home of the old Google Poly library and new
// uploads. No key needed. API: GET https://api.icosa.gallery/v1/assets?keywords&format=GLTF2
// &license=REMIXABLE&pageSize&pageToken → { assets: [...], nextPageToken }.

import { getBinary, getJson, type RemoteModel } from './http';
import { importParts } from '../loaders';
import { modelsRepo, type ModelMeta } from '../store';

const API = 'https://api.icosa.gallery/v1';

export const ICOSA_CATEGORIES: [string, string][] = [
  ['ANIMALS', 'Hayvanlar'], ['NATURE', 'Doğa'], ['FOOD', 'Yiyecek'], ['HOME', 'Ev'], ['OBJECTS', 'Nesneler'],
  ['TRANSPORT', 'Taşıtlar'], ['ARCHITECTURE', 'Yapılar'], ['ART', 'Sanat'], ['PEOPLE', 'İnsanlar'], ['PLACES', 'Yerler'],
];

interface Res { relativePath?: string; url: string; contentType?: string }
interface Fmt { formatType?: string; root?: Res; resources?: Res[]; isPreferredForDownload?: boolean }
interface Asset {
  assetId: string; displayName?: string; authorName?: string; license?: string; url?: string;
  thumbnail?: { url?: string }; triangleCount?: number; formats?: Fmt[];
}

const LICENSES: Record<string, string> = {
  CREATIVE_COMMONS_0: 'CC0 1.0', CREATIVE_COMMONS_BY: 'CC-BY', CREATIVE_COMMONS_BY_3_0: 'CC-BY 3.0', CREATIVE_COMMONS_BY_4_0: 'CC-BY 4.0',
};

function pickFormat(a: Asset): Fmt | null {
  const f = a.formats ?? [];
  return f.find((x) => x.formatType === 'GLB') ?? f.find((x) => x.formatType === 'GLTF2') ?? f.find((x) => x.formatType === 'GLTF') ?? f.find((x) => x.formatType === 'OBJ') ?? null;
}

export async function searchIcosa(q: string, o: { category?: string; page?: string } = {}): Promise<{ items: RemoteModel[]; next?: string }> {
  const p = new URLSearchParams({ format: 'GLTF2', license: 'REMIXABLE', pageSize: '30', orderBy: 'BEST' });
  if (q.trim()) p.set('keywords', q.trim());
  if (o.category) p.set('category', o.category);
  if (o.page) p.set('pageToken', o.page);
  const data = await getJson<{ assets?: Asset[]; nextPageToken?: string }>(`${API}/assets?${p}`);
  const items: RemoteModel[] = [];
  for (const a of data.assets ?? []) {
    const f = pickFormat(a);
    if (!f?.root?.url) continue;
    const license = LICENSES[a.license ?? ''] ?? a.license;
    const page = `https://icosa.gallery/view/${a.assetId}`;
    const name = a.displayName || 'Model';
    items.push({
      source: 'icosa', libId: `ic-${a.assetId}`, name, author: a.authorName, license, url: page,
      thumb: a.thumbnail?.url, tris: a.triangleCount,
      attribution: `${name} — ${a.authorName || 'Icosa Gallery'} (${license ?? 'CC'}) · ${page}`,
      ref: f,
    });
  }
  return { items, next: data.nextPageToken };
}

export async function downloadIcosa(r: RemoteModel): Promise<ModelMeta> {
  const have = await modelsRepo.get(r.libId);
  if (have) return have;
  const f = r.ref as Fmt;
  const root = f.root!;
  const files = new Map<string, string>();
  const rootName = root.relativePath || root.url.split('?')[0].split('/').pop() || 'model.gltf';
  files.set(rootName, root.url);
  for (const res of f.resources ?? []) if (res.relativePath) files.set(res.relativePath, res.url);
  const meta = await importParts(rootName, async (n) => {
    const u = files.get(n) ?? files.get(decodeURIComponent(n)) ?? [...files.entries()].find(([k]) => k.endsWith(n.split('/').pop()!))?.[1];
    if (!u) return null;
    try {
      return await getBinary(u);
    } catch {
      return null;
    }
  }, { name: r.name, source: 'icosa', author: r.author, license: r.license, url: r.url, attribution: r.attribution });
  // keep the id stable so the same model is never downloaded twice
  if (meta.id !== r.libId) {
    const buf = await modelsRepo.glb(meta.id);
    if (buf) {
      const { saveGlb } = await import('../loaders');
      await modelsRepo.remove(meta.id);
      return saveGlb(buf, { name: r.name, source: 'icosa', author: r.author, license: r.license, url: r.url, attribution: r.attribution }, r.libId);
    }
  }
  return meta;
}
