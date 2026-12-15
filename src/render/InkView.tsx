// A drawing layer: all of its strokes painted into one canvas. New strokes are
// painted on top of what is there; erasing repaints. Rainbow "live" strokes keep
// shifting colour while the book is being read.

import { useEffect, useRef } from 'react';
import type { InkLayer } from '../model/types';
import { drawStroke, hasLive } from '../ink/draw';

const RES = 1.25;

export function InkView({ l, playing }: { l: InkLayer; playing: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<string[]>([]);

  useEffect(() => {
    const c = cv.current!;
    const W = Math.max(1, Math.round(l.w * RES)), H = Math.max(1, Math.round(l.h * RES));
    let full = false;
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
      full = true;
    }
    const g = c.getContext('2d')!;
    const ids = l.strokes.map((s) => s.id);
    const prev = drawn.current;
    const appended = !full && prev.length <= ids.length && prev.every((id, i) => ids[i] === id);
    g.setTransform(RES, 0, 0, RES, 0, 0);
    if (!appended) g.clearRect(0, 0, l.w, l.h);
    const from = appended ? prev.length : 0;
    for (let i = from; i < l.strokes.length; i++) drawStroke(g, l.strokes[i]);
    drawn.current = ids;

    if (!playing || !hasLive(l.strokes)) return;
    let raf = 0, last = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return;
      last = now;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(RES, 0, 0, RES, 0, 0);
      const t = (now - t0) / 1000;
      for (const s of l.strokes) drawStroke(g, s, t);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      drawn.current = [];   // the animation left other colours behind: repaint next time
    };
  }, [l.strokes, l.w, l.h, playing]);

  return <canvas ref={cv} style={{ width: '100%', height: '100%', display: 'block' }} />;
}
