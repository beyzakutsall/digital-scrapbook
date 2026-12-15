// Content packs published in the repo (packs/index.json). New magic boxes and art can
// be added there and show up in the app without any update at all. The last copy is
// kept on the tablet for offline use.

import { CapacitorHttp } from '@capacitor/core';
import { backend, isNative } from '../storage/backend';
import type { MagicDef } from '../magic/examples';

const BASE = 'https://raw.githubusercontent.com/beyzakutsall/digital-scrapbook/main/packs/';

interface PackEntry extends Omit<MagicDef, 'code'> { file: string }
interface PackIndex { version: number; magic?: PackEntry[] }

async function getText(url: string): Promise<string> {
  if (isNative) {
    const r = await CapacitorHttp.get({ url, responseType: 'text' });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    return String(r.data);
  }
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

export async function packMagic(): Promise<PackEntry[]> {
  try {
    const text = await getText(`${BASE}index.json`);
    await backend.writeText('packs/index.json', text);
    return (JSON.parse(text) as PackIndex).magic ?? [];
  } catch {
    try {
      const cached = await backend.readText('packs/index.json');
      return cached ? ((JSON.parse(cached) as PackIndex).magic ?? []) : [];
    } catch {
      return [];
    }
  }
}

export async function packCode(e: PackEntry): Promise<string> {
  const key = `packs/${e.file}`;
  try {
    const code = await getText(BASE + e.file);
    await backend.writeText(key, code);
    return code;
  } catch {
    const cached = await backend.readText(key);
    if (cached) return cached;
    throw new Error('This pack item needs the internet the first time');
  }
}
