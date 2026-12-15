// Page snapshots ("rasterizer"). A page is rendered off-screen with the same React
// components as on screen, then captured to a canvas with modern-screenshot. Used for
// the 3D page turn (the turning leaf wears the snapshot), exports and thumbnails.
// Results are cached per page object: pages are immutable, so an edit = a new object.

import { useEffect, useRef, useState } from 'react';
import { domToCanvas } from 'modern-screenshot';
import type { Page } from '../model/types';
import { PageView } from './PageView';
import type { RenderEnv } from './LayerView';
import type { Hole } from '../lib/windows';

interface Job {
  page: Page;
  holes?: Hole[];
  w: number;
  h: number;
  scale: number;
  resolve: (c: HTMLCanvasElement) => void;
  reject: (e: unknown) => void;
}

const cache = new WeakMap<Page, Map<string, Promise<HTMLCanvasElement>>>();
const queue: Job[] = [];
let wake: (() => void) | null = null;

const env: RenderEnv = { playing: false, snapshot: true };

/** Snapshot of a whole page canvas (a spread = both pages) at `scale` × page units. */
export function snapshotPage(page: Page, w: number, h: number, scale = 1, holes?: Hole[]): Promise<HTMLCanvasElement> {
  let byKey = cache.get(page);
  if (!byKey) cache.set(page, (byKey = new Map()));
  const key = `${scale}|${holes?.length ? JSON.stringify(holes) : ''}`;
  const hit = byKey.get(key);
  if (hit) return hit;
  const p = new Promise<HTMLCanvasElement>((resolve, reject) => {
    queue.push({ page, w, h, scale, holes, resolve, reject });
    wake?.();
  });
  byKey.set(key, p);
  p.catch(() => byKey!.delete(key));
  return p;
}

/** Splits a spread snapshot into its left and right page. */
export function splitSpread(c: HTMLCanvasElement): [HTMLCanvasElement, HTMLCanvasElement] {
  const half = Math.floor(c.width / 2);
  const mk = (sx: number) => {
    const o = document.createElement('canvas');
    o.width = half;
    o.height = c.height;
    o.getContext('2d')!.drawImage(c, sx, 0, half, c.height, 0, 0, half, c.height);
    return o;
  };
  return [mk(0), mk(c.width - half)];
}

async function settle(node: HTMLElement) {
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => undefined))));
  await document.fonts.ready;
  // let modules draw a frame and paper textures load
  await new Promise((r) => setTimeout(r, 120));
  await new Promise((r) => requestAnimationFrame(() => r(null)));
}

/** Mount once near the app root: renders queued pages off-screen and captures them. */
export function SnapshotHost() {
  const [job, setJob] = useState<Job | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const next = () => setJob((cur) => cur ?? queue.shift() ?? null);
    wake = next;
    next();
    return () => {
      wake = null;
    };
  }, []);

  useEffect(() => {
    if (!job || !box.current) return;
    let alive = true;
    const node = box.current.firstElementChild as HTMLElement;
    void (async () => {
      try {
        // never let one stubborn page hold up the queue
        const canvas = await Promise.race([
          (async () => {
            await settle(node);
            return domToCanvas(node, {
              scale: job.scale,
              width: job.w,
              height: job.h,
              backgroundColor: null,
              timeout: 6000,
              filter: (n) => !(n instanceof HTMLIFrameElement),
            });
          })(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('snapshot timed out')), 12000)),
        ]);
        job.resolve(canvas);
      } catch (e) {
        job.reject(e);
      }
      if (alive) setJob(queue.shift() ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [job]);

  if (!job) return null;
  return (
    <div ref={box} aria-hidden style={{ position: 'fixed', left: -30000, top: 0, width: job.w, height: job.h, pointerEvents: 'none' }}>
      <div style={{ width: job.w, height: job.h, position: 'relative', overflow: 'hidden' }}>
        <PageView page={job.page} w={job.w} h={job.h} env={env} clip holes={job.holes} />
      </div>
    </div>
  );
}
