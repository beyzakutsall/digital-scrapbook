// Canva picker (Canva Connect API). Only designs you pick are ever fetched: you sign
// in once, browse your own designs here, tap one, and it is exported as a PNG and
// added to the page. A tiny helper service (canva-proxy/, deploy once to Vercel) holds
// the integration's client secret and sends Canva's sign-in back to the app through
// the scrapbook:// link.

import { CapacitorHttp } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { InAppBrowser } from '@capacitor/inappbrowser';
import { isNative } from '../storage/backend';
import { useStore } from '../state/store';

const API = 'https://api.canva.com/rest/v1';

export interface CanvaDesign { id: string; title: string; thumb: string | null; pages: number }

interface Tokens { access: string; refresh: string; expires: number }

const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function proxy() {
  const p = useStore.getState().settings.canvaProxy.trim().replace(/\/+$/, '');
  if (!p) throw new Error('Önce Canva yardımcı adresini gir (Fotoğraf → Canva).');
  return p;
}

function tokens(): Tokens | null {
  try {
    const raw = localStorage.getItem('canva.tokens');
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}
function saveTokens(t: Tokens | null) {
  try {
    if (t) localStorage.setItem('canva.tokens', JSON.stringify(t));
    else localStorage.removeItem('canva.tokens');
  } catch { /* private mode */ }
}

export const canvaSignedIn = () => !!tokens();
export const canvaSignOut = () => saveTokens(null);

async function http<T>(method: 'GET' | 'POST', url: string, body?: unknown, auth?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = `Bearer ${auth}`;
  if (isNative) {
    const r = await CapacitorHttp.request({ method, url, headers, data: body, responseType: 'json' });
    if (r.status >= 400) throw new Error(`Canva: ${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
    return (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T;
  }
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`Canva: ${r.status}`);
  return r.json() as Promise<T>;
}

function store(r: { access_token: string; refresh_token: string; expires_in: number }) {
  saveTokens({ access: r.access_token, refresh: r.refresh_token, expires: Date.now() + (r.expires_in - 60) * 1000 });
}

async function access(): Promise<string> {
  const t = tokens();
  if (!t) throw new Error('Önce Canva’ya giriş yap');
  if (Date.now() < t.expires) return t.access;
  const r = await http<{ access_token: string; refresh_token: string; expires_in: number }>('POST', `${proxy()}/api/token`, { refresh_token: t.refresh });
  store(r);
  return r.access_token;
}

/** Opens Canva's sign-in; resolves when Canva sends us back (scrapbook://canva?code=…). */
export async function canvaSignIn(): Promise<void> {
  const verifierBytes = crypto.getRandomValues(new Uint8Array(48));
  const verifier = b64url(verifierBytes);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const url = `${proxy()}/api/authorize?code_challenge=${challenge}&state=${state}`;
  const back = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Canva sign-in timed out')), 5 * 60 * 1000);
    void CapApp.addListener('appUrlOpen', ({ url: u }) => {
      if (!u.startsWith('scrapbook://canva')) return;
      clearTimeout(timer);
      const q = new URL(u.replace('scrapbook://canva', 'https://x/'));
      if (q.searchParams.get('state') !== state) reject(new Error('Canva sign-in did not match'));
      else if (q.searchParams.get('error')) reject(new Error(`Canva: ${q.searchParams.get('error')}`));
      else resolve(q.searchParams.get('code') ?? '');
    });
  });
  if (isNative) await InAppBrowser.openInExternalBrowser({ url });
  else window.open(url, '_blank');
  const code = await back;
  const r = await http<{ access_token: string; refresh_token: string; expires_in: number }>('POST', `${proxy()}/api/token`, { code, code_verifier: verifier });
  store(r);
}

export async function listDesigns(query = '', continuation?: string): Promise<{ items: CanvaDesign[]; next?: string }> {
  const q = new URLSearchParams();
  if (query) q.set('query', query);
  if (continuation) q.set('continuation', continuation);
  const r = await http<{ items: { id: string; title?: string; thumbnail?: { url: string }; page_count?: number }[]; continuation?: string }>(
    'GET', `${API}/designs?${q}`, undefined, await access());
  return {
    items: r.items.map((d) => ({ id: d.id, title: d.title || 'Untitled design', thumb: d.thumbnail?.url ?? null, pages: d.page_count ?? 1 })),
    next: r.continuation,
  };
}

/** Exports one design (all its pages) as PNG and returns the download links. */
export async function exportDesign(id: string): Promise<string[]> {
  const token = await access();
  const start = await http<{ job: { id: string } }>('POST', `${API}/exports`, { design_id: id, format: { type: 'png' } }, token);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, i < 5 ? 800 : 1600));
    const j = await http<{ job: { status: string; urls?: string[]; error?: { message?: string } } }>('GET', `${API}/exports/${start.job.id}`, undefined, token);
    if (j.job.status === 'success') return j.job.urls ?? [];
    if (j.job.status === 'failed') throw new Error(j.job.error?.message ?? 'Canva dışa aktarımı başarısız');
  }
  throw new Error('Canva dışa aktarımı çok uzun sürdü');
}
