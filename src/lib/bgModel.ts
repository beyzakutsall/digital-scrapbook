// The background-removal model (~64 MB) ships inside the APK under bg/. Web updates
// don't carry it, so on the tablet it is copied once into app storage and loaded from
// there by every later bundle. If the copy is missing and the running bundle has no
// bg/ folder, the files are fetched from the repo's `bg-model` release instead.

import { CapacitorHttp } from '@capacitor/core';
import { backend, base64ToBlob, isNative } from '../storage/backend';

const DIR = 'bgmodel';
const RELEASE = 'https://github.com/beyzakutsall/digital-scrapbook/releases/download/bg-model/';

interface Resources { [k: string]: { chunks: { hash: string }[] } }

let installing: Promise<string> | null = null;

async function fromBundle(name: string): Promise<Blob | null> {
  try {
    const r = await fetch(new URL(`bg/${name}`, window.location.href));
    return r.ok ? await r.blob() : null;
  } catch {
    return null;
  }
}

async function fromRelease(name: string): Promise<Blob> {
  const r = await CapacitorHttp.get({ url: RELEASE + name, responseType: 'blob' });
  if (r.status >= 400) throw new Error(`model download failed (${r.status})`);
  return base64ToBlob(String(r.data), 'application/octet-stream');
}

async function install(onProgress?: (pct: number) => void): Promise<void> {
  const get = async (name: string) => (await fromBundle(name)) ?? (await fromRelease(name));
  const resBlob = await get('resources.json');
  const res = JSON.parse(await resBlob.text()) as Resources;
  const files = Object.values(res).flatMap((r) => r.chunks.map((c) => c.hash));
  let done = 0;
  for (const f of files) {
    if (!(await backend.exists(`${DIR}/${f}`))) await backend.writeBlob(`${DIR}/${f}`, await get(f));
    onProgress?.(Math.round((++done / files.length) * 100));
  }
  // written last: its presence means the copy is complete
  await backend.writeBlob(`${DIR}/resources.json`, resBlob);
}

/** Base URL the model loader should read from. */
export async function bgModelBase(onProgress?: (pct: number) => void): Promise<string> {
  if (!isNative) return new URL('bg/', window.location.href).href;
  installing ??= (async () => {
    if (!(await backend.exists(`${DIR}/resources.json`))) await install(onProgress);
    const url = await backend.fileUrl!(`${DIR}/resources.json`);
    return url!.replace(/resources\.json$/, '');
  })().catch((e) => {
    installing = null;
    throw e;
  });
  return installing;
}

/** Start copying the model in the background shortly after launch. */
export function prefetchBgModel() {
  if (!isNative) return;
  setTimeout(() => void bgModelBase().catch(() => undefined), 8000);
}
