// Layer rasterizer: every layer becomes its own picture, keyed by a hash of its content.
// Moving, turning or resizing a sticker never re-draws it (the transform is not part of
// the key); only a real change of content does. Pictures are made in batches — several
// layers are laid out side by side off-screen, captured once and cut apart — and kept in
// a memory-bounded cache, least recently used dropped first.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { domToCanvas } from 'modern-screenshot';
import type { Layer } from '../model/types';
import { FastenerBack, LayerView, type RenderEnv } from '../render/LayerView';

export interface Raster {
  canvas: HTMLCanvasElement;
  /** Margin around the layer box, in page units (room for glows, tape ends, curls). */
  pad: number;
  /** Pixels per page unit actually used. */
  scale: number;
}

interface Job {
  key: string;
  node: ReactNode;
  w: number;
  h: number;
  scale: number;
  slow: boolean;
  urgent: boolean;
  resolve: (c: HTMLCanvasElement) => void;
  reject: (e: unknown) => void;
}

interface Entry { p: Promise<HTMLCanvasElement>; bytes: number; used: number }

const BUDGET = 180 * 1024 * 1024;
const MAX_SIDE = 2048;
const cache = new Map<string, Entry>();
let queue: Job[] = [];
let wake: (() => void) | null = null;
let clock = 0;

/** Numbers for the developer counter. */
export const rasterStats = { made: 0, hits: 0, bytes: 0, batches: 0, lastMs: 0, entries: 0 };
const listeners = new Set<() => void>();
export const onRasterStats = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const notify = () => listeners.forEach((f) => f());

/** cyrb53: a quick 53-bit string hash. */
export function hash(s: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function evict() {
  let total = 0;
  for (const e of cache.values()) total += e.bytes;
  if (total <= BUDGET) {
    rasterStats.bytes = total;
    return;
  }
  const order = [...cache.entries()].filter(([, e]) => e.bytes > 0).sort((a, b) => a[1].used - b[1].used);
  for (const [k, e] of order) {
    if (total <= BUDGET * 0.8) break;
    cache.delete(k);
    total -= e.bytes;
  }
  rasterStats.bytes = total;
  rasterStats.entries = cache.size;
}

/** A picture of any React node, `w`×`h` page units at `scale` px per unit. */
export function rasterNode(key: string, node: ReactNode, w: number, h: number, scale: number, opts: { urgent?: boolean; slow?: boolean } = {}): Promise<HTMLCanvasElement> {
  const s = Math.min(scale, MAX_SIDE / Math.max(w, h));
  const k = `${key}|${s.toFixed(3)}`;
  const hit = cache.get(k);
  if (hit) {
    hit.used = ++clock;
    rasterStats.hits++;
    if (opts.urgent) {
      // still waiting in line: move it to the front
      const i = queue.findIndex((j) => j.key === k);
      if (i > 0) queue.unshift({ ...queue.splice(i, 1)[0], urgent: true });
    }
    return hit.p;
  }
  if (node === null) return Promise.reject(new Error('not cached'));   // only a nudge was asked for
  const entry: Entry = { p: null as unknown as Promise<HTMLCanvasElement>, bytes: 0, used: ++clock };
  entry.p = new Promise<HTMLCanvasElement>((resolve, reject) => {
    const job: Job = { key: k, node, w, h, scale: s, slow: !!opts.slow, urgent: !!opts.urgent, resolve, reject };
    if (opts.urgent) queue.unshift(job);
    else queue.push(job);
    wake?.();
  });
  entry.p.then((c) => {
    entry.bytes = c.width * c.height * 4;
    rasterStats.made++;
    rasterStats.entries = cache.size;
    evict();
    notify();
  }, () => cache.delete(k));
  cache.set(k, entry);
  return entry.p;
}

const snapEnv: RenderEnv = { playing: false, snapshot: true };

/** Room around a layer for things drawn past its box (glows, tape ends, a curled corner). */
export function padFor(l: Layer) {
  return Math.round(Math.min(220, Math.max(16, 0.25 * Math.max(l.w, l.h))));
}

/**
 * The picture of one layer, drawn upright at its own size with nothing that depends on
 * where it sits: no position, no turn, no opacity or blend, no lift shadow — those are
 * applied when the page is put together.
 */
export function rasterLayer(l: Layer, scale: number, opts: { part?: 'back'; held?: boolean; urgent?: boolean } = {}): Promise<Raster> {
  const pad = padFor(l);
  const w = l.w + 2 * pad, h = l.h + 2 * pad;
  const l0 = {
    ...l, t: { x: w / 2, y: h / 2, rotation: 0, scale: 1, flipX: l.t.flipX }, opacity: 1, blend: 'normal', lift: 0, hidden: false,
  } as Layer;
  const key = `L${hash(JSON.stringify(l0))}${opts.part ?? ''}${opts.held ? 'H' : ''}`;
  const node = opts.part === 'back' ? <FastenerBack l={l0} /> : <LayerView l={l0} env={snapEnv} split={opts.held} />;
  const slow = l.kind === 'module' || l.kind === 'group';
  return rasterNode(key, node, w, h, scale, { urgent: opts.urgent, slow }).then((canvas) => ({
    canvas, pad, scale: canvas.width / w,
  }));
}

/** Drops every cached picture (e.g. when memory is tight). */
export function clearRasters() {
  cache.clear();
  rasterStats.bytes = 0;
  rasterStats.entries = 0;
  notify();
}

// ---------------------------------------------------------------------------------------

interface Batch { jobs: { job: Job; x: number; y: number }[]; w: number; h: number; scale: number; slow: boolean }

const GAP = 4;

/** While a page is turning, only pictures that turn needs are made (no stutter for warm-ups). */
let busy = false;
export function setTurning(on: boolean) {
  busy = on;
  if (!on) wake?.();
}

/** Shelf-packs jobs of one scale into a capture area of at most ~3000 px a side. */
function nextBatch(): Batch | null {
  if (!queue.length) return null;
  if (busy && !queue[0].urgent) return null;
  const scale = queue[0].scale;
  const limit = 3000 / scale;
  const placed: Batch['jobs'] = [];
  const rest: Job[] = [];
  let x = 0, y = 0, rowH = 0, width = 0;
  for (const job of queue) {
    if (job.scale !== scale || placed.length >= 14 || (busy && !job.urgent)) { rest.push(job); continue; }
    if (x > 0 && x + job.w > limit) { x = 0; y += rowH + GAP; rowH = 0; }
    if (placed.length && y + job.h > limit) { rest.push(job); continue; }
    placed.push({ job, x, y });
    x += job.w + GAP;
    rowH = Math.max(rowH, job.h);
    width = Math.max(width, x);
  }
  queue = rest;
  return { jobs: placed, w: Math.ceil(width), h: Math.ceil(y + rowH), scale, slow: placed.some((p) => p.job.slow) };
}

async function settle(node: HTMLElement, slow: boolean) {
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => undefined))));
  await document.fonts.ready;
  if (slow) await new Promise((r) => setTimeout(r, 120));   // modules draw their first frame
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  await new Promise((r) => requestAnimationFrame(() => r(null)));
}

