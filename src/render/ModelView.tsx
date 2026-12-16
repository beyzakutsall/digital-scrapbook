// A 3D model layer in the DOM page. In the editor (and the single-page reader) it is drawn
// by the shared off-screen renderer into its own canvas, straight on as it sits on the
// page; in the book reader the 3D stage draws the real model, so here it is only a target
// for taps.

import { useEffect, useRef, useState } from 'react';
import type { ModelLayer } from '../model/types';
import { modelTemplate } from '../models/loaders';
import { PosedModel } from '../models/posed';
import { drawStraightOn } from '../models/thumbnails';
import { tapModel } from '../anim3d/triggers';
import type { RenderEnv } from './LayerView';

/** How far past its box a model may be drawn (moves, paths, overhangs). */
const OVER = 0.6;

export function ModelView({ l, env }: { l: ModelLayer; env: RenderEnv }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const posed = useRef<PosedModel | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const src = l.gen ? JSON.stringify(l.gen) : l.modelId ?? '';
  const W = l.w * (1 + 2 * OVER), H = l.h * (1 + 2 * OVER);
  const q = Math.min(1.5, 1400 / Math.max(W, H));

  useEffect(() => {
    if (env.stage3d) return;
    let dead = false;
    setState('loading');
    void modelTemplate(l).then((t) => {
      if (dead) return;
      if (!t) { setState('missing'); return; }
      posed.current?.dispose();
      posed.current = new PosedModel(l, t);
      setState('ready');
    });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, env.stage3d]);

  // draw (once in the editor; every frame while the page is being read)
  useEffect(() => {
    const p = posed.current, c = canvas.current;
    if (state !== 'ready' || !p || !c) return;
    p.update(l);
    let raf = 0, last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      p.frame({ dt, open: 1, tilt: { x: 0, y: 0 }, playing: env.playing, page: { w: 1e6, h: 1e6, x: 5e5, y: 5e5, rot: 0, scale: 1 } });
      p.root.matrixAutoUpdate = true;
      p.root.position.set(0, 0, 0);
      drawStraightOn(c, p.root, W, H);
      if (env.playing && l.anim) raf = requestAnimationFrame(draw);
    };
    draw(last);
    return () => cancelAnimationFrame(raf);
  }, [state, l, env.playing, W, H]);

  if (env.stage3d) {
    // the book's 3D stage draws it; taps still start its animation
    return (
      <div style={{ width: '100%', height: '100%' }} data-interactive={l.anim?.trigger === 'tap' ? '1' : undefined}
        onPointerDown={(e) => { if (l.anim?.trigger === 'tap') { e.stopPropagation(); tapModel(l.id); } }} />
    );
  }
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {state !== 'ready' && (
        <div className={`model-placeholder ${state}`}>{state === 'missing' ? 'model bulunamadı' : '…'}</div>
      )}
      <canvas ref={canvas} width={Math.round(W * q)} height={Math.round(H * q)}
        style={{ position: 'absolute', left: -l.w * OVER, top: -l.h * OVER, width: W, height: H, pointerEvents: 'none' }} />
    </div>
  );
}
