import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Runtime } from '../engine';
import type { Page, PaperSpec } from '../model/types';
import { PAPER_TILE, paperTileUrl } from '../lib/paper';
import { tornRectPath } from '../lib/geometry';
import { FastenerBack, LayerView, type RenderEnv } from './LayerView';
import type { Layer } from '../model/types';
import { holeEdges, holeMask, type Hole } from '../lib/windows';

export function usePaperUrl(p: PaperSpec) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void paperTileUrl(p.texture, p.color, p.seed % 97).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [p.texture, p.color, p.seed]);
  return url;
}

export function PaperView({ paper, w, h, children }: { paper: PaperSpec; w: number; h: number; children?: ReactNode }) {
  const url = usePaperUrl(paper);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const edge = paper.edge === 'torn'
    ? tornRectPath(paper.seed, 0.012, [true, true, true, true], 70)
    : paper.edge === 'deckle'
      ? tornRectPath(paper.seed, 0.005, [true, true, true, true], 140)
      : null;
  const style: CSSProperties = {
    position: 'absolute', inset: 0, backgroundColor: paper.color,
    backgroundImage: url ? `url(${url})` : undefined, backgroundSize: `${PAPER_TILE}px ${PAPER_TILE}px`,
    clipPath: edge ? `url(#edge-${id})` : undefined, overflow: 'hidden',
  };
  return (
    <div className="paper-shadow" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      {edge && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
          <clipPath id={`edge-${id}`} clipPathUnits="objectBoundingBox"><path d={edge} /></clipPath>
        </svg>
      )}
      <div style={style}>
        {paper.texture === 'vintage' && (
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(110,70,20,0.28) 100%)',
          }} />
        )}
        {children}
      </div>
    </div>
  );
}

interface Props {
  page: Page;
  w: number;
  h: number;
  env: RenderEnv;
  /** Layers may spill past the page edge while editing; clipped when reading. */
  clip?: boolean;
  /** Peek-through windows cut in this spread (page units). */
  holes?: Hole[];
}

/** Clips that grip a paper on this page: holder id → its clips, plus the set of clip ids. */
function grips(layers: Layer[]) {
  const ids = new Set(layers.map((l) => l.id));
  const backs = new Map<string, Layer[]>();
  const held = new Set<string>();
  for (const l of layers) {
    if (l.kind !== 'image' || !l.fastener || !l.attachTo || !ids.has(l.attachTo)) continue;
    backs.set(l.attachTo, [...(backs.get(l.attachTo) ?? []), l]);
    held.add(l.id);
  }
  return { backs, held };
}

export function PageView({ page, w, h, env, clip, holes }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const { backs, held } = useMemo(() => grips(page.layers), [page.layers]);
  const overlay = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!env.playing || !root.current) return;
    const rt = new Runtime(root.current, page, w, h, overlay.current);
    // wait one frame so module/layer DOM is in place
    const id = requestAnimationFrame(() => rt.start());
    return () => {
      cancelAnimationFrame(id);
      rt.stop();
    };
  }, [env.playing, page, w, h]);

  return (
    <div className="page" ref={root} style={{
      position: 'relative', width: w, height: h,
      ...(holes?.length ? { WebkitMaskImage: holeMask(holes, w, h), maskImage: holeMask(holes, w, h), WebkitMaskSize: '100% 100%', maskSize: '100% 100%' } : {}),
    }}>
      {page.paperRight ? (
        <>
          <div style={{ position: 'absolute', left: 0, top: 0, width: w / 2, height: h }}>
            <PaperView paper={page.paper} w={w / 2} h={h} />
          </div>
          <div style={{ position: 'absolute', left: w / 2, top: 0, width: w / 2, height: h }}>
            <PaperView paper={page.paperRight} w={w / 2} h={h} />
          </div>
          <div className="gutter-shade" style={{ left: w / 2 - h * 0.06, width: h * 0.12, height: h }} />
        </>
      ) : (
        <PaperView paper={page.paper} w={w} h={h} />
      )}
      <div className="page-layers" style={{ position: 'absolute', inset: 0, overflow: clip ? 'hidden' : 'visible' }}>
        {page.layers.map((l) => (
          <Fragment key={l.id}>
            {backs.get(l.id)?.map((f) => <FastenerBack key={`back-${f.id}`} l={f} />)}
            <LayerView l={l} env={env} top split={held.has(l.id)} />
          </Fragment>
        ))}
      </div>
      {page.paperRight && <div className="gutter-fold" style={{ left: w / 2 - h * 0.025, width: h * 0.05, height: h }} />}
      {holes && holes.length > 0 && (
        <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
          dangerouslySetInnerHTML={{ __html: holeEdges(holes) }} />
      )}
      {env.playing && (
        <canvas
          ref={overlay} width={Math.round(w / 2)} height={Math.round(h / 2)}
          style={{ position: 'absolute', inset: 0, width: w, height: h, pointerEvents: 'none' }}
        />
      )}
    </div>
  );
}
