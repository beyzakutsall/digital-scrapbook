// Poly Pizza (poly.pizza): thousands of free low-poly models, CC0 or CC-BY. Needs a free
// API key (poly.pizza → Settings → API), entered once in Ayarlar → 3D modeller.
// API v1.1: GET /search/{keyword}?Limit&Page&Category&License&Animated, header X-Auth-Token.

import { getBinary, getJson, type RemoteModel } from './http';
import { saveGlb } from '../loaders';
import { modelsRepo, type ModelMeta } from '../store';

const API = 'https://api.poly.pizza/v1.1';

/** Poly Pizza's categories (ids 0–11), named in Turkish. */
export const PP_CATEGORIES: [number, string][] = [
  [0, 'Yiyecek'], [1, 'Ufak tefek'], [3, 'Taşıtlar'], [4, 'Mobilya'], [5, 'Nesneler'], [6, 'Doğa'],
  [7, 'Hayvanlar'], [8, 'Yapılar'], [9, 'İnsanlar'], [10, 'Sahneler'], [11, 'Diğer'],
];

type Rec = Record<string, unknown>;
const field = (o: Rec, ...names: string[]) => {
  for (const n of names) if (o[n] != null) return o[n];
  return undefined;
};

function licence(v: unknown): string {
  const t = String(typeof v === 'object' && v ? field(v as Rec, 'Name', 'name', 'Title') ?? '' : v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t === '1' || t.startsWith('CC0')) return 'CC0 1.0';
  if (t === '0' || t.startsWith('CCBY')) return 'CC-BY 4.0';
  return String(v ?? '');
}

function toRemote(m: Rec): RemoteModel | null {
  const id = String(field(m, 'ID', 'Id', 'id') ?? '');
  const download = field(m, 'Download', 'download') as string | undefined;
  if (!id || !download) return null;
  const creator = field(m, 'Creator', 'creator');
  const author = typeof creator === 'object' && creator ? String(field(creator as Rec, 'Username', 'Name', 'username') ?? '') : String(creator ?? '');
  const name = String(field(m, 'Title', 'title') ?? id);
  const license = licence(field(m, 'Licence', 'License', 'licence', 'license'));
  const url = `https://poly.pizza/m/${encodeURIComponent(id)}`;
  return {
    source: 'polypizza', libId: `pp-${id}`, name, author, license, url,
    thumb: field(m, 'Thumbnail', 'thumbnail') as string | undefined,
    animated: !!field(m, 'Animated', 'animated'),
    tris: Number(field(m, 'Tri Count', 'TriCount', 'TriangleCount') ?? 0) || undefined,
    category: field(m, 'Category', 'category') != null ? String(field(m, 'Category', 'category')) : undefined,
    attribution: (field(m, 'Attribution', 'attribution') as string | undefined)
      ?? `${name} — ${author || 'Poly Pizza'} (${license}) · ${url}`,
    ref: { download },
  };
}

export async function searchPolyPizza(key: string, q: string, o: { category?: number; animated?: boolean; page?: number } = {}): Promise<RemoteModel[]> {
  if (!key) throw new Error('Poly Pizza için Ayarlar’a API anahtarı ekle');
  const p = new URLSearchParams({ Limit: '32', Page: String(o.page ?? 0) });
  if (o.category != null) p.set('Category', String(o.category));
  if (o.animated) p.set('Animated', '1');
  const path = q.trim() ? `/search/${encodeURIComponent(q.trim())}` : '/search';
  const data = await getJson<Rec>(`${API}${path}?${p}`, { 'X-Auth-Token': key });
  const list = (field(data, 'results', 'Results') as Rec[] | undefined) ?? [];
  return list.map(toRemote).filter((x): x is RemoteModel => !!x);
}

export async function downloadPolyPizza(r: RemoteModel): Promise<ModelMeta> {
  const have = await modelsRepo.get(r.libId);
  if (have) return have;
  const buf = await getBinary((r.ref as { download: string }).download);
  return saveGlb(buf, {
    name: r.name, source: 'polypizza', author: r.author, license: r.license, url: r.url, attribution: r.attribution, category: r.category,
  }, r.libId);
}
