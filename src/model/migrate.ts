import type { Journal, Layer, Page } from './types';
import { newSeed } from '../lib/geometry';
import { uid } from './factory';

export const SCHEMA = 2;

/** Brings a journal saved by an older version up to date. Never removes anything. */
export function migrate(j: Journal): Journal {
  if ((j.schema ?? 1) >= SCHEMA) return j;
  return { ...j, schema: SCHEMA, layout: j.layout ?? 'single', binding: j.binding ?? 'stitched' };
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
