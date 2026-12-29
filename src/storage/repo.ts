import type { AssetMeta, Journal, JournalSummary, Palette, PenType, RainbowMode } from '../model/types';
import { backend } from './backend';
import { migrate } from '../model/migrate';

// On-disk layout (inside the app's private data folder):
//   journals/<id>.json     full journal document
//   assets/index.json      AssetMeta[]
//   blobs/<assetId>        raw bytes for images / fonts / audio
//   palettes.json          Palette[] (user palettes)
//   settings.json

const JOURNALS = 'journals';
const ASSET_INDEX = 'assets/index.json';

async function readJson<T>(path: string, fallback: T): Promise<T> {
  const s = await backend.readText(path);
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export function summarize(j: Journal): JournalSummary {
  return {
    id: j.id, title: j.title, cover: j.cover, layout: j.layout, pageW: j.pageW, pageH: j.pageH,
    pageCount: j.pages.length, updatedAt: j.updatedAt,
  };
}

export const journalsRepo = {
  async list(): Promise<JournalSummary[]> {
    const files = (await backend.list(JOURNALS)).filter((f) => f.endsWith('.json'));
    const out: JournalSummary[] = [];
    for (const f of files) {
      const j = await readJson<Journal | null>(`${JOURNALS}/${f}`, null);
      if (j) out.push(summarize(j));
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async load(id: string) {
    const j = await readJson<Journal | null>(`${JOURNALS}/${id}.json`, null);
    return j ? migrate(j) : null;
  },
  async save(j: Journal) {
    await backend.writeText(`${JOURNALS}/${j.id}.json`, JSON.stringify(j));
  },
  async remove(id: string) {
    await backend.remove(`${JOURNALS}/${id}.json`);
  },
};

let assetIndexCache: AssetMeta[] | null = null;

export const assetsRepo = {
  async list(): Promise<AssetMeta[]> {
    if (!assetIndexCache) assetIndexCache = await readJson<AssetMeta[]>(ASSET_INDEX, []);
    return assetIndexCache;
  },
  async get(id: string) {
    return (await this.list()).find((a) => a.id === id) ?? null;
  },
  async put(meta: AssetMeta, blob: Blob) {
    await backend.writeBlob(`blobs/${meta.id}`, blob);
    const list = (await this.list()).filter((a) => a.id !== meta.id);
    list.unshift(meta);
    assetIndexCache = list;
    await backend.writeText(ASSET_INDEX, JSON.stringify(list));
  },
  async updateMeta(meta: AssetMeta) {
    const list = (await this.list()).map((a) => (a.id === meta.id ? meta : a));
    assetIndexCache = list;
    await backend.writeText(ASSET_INDEX, JSON.stringify(list));
  },
  async remove(id: string) {
    await backend.remove(`blobs/${id}`);
    assetIndexCache = (await this.list()).filter((a) => a.id !== id);
    await backend.writeText(ASSET_INDEX, JSON.stringify(assetIndexCache));
  },
  blob(id: string, mime: string) {
    return backend.readBlob(`blobs/${id}`, mime);
  },
  url(id: string, mime: string) {
    return backend.urlFor(`blobs/${id}`, mime);
  },
  /** Used by backup restore after the blob files were written directly. */
  async replaceIndex(list: AssetMeta[]) {
    assetIndexCache = list;
    await backend.writeText(ASSET_INDEX, JSON.stringify(list));
  },
};

export const palettesRepo = {
  list: () => readJson<Palette[]>('palettes.json', []),
  save: (p: Palette[]) => backend.writeText('palettes.json', JSON.stringify(p)),
};

export interface Settings {
  stylusOnly: boolean;      // with a pen: fingers only pan/zoom, never draw or move
  recentColors: string[];
  folders: string[];        // custom asset-inventory folders
  importedPack: string[];   // Canva pack items already imported
  showcaseMade: boolean;
  sound: boolean;           // off by default; Settings → Sound
  soundVolume: number;      // 0..1
  haptics: boolean;
  quality: 'high' | 'balanced' | 'battery';
  autoUpdate: boolean;      // download web updates automatically
  showcaseVersion: number;  // last showcase journal generation installed
  canvaProxy: string;       // base URL of the Canva sign-in helper (optional)
  pen: PenSettings;
  lastFont: string;          // the font new text boxes start with
  devStats: boolean;         // frame time + texture memory counter while reading
  polyPizzaKey: string;      // the user's own Poly Pizza API key (3D model search)
  pinStickers: 'off' | 'cut' | 'sticker';  // pins that arrive become stickers (cut out, optionally with a white edge)
  pinSplit: boolean;         // a pin full of elements is split into one sticker per piece
  elementsVersion: number;   // version of the built-in realistic element pack copied into the inventory
}

export interface PenSettings {
  type: PenType;
  color: string;
  size: number;
  opacity: number;
  rainbow: RainbowMode | null;
  sizes: Partial<Record<PenType, number>>;   // remembered width per pen
}

export const DEFAULT_SETTINGS: Settings = {
  stylusOnly: false, recentColors: [], folders: [], importedPack: [], showcaseMade: false,
  sound: false, soundVolume: 0.7, haptics: true, quality: 'high', autoUpdate: true, showcaseVersion: 1, canvaProxy: '',
  pen: { type: 'gel', color: '#2b2b2b', size: 7, opacity: 1, rainbow: null, sizes: {} },
  lastFont: 'Caveat',
  devStats: false,
  polyPizzaKey: '',
  pinStickers: 'cut',
  pinSplit: true,
  elementsVersion: 0,
};

export const settingsRepo = {
  load: async () => ({ ...DEFAULT_SETTINGS, ...(await readJson<Partial<Settings>>('settings.json', {})) }),
  save: (s: Settings) => backend.writeText('settings.json', JSON.stringify(s)),
};
