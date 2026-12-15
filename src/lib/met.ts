// Public-domain artworks (CC0) from The Metropolitan Museum of Art's Open Access API:
// botanical prints, vintage illustrations, old photographs… ideal ephemera.

import { CapacitorHttp } from '@capacitor/core';
import { isNative } from '../storage/backend';

const API = 'https://collectionapi.metmuseum.org/public/collection/v1';

export interface Artwork { id: number; title: string; artist: string; date: string; thumb: string; full: string }

async function getJson<T>(url: string): Promise<T> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, responseType: 'json' });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export async function searchMet(q: string, page = 0, perPage = 24): Promise<{ items: Artwork[]; total: number }> {
  const s = await getJson<{ total: number; objectIDs: number[] | null }>(`${API}/search?hasImages=true&q=${encodeURIComponent(q)}`);
  const ids = (s.objectIDs ?? []).slice(page * perPage, page * perPage + perPage);
  const items: Artwork[] = [];
  // a few at a time, to be gentle with the museum's servers
  for (let i = 0; i < ids.length; i += 6) {
    const batch = await Promise.all(ids.slice(i, i + 6).map((id) =>
      getJson<{ objectID: number; title: string; artistDisplayName: string; objectDate: string; primaryImageSmall: string; primaryImage: string; isPublicDomain: boolean }>(`${API}/objects/${id}`).catch(() => null)));
    for (const o of batch) {
      if (o && o.isPublicDomain && o.primaryImageSmall) {
        items.push({ id: o.objectID, title: o.title, artist: o.artistDisplayName, date: o.objectDate, thumb: o.primaryImageSmall, full: o.primaryImage || o.primaryImageSmall });
      }
    }
  }
  return { items, total: s.total };
}
