import { memo, useEffect, useId, useRef, type CSSProperties } from 'react';
import type { ImageLayer, Layer, ModuleLayer } from '../model/types';
import { maskPath } from '../lib/geometry';
import { useAssetUrl } from '../lib/assets';
import { getModule, type ModuleInstance } from '../engine/modules';
import { TextView } from './TextView';
import { ModelView } from './ModelView';
import { InkView } from './InkView';
import { CurlFlap, Gloss, MountDecor, PaperClips, TearCores, paperFilters, parallaxStyle } from './paperFx';
import { ShapeView, naturalBlend, shapeUnitPath } from './ShapeView';
import { fastenerMarkup } from '../showcase/fasteners';

export interface RenderEnv {
  playing: boolean;
  /** Rendering for a still picture (page turn, export): no live iframes. */
  snapshot?: boolean;
  /** The book reader's 3D stage draws the 3D models; the page only relays taps. */
  stage3d?: boolean;
  onTextMeasure?: (id: string, h: number) => void;
  onModuleConfig?: (id: string, patch: Record<string, unknown>) => void;
  /** The book reader turns to a spread (a contents dial asks for it). */
  onNavigate?: (spread: number) => void;
}

export function layerTransform(l: Layer) {
  const { x, y, rotation, scale, flipX } = l.t;
  return `translate(${x - l.w / 2}px, ${y - l.h / 2}px) rotate(${rotation}deg) scale(${flipX ? -scale : scale}, ${scale})`;
}

export const PHOTO_FILTERS: Record<string, string> = {
  vintage: 'sepia(.38) contrast(1.06) saturate(.85) brightness(1.04)',
  faded: 'contrast(.82) brightness(1.1) saturate(.75)',
  bw: 'grayscale(1) contrast(1.12)',
  warm: 'sepia(.2) saturate(1.25) hue-rotate(-8deg)',
  cool: 'saturate(.9) hue-rotate(12deg) brightness(1.03)',
  film: 'contrast(1.16) saturate(1.28)',
  dreamy: 'brightness(1.08) saturate(1.12) blur(0.6px)',
};

function ImageContent({ l }: { l: ImageLayer }) {
  const url = useAssetUrl(l.assetId);
  if (!url) return <div className="img-loading" />;
  const filter = l.filter && l.filter !== 'none' ? PHOTO_FILTERS[l.filter] : undefined;
  const img = <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block', objectFit: l.frame && l.frame !== 'none' ? 'cover' : 'fill', filter }} />;
  if (!l.frame || l.frame === 'none') {
    if (l.material?.kind === 'puffy' || l.material?.kind === 'epoxy') {
      return <div style={{ position: 'relative', width: '100%', height: '100%' }}>{img}<Gloss l={l} url={url} /></div>;
    }
    return img;
  }
  const m = Math.min(l.w, l.h);
  const pad = l.frame === 'polaroid' ? [m * 0.06, m * 0.06, m * 0.22, m * 0.06]
    : l.frame === 'instax' ? [m * 0.07, m * 0.07, m * 0.2, m * 0.07]
      : l.frame === 'film' ? [m * 0.13, m * 0.03, m * 0.13, m * 0.03] : [m * 0.04, m * 0.04, m * 0.04, m * 0.04];
  const film = l.frame === 'film';
  return (
    <div style={{
      width: '100%', height: '100%', boxSizing: 'border-box', padding: pad.map((v) => `${v}px`).join(' '),
      background: film ? `radial-gradient(circle, #f4f1ea 0 ${m * 0.022}px, transparent ${m * 0.024}px) 0 ${m * 0.03}px / ${m * 0.09}px ${l.h - m * 0.06}px repeat-x, #161616`
        : 'linear-gradient(135deg, #ffffff, #f4f1ea)',
      boxShadow: '0 1px 2px rgba(0,0,0,.18)',
    }}>
      {img}
    </div>
  );
}

function ModuleContent({ l, env }: { l: ModuleLayer; env: RenderEnv }) {
  const host = useRef<HTMLDivElement>(null);
  const inst = useRef<ModuleInstance | null>(null);
  const def = getModule(l.moduleId);
  const ctx = {
    playing: env.playing, width: l.w, height: l.h, config: l.config, layerId: l.id,
    saveConfig: (patch: Record<string, unknown>) => env.onModuleConfig?.(l.id, patch),
    navigate: env.onNavigate,
  };
  useEffect(() => {
    if (!def || !host.current) return;
    inst.current = def.mount(host.current, ctx);
    return () => {
      inst.current?.destroy();
      inst.current = null;
    };
    // remount only when the module type changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def]);
  useEffect(() => {
    inst.current?.update?.(ctx);
  });
  if (!def) return <div className="module-missing">Unknown module “{l.moduleId}”</div>;
  return <div ref={host} style={{ width: '100%', height: '100%', position: 'relative' }} />;
}

/** A metal fastener drawn from its artwork: the back leg (under the paper), the front, or both. */
export function FastenerArt({ k, part }: { k: string; part: 'back' | 'front' | 'both' }) {
  const html = fastenerMarkup(k, part);
  if (html == null) return null;
  return <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: html }} />;
}

