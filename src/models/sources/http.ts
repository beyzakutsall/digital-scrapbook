// Network for the model sources. On the tablet requests go through Capacitor's native
// HTTP, so the sites' CORS rules don't get in the way; in a browser it is plain fetch.

import { CapacitorHttp } from '@capacitor/core';
import { isNative, base64ToBlob } from '../../storage/backend';

export async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, headers: { Accept: 'application/json', ...headers }, responseType: 'json' });
    if (r.status >= 400) throw new HttpError(r.status);
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T;
  }
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers } });
  if (!r.ok) throw new HttpError(r.status);
  return (await r.json()) as T;
}

export async function getBinary(url: string, headers: Record<string, string> = {}): Promise<ArrayBuffer> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, headers, responseType: 'blob' });
    if (r.status >= 400) throw new HttpError(r.status);
    return base64ToBlob(String(r.data), 'application/octet-stream').arrayBuffer();
  }
  const r = await fetch(url, { headers });
  if (!r.ok) throw new HttpError(r.status);
  return r.arrayBuffer();
}

export class HttpError extends Error {
  status: number;
  constructor(status: number) {
    super(status === 401 || status === 403 ? 'Anahtar kabul edilmedi' : status === 429 ? 'Çok sık istek — biraz bekle' : `Sunucu hatası (${status})`);
    this.status = status;
  }
}

/** What every source returns for a search. */
export interface RemoteModel {
  source: 'polypizza' | 'icosa' | 'pack';
  /** The id the model gets in the library (the same model is only downloaded once). */
  libId: string;
  name: string;
  author?: string;
  license?: string;
  thumb?: string;
  url?: string;
  animated?: boolean;
  tris?: number;
  category?: string;
  attribution?: string;
  /** Source-specific data needed to download it. */
  ref: unknown;
}
