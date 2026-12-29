// Import an image from a link: a Pinterest pin (pinterest.com/pin/…, pin.it/…),
// any web page with an og:image, or a direct image URL. On the tablet requests go
// through Capacitor's native HTTP, so websites' CORS rules don't get in the way.

import { useStore } from '../state/store';
import { stickersFromPin } from './pinSticker';
import { CapacitorHttp } from '@capacitor/core';
import { isNative, base64ToBlob } from '../storage/backend';
import { importImage } from './assets';
import { bumpAssets } from './assetOps';
import type { AssetMeta } from '../model/types';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36';

async function getText(url: string): Promise<{ text: string; url: string; type: string }> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, headers: { 'User-Agent': UA, Accept: 'text/html,image/*' }, responseType: 'text' });
    const type = String(r.headers['Content-Type'] ?? r.headers['content-type'] ?? '');
    return { text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data), url: r.url || url, type };
  }
  const r = await fetch(url);
  return { text: await r.text(), url: r.url, type: r.headers.get('content-type') ?? '' };
}

export async function getBlob(url: string): Promise<Blob> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, headers: { 'User-Agent': UA }, responseType: 'blob' });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    const type = String(r.headers['Content-Type'] ?? r.headers['content-type'] ?? 'image/jpeg').split(';')[0];
    return base64ToBlob(String(r.data), type);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.blob();
}

const looksLikeImage = (u: string) => /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(u);

function findImageInHtml(html: string, base: string): { image: string | null; title: string | null } {
  const meta = (prop: string) => {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
    return html.match(re)?.[1] ?? html.match(re2)?.[1] ?? null;
  };
  let image = meta('og:image') ?? meta('twitter:image') ?? meta('og:image:url');
  if (!image) {
    // Pinterest pages also embed the original in their JSON blobs
    const m = html.match(/https:\/\/i\.pinimg\.com\/originals\/[^"'\s\\]+/) ?? html.match(/https:\/\/i\.pinimg\.com\/736x\/[^"'\s\\]+/);
    image = m?.[0] ?? null;
  }
  const title = meta('og:title') ?? html.match(/<title>([^<]+)<\/title>/i)?.[1] ?? null;
  return { image: image ? new URL(image.replace(/&amp;/g, '&'), base).href : null, title };
}

export function extractUrl(text: string): string | null {
  return text.match(/https?:\/\/[^\s"'<>]+/)?.[0] ?? null;
}

/** Downloads the image behind a link into the inventory. */
export async function importFromLink(link: string, folder = 'Pinterest'): Promise<AssetMeta> {
  const url = extractUrl(link) ?? link;
  let imageUrl = url;
  let name = 'Pinned image';
  if (!looksLikeImage(url)) {
    const page = await getText(url);
    if (page.type.startsWith('image/')) {
      imageUrl = page.url;
    } else {
      const found = findImageInHtml(page.text, page.url);
      if (!found.image) throw new Error('Bu bağlantıda resim bulunamadı.');
      imageUrl = found.image;
      if (found.title) name = found.title.replace(/\s*\|\s*Pinterest.*$/i, '').slice(0, 60);
    }
  }
  // Pinterest serves resized copies; try the full-size original first.
  const candidates = /i\.pinimg\.com\/\d+x\//.test(imageUrl)
    ? [imageUrl.replace(/\/\d+x\//, '/originals/'), imageUrl]
    : [imageUrl];
  let blob: Blob | null = null;
  for (const c of candidates) {
    try {
      blob = await getBlob(c);
      if (blob.size > 0) break;
    } catch { /* try next */ }
  }
  if (!blob) throw new Error('Resim indirilemedi.');
  const meta = await importImage(blob, name, 'local', folder);
  bumpAssets();
  if (folder === 'Pinterest') {
    const st = useStore.getState();
    const made = await stickersFromPin(meta, st.settings, (m) => useStore.setState({ busy: m }));
    if (made.length) st.notify(made.length > 1 ? `Pinden ${made.length} sticker çıktı (Stickerlar klasöründe)` : 'Pin sticker oldu (Stickerlar klasöründe)');
  }
  return meta;
}