const shapeMaskUrl = (d: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'><path d='${d}'/></svg>`)}`;

function Content({ l, env, split }: { l: Layer; env: RenderEnv; split?: boolean }) {
  switch (l.kind) {
    case 'image':
      if (l.fastener && fastenerMarkup(l.fastener, 'front') != null) return <FastenerArt k={l.fastener} part={split ? 'front' : 'both'} />;
      return <ImageContent l={l} />;
    case 'shape':
      if (l.material?.kind === 'puffy' || l.material?.kind === 'epoxy') {
        return <div style={{ position: 'relative', width: '100%', height: '100%' }}><ShapeView l={l} /><Gloss l={l} url={shapeMaskUrl(shapeUnitPath(l))} /></div>;
      }
      return <ShapeView l={l} />;
    case 'text': return <TextView l={l} onMeasure={env.onTextMeasure ? (h) => env.onTextMeasure!(l.id, h) : undefined} />;
    case 'module':
      if (env.snapshot && l.moduleId === 'magicbox') {
        return (
          <div className="magic-still">
            <span>🪄</span><b>{String(l.config.title ?? 'Sihirli kutu')}</b>
          </div>
        );
      }
      return <ModuleContent l={l} env={env} />;
    case 'ink': return <InkView l={l} playing={env.playing} />;
    case 'model': return <ModelView l={l} env={env} />;
    case 'group':
      return (
        <div style={{ position: 'absolute', left: l.w / 2, top: l.h / 2, transformStyle: 'preserve-3d' }}>
          {l.children.map((c) => <LayerView key={c.id} l={c} env={env} />)}
        </div>
      );
  }
}

export const LayerView = memo(function LayerView({ l, env, top, split }: {
  l: Layer; env: RenderEnv; top?: boolean;
  /** A fastener whose back leg is drawn separately, under the paper it grips. */
  split?: boolean;
}) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (l.hidden) return null;
  const mask = l.mask && l.mask !== 'none' ? maskPath(l.mask, l.maskSeed ?? 1, l.w, l.h) : null;

  // with parts cut away, only the paper that is left should catch touches
  const holey = !!(l.cut || l.holes?.length || l.material?.curl);
  const outer: CSSProperties = {
    ...(holey ? { pointerEvents: 'none' } : {}),
    position: 'absolute', left: 0, top: 0, width: l.w, height: l.h,
    transform: layerTransform(l), transformOrigin: 'center center',
    opacity: l.opacity, mixBlendMode: l.blend === 'normal' ? naturalBlend(l) : l.blend,
  };
  const filters: string[] = [];
  if (l.kind === 'image' && l.outline && l.outline.width > 0) {
    // A ring of hard drop-shadows traces the alpha edge: a cheap die-cut border.
    const w = l.outline.width;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      filters.push(`drop-shadow(${(Math.cos(a) * w).toFixed(1)}px ${(Math.sin(a) * w).toFixed(1)}px 0 ${l.outline.color})`);
    }
  }
  filters.push(...paperFilters(l));
  if (l.shadow) filters.push(`drop-shadow(${l.shadow.x}px ${l.shadow.y}px ${l.shadow.blur}px ${l.shadow.color})`);

  return (
    <div className="layer" style={outer} data-layer-id={l.id} data-top={top ? '1' : undefined}
      data-light={(l.kind === 'module' && (getModule(l.moduleId)?.emitsLight || l.config.light === true)) || (l.kind === 'text' && l.look === 'neon')
        || (l.kind === 'ink' && l.strokes.some((s) => s.pen === 'neon')) ? '1' : undefined}>
      {/* the interactive runtime animates this node; the outer one keeps the saved transform */}
      <div data-anim className="anim" style={{ width: '100%', height: '100%', transformStyle: 'preserve-3d' }}>
      <div style={{ width: '100%', height: '100%', position: 'relative', filter: filters.length ? filters.join(' ') : undefined, ...parallaxStyle(l) }}>
        {mask && (
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
            <clipPath id={`m-${clipId}`} clipPathUnits="objectBoundingBox"><path d={mask} /></clipPath>
          </svg>
        )}
        <div style={{ width: '100%', height: '100%', clipPath: mask ? `url(#m-${clipId})` : undefined }}>
          <PaperClips l={l} uid={clipId}>
            <div style={{ position: 'relative', width: '100%', height: '100%', pointerEvents: holey ? 'auto' : undefined }}>
              <Content l={l} env={env} split={split} />
              <TearCores l={l} />
            </div>
          </PaperClips>
        </div>
        <CurlFlap l={l} />
        <MountDecor l={l} />
      </div>
      </div>
    </div>
  );
});

/** The back leg of a clip, drawn just under the paper it grips (not hit-testable). */
export function FastenerBack({ l }: { l: Layer }) {
  if (l.hidden || l.kind !== 'image' || !l.fastener) return null;
  return (
    <div aria-hidden style={{
      position: 'absolute', left: 0, top: 0, width: l.w, height: l.h, transform: layerTransform(l), transformOrigin: 'center center',
      opacity: l.opacity, pointerEvents: 'none',
    }}>
      <FastenerArt k={l.fastener} part="back" />
    </div>
  );
}
