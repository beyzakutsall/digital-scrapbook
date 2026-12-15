import type { Journal, Layer, Page } from './types';
import { newSeed } from '../lib/geometry';
import { uid } from './factory';

/**
 * 1 → 2: layout and binding.
 * 2 → 3: paper materials (lift, mount, cut, holes, material, attachTo). All optional, so an
 *        old page renders exactly as before; only metal fasteners learn which one they are.
 */
export const SCHEMA = 3;

const FASTENER_ASSET = /^fx-([A-Za-z]+)$/;

function walk(layers: Layer[], fn: (l: Layer) => Layer): Layer[] {
  return layers.map((l) => {
    const next = fn(l);
    return next.kind === 'group' ? { ...next, children: walk(next.children, fn) } : next;
  });
}

function toV3(l: Layer): Layer {
  if (l.kind === 'image' && !l.fastener) {
    const m = FASTENER_ASSET.exec(l.assetId);
    if (m) return { ...l, fastener: m[1] };
  }
  return l;
}

/** Brings a journal saved by an older version up to date. Never removes anything. */
export function migrate(j: Journal): Journal {
  const from = j.schema ?? 1;
  if (from >= SCHEMA) return j;
  let out: Journal = { ...j, schema: SCHEMA };
  if (from < 2) out = { ...out, layout: j.layout ?? 'single', binding: j.binding ?? 'stitched' };
  if (from < 3) out = { ...out, pages: out.pages.map((p) => ({ ...p, layers: walk(p.layers, toV3) })) };
  return out;
}

const shift = (l: Layer, dx: number): Layer => ({ ...l, t: { ...l.t, x: l.t.x + dx } });

/** A two-page copy of a single-page journal: pages are paired left/right into spreads. */
export function toSpreadCopy(j: Journal): Journal {
  const spreads: Page[] = [];
  for (let i = 0; i < j.pages.length; i += 2) {
    const left = j.pages[i];
    const right = j.pages[i + 1];
    spreads.push({
      id: uid(),
      paper: left.paper,
      paperRight: right?.paper ?? { ...left.paper, seed: newSeed() },
      layers: [...structuredClone(left.layers), ...(right ? structuredClone(right.layers).map((l) => shift(l, j.pageW)) : [])],
    });
  }
  const now = Date.now();
  return {
    ...structuredClone(j), id: uid(), title: `${j.title} (two-page)`, schema: SCHEMA, layout: 'spread',
    binding: j.binding ?? 'stitched', pages: spreads, createdAt: now, updatedAt: now,
    cover: { ...j.cover, title: `${j.cover.title}` },
  };
}
