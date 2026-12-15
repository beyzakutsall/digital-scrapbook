import { memo, useEffect, useId, useRef, type CSSProperties } from 'react';
import type { ImageLayer, Layer, ModuleLayer } from '../model/types';
import { maskPath } from '../lib/geometry';
import { useAssetUrl } from '../lib/assets';
import { getModule, type ModuleInstance } from '../engine/modules';
import { ShapeView } from './ShapeView';
import { TextView } from './TextView';
import { InkView } from './InkView';

export interface RenderEnv {
  playing: boolean;
  onTextMeasure?: (id: string, h: number) => void;
  onModuleConfig?: (id: string, patch: Record<string, unknown>) => void;
}

export function layerTransform(l: Layer) {
  const { x, y, rotation, scale, flipX } = l.t;
  return `translate(${x - l.w / 2}px, ${y - l.h / 2}px) rotate(${rotation}deg) scale(${flipX ? -scale : scale}, ${scale})`;
}

function ImageContent({ l }: { l: ImageLayer }) {
  const url = useAssetUrl(l.assetId);
  if (!url) return <div className="img-loading" />;
  return <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block', objectFit: 'fill' }} />;
}

function ModuleContent({ l, env }: { l: ModuleLayer; env: RenderEnv }) {
  const host = useRef<HTMLDivElement>(null);
  const inst = useRef<ModuleInstance | null>(null);
  const def = getModule(l.moduleId);
  const ctx = {
    playing: env.playing, width: l.w, height: l.h, config: l.config,
    saveConfig: (patch: Record<string, unknown>) => env.onModuleConfig?.(l.id, patch),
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

function Content({ l, env }: { l: Layer; env: RenderEnv }) {
  switch (l.kind) {
    case 'image': return <ImageContent l={l} />;
    case 'shape': return <ShapeView l={l} />;
    case 'text': return <TextView l={l} onMeasure={env.onTextMeasure ? (h) => env.onTextMeasure!(l.id, h) : undefined} />;
    case 'module': return <ModuleContent l={l} env={env} />;
    case 'ink': return <InkView l={l} playing={env.playing} />;
    case 'group':
      return (
        <div style={{ position: 'absolute', left: l.w / 2, top: l.h / 2, transformStyle: 'preserve-3d' }}>
          {l.children.map((c) => <LayerView key={c.id} l={c} env={env} />)}
        </div>
      );
  }
}

export const LayerView = memo(function LayerView({ l, env, top }: { l: Layer; env: RenderEnv; top?: boolean }) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (l.hidden) return null;
  const mask = l.mask && l.mask !== 'none' ? maskPath(l.mask, l.maskSeed ?? 1, l.w, l.h) : null;

  const outer: CSSProperties = {
    position: 'absolute', left: 0, top: 0, width: l.w, height: l.h,
    transform: layerTransform(l), transformOrigin: 'center center',
    opacity: l.opacity, mixBlendMode: l.blend === 'normal' ? undefined : l.blend,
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
  if (l.shadow) filters.push(`drop-shadow(${l.shadow.x}px ${l.shadow.y}px ${l.shadow.blur}px ${l.shadow.color})`);

  return (
    <div className="layer" style={outer} data-layer-id={l.id} data-top={top ? '1' : undefined}
      data-light={(l.kind === 'module' && getModule(l.moduleId)?.emitsLight) || (l.kind === 'text' && l.look === 'neon')
        || (l.kind === 'ink' && l.strokes.some((s) => s.pen === 'neon')) ? '1' : undefined}>
      {/* the interactive runtime animates this node; the outer one keeps the saved transform */}
      <div data-anim className="anim" style={{ width: '100%', height: '100%', transformStyle: 'preserve-3d' }}>
      <div style={{ width: '100%', height: '100%', filter: filters.length ? filters.join(' ') : undefined }}>
        {mask && (
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
            <clipPath id={`m-${clipId}`} clipPathUnits="objectBoundingBox"><path d={mask} /></clipPath>
          </svg>
        )}
        <div style={{ width: '100%', height: '100%', clipPath: mask ? `url(#m-${clipId})` : undefined }}>
          <Content l={l} env={env} />
        </div>
      </div>
      </div>
    </div>
  );
});
