// The 3D library on the tablet: every model is kept as one .glb file (whatever it came
// in as) with a small picture and where it came from, so it opens offline and its
// author is always credited.

import { backend } from '../storage/backend';

export type ModelSource = 'polypizza' | 'icosa' | 'pack' | 'file' | 'url' | 'builtin';

export interface ModelMeta {
  id: string;
  name: string;
  source: ModelSource;
  author?: string;
  /** e.g. "CC0 1.0", "CC-BY 4.0" */
  license?: string;
  /** Where the model lives online (its page), for the credit line. */
  url?: string;
  /** Ready-made credit line shown under the model. */
  attribution?: string;
  /** Names of the animations inside the file. */
  clips: string[];
  /** Triangle count, for the performance hint. */
  tris?: number;
  bytes: number;
  category?: string;
  tags?: string[];
  createdAt: number;
}

const INDEX = 'models/index.json';
let cache: ModelMeta[] | null = null;
const listeners = new Set<() => void>();

export const onModelsChanged = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
const changed = () => listeners.forEach((f) => f());

export const modelsRepo = {
  async list(): Promise<ModelMeta[]> {
    if (!cache) {
      try {
        const t = await backend.readText(INDEX);
        cache = t ? (JSON.parse(t) as ModelMeta[]) : [];
      } catch {
        cache = [];
      }
    }
    return cache;
  },
  async get(id: string) {
    return (await this.list()).find((m) => m.id === id) ?? null;
  },
  async put(meta: ModelMeta, glb: Blob, thumb?: Blob | null) {
    await backend.writeBlob(`models/${meta.id}.glb`, glb);
    if (thumb) await backend.writeBlob(`models/${meta.id}.png`, thumb);
    cache = [meta, ...(await this.list()).filter((m) => m.id !== meta.id)];
    await backend.writeText(INDEX, JSON.stringify(cache));
    changed();
  },
  async setThumb(id: string, thumb: Blob) {
    await backend.writeBlob(`models/${id}.png`, thumb);
    thumbUrls.delete(id);
    changed();
  },
  async remove(id: string) {
    await backend.remove(`models/${id}.glb`).catch(() => undefined);
    await backend.remove(`models/${id}.png`).catch(() => undefined);
    cache = (await this.list()).filter((m) => m.id !== id);
    await backend.writeText(INDEX, JSON.stringify(cache));
    changed();
  },
  async glb(id: string): Promise<ArrayBuffer | null> {
    try {
      const b = await backend.readBlob(`models/${id}.glb`, 'model/gltf-binary');
      return b ? await b.arrayBuffer() : null;
    } catch {
      return null;
    }
  },
  async thumbUrl(id: string): Promise<string | null> {
    const hit = thumbUrls.get(id);
    if (hit) return hit;
    try {
      if (!(await backend.exists(`models/${id}.png`))) return null;
      const u = await backend.urlFor(`models/${id}.png`, 'image/png');
      if (!u) return null;
      thumbUrls.set(id, u);
      return u;
    } catch {
      return null;
    }
  },
};
const thumbUrls = new Map<string, string>();

/** The credit line for a model, or null when none is needed (it is the owner's own). */
export function creditLine(m: Pick<ModelMeta, 'name' | 'author' | 'license' | 'source' | 'attribution'>) {
  if (m.attribution) return m.attribution;
  if (m.source === 'file' || m.source === 'builtin') return null;
  const who = m.author ? ` — ${m.author}` : '';
  const lic = m.license ? ` (${m.license})` : '';
  const where = m.source === 'polypizza' ? ' · Poly Pizza' : m.source === 'icosa' ? ' · Icosa Gallery' : '';
  return `${m.name}${who}${lic}${where}`;
}
