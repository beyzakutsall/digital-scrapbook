// Over-the-air web updates. The APK only ships a native shell; the app itself is a web
// bundle that GitHub Actions publishes to the `web-latest` release on every push:
//   manifest.json  { build, version, bundle, sha256, minNative, notes, builtAt }
//   web-<build>.zip
// The app checks the manifest, downloads newer bundles, verifies the SHA-256 and switches
// to them on the next launch. If a new bundle doesn't call ready() within 10 s it rolls back.

import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { isNative } from '../storage/backend';

const REPO = 'beyzakutsall/digital-scrapbook';
const MANIFEST_URL = `https://github.com/${REPO}/releases/download/web-latest/manifest.json`;
const CHECK_EVERY_MS = 30 * 60 * 1000;

export interface Manifest {
  build: number;
  version: string;
  bundle: string;
  sha256: string;
  minNative: number;
  notes: string;
  builtAt: string;
}

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'current' }
  | { kind: 'downloading'; manifest: Manifest; pct: number }
  | { kind: 'ready'; manifest: Manifest }           // downloaded; applies on restart
  | { kind: 'needs-apk'; manifest: Manifest }        // a newer native shell is required
  | { kind: 'error'; message: string };

type Listener = (s: UpdateState) => void;
let state: UpdateState = { kind: 'idle' };
const listeners = new Set<Listener>();
let lastCheck = 0;
let busy = false;

function emit(s: UpdateState) {
  state = s;
  listeners.forEach((l) => l(s));
}
export const getUpdateState = () => state;
export function onUpdateState(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const currentBuild = () => __BUILD__;

/** Native shell info: versionName is "<nativeLevel>.<apkBuild>". */
export async function nativeInfo() {
  if (!isNative) return { level: 99, apkBuild: 0, version: 'web' };
  const info = await App.getInfo();
  const [lvl] = info.version.split('.');
  return { level: Number(lvl) || 1, apkBuild: Number(info.build) || 0, version: info.version };
}

/** Call once the UI has rendered: confirms the running bundle works (cancels rollback). */
export async function markReady() {
  if (!isNative) return;
  try {
    const r = await LiveUpdate.ready();
    // A freshly installed APK may be newer than a bundle downloaded before it.
    // Then drop back to the APK's own bundle so we never run older code.
    const { apkBuild } = await nativeInfo();
    if (r.currentBundleId && apkBuild > __BUILD__) {
      await LiveUpdate.reset();
      await LiveUpdate.reload();
    }
  } catch (e) {
    console.warn('live update ready()', e);
  }
}

async function fetchManifest(): Promise<Manifest> {
  const url = `${MANIFEST_URL}?t=${Date.now()}`;
  const r = await CapacitorHttp.get({ url, responseType: 'json', headers: { Accept: 'application/json' } });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
  return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Manifest;
}

export async function checkForUpdate(force = false): Promise<UpdateState> {
  if (!isNative) {
    emit({ kind: 'current' });
    return state;
  }
  if (busy || (!force && Date.now() - lastCheck < CHECK_EVERY_MS)) return state;
  busy = true;
  lastCheck = Date.now();
  emit({ kind: 'checking' });
  try {
    const m = await fetchManifest();
    if (!m.build || m.build <= __BUILD__) {
      emit({ kind: 'current' });
      return state;
    }
    const native = await nativeInfo();
    if (m.minNative > native.level) {
      emit({ kind: 'needs-apk', manifest: m });
      return state;
    }
    const bundleId = `b${m.build}`;
    const { bundleIds } = await LiveUpdate.getBundles();
    if (!bundleIds.includes(bundleId)) {
      emit({ kind: 'downloading', manifest: m, pct: 0 });
      const sub = await LiveUpdate.addListener('downloadBundleProgress', (e: { progress?: number }) => {
        emit({ kind: 'downloading', manifest: m, pct: Math.round((e.progress ?? 0) * 100) });
      });
      try {
        const url = `https://github.com/${REPO}/releases/download/web-latest/${m.bundle}`;
        await LiveUpdate.downloadBundle({ url, bundleId, checksum: m.sha256 });
      } finally {
        await sub.remove();
      }
    }
    await LiveUpdate.setNextBundle({ bundleId });
    emit({ kind: 'ready', manifest: m });
  } catch (e) {
    emit({ kind: 'error', message: (e as Error).message ?? String(e) });
  } finally {
    busy = false;
  }
  return state;
}

/** Apply a downloaded update right now. */
export async function applyNow() {
  if (isNative) await LiveUpdate.reload();
}

/** Throw away downloaded updates and go back to the bundle inside the APK. */
export async function resetToApk() {
  if (!isNative) return;
  await LiveUpdate.reset();
  await LiveUpdate.reload();
}
