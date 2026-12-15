// Local-first storage. On the tablet everything is written to the app's private
// data directory through Capacitor Filesystem; in a desktop browser (for
// development) the same API is backed by IndexedDB.

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { createStore, del, get, keys, set } from 'idb-keyval';

export interface Backend {
  readText(path: string): Promise<string | null>;
  writeText(path: string, data: string): Promise<void>;
  readBlob(path: string, mime: string): Promise<Blob | null>;
  writeBlob(path: string, blob: Blob): Promise<void>;
  /** A URL an <img>/<audio> can load directly, without copying the bytes into JS. */
  urlFor(path: string, mime: string): Promise<string | null>;
  remove(path: string): Promise<void>;
  list(dir: string): Promise<string[]>;
  /** A URL the web view's local server serves straight from disk (native only). */
  fileUrl?(path: string): Promise<string | null>;
  exists(path: string): Promise<boolean>;
}

const ROOT = 'scrapbook';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

class NativeBackend implements Backend {
  private p(path: string) {
    return `${ROOT}/${path}`;
  }

  async readText(path: string) {
    try {
      const r = await Filesystem.readFile({ path: this.p(path), directory: Directory.Data, encoding: Encoding.UTF8 });
      return typeof r.data === 'string' ? r.data : await (r.data as Blob).text();
    } catch {
      return null;
    }
  }

  async writeText(path: string, data: string) {
    await Filesystem.writeFile({
      path: this.p(path), data, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true,
    });
  }

  async readBlob(path: string, mime: string) {
    try {
      const r = await Filesystem.readFile({ path: this.p(path), directory: Directory.Data });
      return typeof r.data === 'string' ? base64ToBlob(r.data, mime) : (r.data as Blob);
    } catch {
      return null;
    }
  }

  async writeBlob(path: string, blob: Blob) {
    await Filesystem.writeFile({
      path: this.p(path), data: await blobToBase64(blob), directory: Directory.Data, recursive: true,
    });
  }

  private blobUrls = new Map<string, string>();

  async urlFor(path: string, mime: string) {
    // Files are stored without an extension, so the local web server can't tell
    // their type. Raster images are sniffed fine; SVG, audio and fonts are not,
    // so those are handed to the page as in-memory blob URLs instead.
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(mime)) {
      const hit = this.blobUrls.get(path);
      if (hit) return hit;
      const b = await this.readBlob(path, mime);
      if (!b) return null;
      const url = URL.createObjectURL(new Blob([b], { type: mime }));
      this.blobUrls.set(path, url);
      return url;
    }
    try {
      const { uri } = await Filesystem.getUri({ path: this.p(path), directory: Directory.Data });
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  }

  async exists(path: string) {
    try {
      await Filesystem.stat({ path: this.p(path), directory: Directory.Data });
      return true;
    } catch {
      return false;
    }
  }

  async fileUrl(path: string) {
    try {
      const { uri } = await Filesystem.getUri({ path: this.p(path), directory: Directory.Data });
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  }

  async remove(path: string) {
    try {
      await Filesystem.deleteFile({ path: this.p(path), directory: Directory.Data });
    } catch { /* already gone */ }
  }

  async list(dir: string) {
    try {
      const r = await Filesystem.readdir({ path: this.p(dir), directory: Directory.Data });
      return r.files.map((f) => f.name);
    } catch {
      return [];
    }
  }
}

class WebBackend implements Backend {
  private store = createStore('scrapbook-db', 'files');
  private urls = new Map<string, string>();

  async readText(path: string) {
    const v = await get(path, this.store);
    return typeof v === 'string' ? v : null;
  }

  async writeText(path: string, data: string) {
    await set(path, data, this.store);
  }

  async readBlob(path: string) {
    const v = await get(path, this.store);
    return v instanceof Blob ? v : null;
  }

  async writeBlob(path: string, blob: Blob) {
    await set(path, blob, this.store);
    const old = this.urls.get(path);
    if (old) URL.revokeObjectURL(old);
    this.urls.delete(path);
  }

  async urlFor(path: string, mime: string) {
    const cached = this.urls.get(path);
    if (cached) return cached;
    const b = await this.readBlob(path);
    if (!b) return null;
    const url = URL.createObjectURL(b.type ? b : new Blob([b], { type: mime }));
    this.urls.set(path, url);
    return url;
  }

  async exists(path: string) {
    return (await get(path, this.store)) !== undefined;
  }

  async remove(path: string) {
    await del(path, this.store);
  }

  async list(dir: string) {
    const prefix = dir.endsWith('/') ? dir : `${dir}/`;
    const all = (await keys(this.store)) as string[];
    return all.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)).filter((k) => !k.includes('/'));
  }
}

export const isNative = Capacitor.isNativePlatform();
export const backend: Backend = isNative ? new NativeBackend() : new WebBackend();
export { blobToBase64, base64ToBlob };