/** Mount once near the app root: draws queued layers off-screen and captures them. */
export function RasterHost() {
  const [batch, setBatch] = useState<Batch | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // the batch being drawn lives in a ref too: taking jobs off the queue must happen
  // exactly once (a state updater can be run twice)
  const current = useRef<Batch | null>(null);
  const pump = useRef(() => {
    if (current.current) return;
    const b = nextBatch();
    if (!b) return;
    current.current = b;
    setBatch(b);
  });

  useEffect(() => {
    wake = () => pump.current();
    pump.current();
    return () => { wake = null; };
  }, []);

  useEffect(() => {
    if (!batch || !box.current) return;
    let alive = true;
    const node = box.current;
    void (async () => {
      const t0 = performance.now();
      try {
        const big = await Promise.race([
          (async () => {
            await settle(node, batch.slow);
            return domToCanvas(node, { scale: batch.scale, width: batch.w, height: batch.h, backgroundColor: null, timeout: 6000, filter: (n) => !(n instanceof HTMLIFrameElement) });
          })(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('raster timed out')), 12000)),
        ]);
        if (import.meta.env.DEV) {
          const w = window as unknown as { __bigs?: unknown[] };
          (w.__bigs ??= []).push({ big, jobs: batch.jobs.map((j) => ({ x: j.x, y: j.y, w: j.job.w, h: j.job.h })), w: batch.w, h: batch.h, scale: batch.scale });
        }
        for (const { job, x, y } of batch.jobs) {
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(job.w * batch.scale));
          c.height = Math.max(1, Math.round(job.h * batch.scale));
          c.getContext('2d')!.drawImage(big, Math.round(x * batch.scale), Math.round(y * batch.scale), c.width, c.height, 0, 0, c.width, c.height);
          job.resolve(c);
        }
      } catch (e) {
        console.warn('raster batch failed', batch.jobs.length, e);
        // one stubborn layer must not take the others down: try them one by one
        if (batch.jobs.length > 1) for (const { job } of batch.jobs) queue.push({ ...job, solo: true } as Job);
        else for (const { job } of batch.jobs) job.reject(e);
      }
      rasterStats.batches++;
      rasterStats.lastMs = Math.round(performance.now() - t0);
      notify();
      current.current = null;
      if (alive) {
        setBatch(null);
        pump.current();
      }
    })();
    return () => { alive = false; };
  }, [batch]);

  // the capture box stays mounted (the capture context holds on to it)
  return (
    <div aria-hidden style={{ position: 'fixed', left: -40000, top: 0, pointerEvents: 'none' }}>
      <div ref={box} style={{ position: 'relative', width: batch?.w ?? 1, height: batch?.h ?? 1 }}>
        {batch?.jobs.map(({ job, x, y }) => (
          <div key={job.key} style={{ position: 'absolute', left: x, top: y, width: job.w, height: job.h, overflow: 'hidden' }}>
            {job.node}
          </div>
        ))}
      </div>
    </div>
  );
}
