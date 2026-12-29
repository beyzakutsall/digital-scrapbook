import { useId } from 'react';
import type { BlendMode, Layer, ShapeLayer } from '../model/types';
import {
  blobPath, heartPath, rng, roundedRectPath, scallopPath, starPath, tapePath, tapePathPx, ticketPath,
} from '../lib/geometry';

/** Light fills vanish under multiply, so pale tape stays normal and lets light through instead. */
export function isPale(c: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.88;
}

/** Blend a layer uses when left on "normal": coloured washi multiplies into the paper like ink. */
export const naturalBlend = (l: Layer): BlendMode | undefined =>
  l.kind === 'shape' && l.shape === 'tape' && !isPale(l.fill) ? 'multiply' : undefined;

/** Washi: translucent, so the paper's grain shows through; a few creases; two torn ends. */
let fibreUrl: string | null = null;
/** Mulberry-paper fibres for washi: pale strands and a few darker ones, tiling. */
function washiFibres() {
  if (fibreUrl) return fibreUrl;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = rng(77);
  for (let i = 0; i < 700; i++) {
    let x = r() * 256, y = r() * 256, a = r() * Math.PI * 2;
    g.strokeStyle = r() < 0.75 ? `rgba(255,255,255,${0.25 + r() * 0.35})` : `rgba(60,40,20,${0.08 + r() * 0.08})`;
    g.lineWidth = 0.5 + r() * 0.9;
    g.beginPath();
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) g.moveTo(x + ox, y + oy);
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 4; y += Math.sin(a) * 4; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 1800; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(80,60,40,.06)'; g.fillRect(r() * 256, r() * 256, 1, 1); }
  fibreUrl = c.toDataURL('image/png');
  return fibreUrl;
}

function TapeView({ l, pid, cid }: { l: ShapeLayer; pid: string; cid: string }) {
  const d = tapePathPx(l.seed, l.w, l.h);
  const r = rng(l.seed ^ 0x9e3779b9);
  const creases = Array.from({ length: 2 + Math.floor(r() * 3) }, () => {
    const x = l.w * (0.12 + r() * 0.76), skew = (r() - 0.5) * l.h * 0.5;
    return { x, skew, light: r() > 0.4, wid: 1.5 + r() * 3.5 };
  });
  const hasPattern = l.pattern && l.pattern !== 'none';
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${l.w} ${l.h}`} preserveAspectRatio="none"
      style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        {hasPattern && <Pattern id={pid} kind={l.pattern!} color={l.patternColor ?? 'rgba(255,255,255,.5)'} />}
        <clipPath id={cid}><path d={d} /></clipPath>
        <pattern id={`${cid}-f`} width="256" height="256" patternUnits="userSpaceOnUse">
          <image href={washiFibres()} width="256" height="256" />
        </pattern>
        <linearGradient id={`${cid}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <path d={d} fill={l.fill} fillOpacity={isPale(l.fill) ? 0.72 : 0.88} />
      <g clipPath={`url(#${cid})`}>
        {hasPattern && <rect width={l.w} height={l.h} fill={`url(#${pid})`} />}
        <rect width={l.w} height={l.h} fill={`url(#${cid}-f)`} />
        <rect width={l.w} height={l.h} fill={`url(#${cid}-g)`} />
        {creases.map((c, i) => (
          <path key={i} d={`M${c.x - c.skew},0 L${c.x + c.skew},${l.h}`} stroke={c.light ? '#fff' : '#000'} strokeOpacity={c.light ? 0.28 : 0.07} strokeWidth={c.wid} />
        ))}
      </g>
      {l.strokeWidth > 0 && <path d={d} fill="none" stroke={l.stroke} strokeWidth={l.strokeWidth} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function shapeUnitPath(l: Pick<ShapeLayer, 'shape' | 'seed' | 'radius' | 'w' | 'h'>): string {
  switch (l.shape) {
    case 'circle': return 'M0.5,0 A0.5,0.5 0 1 1 0.4999,0 Z';
    case 'heart': return heartPath();
    case 'star': return starPath();
    case 'scallop': return scallopPath();
    case 'tape': return tapePath(l.seed);
    case 'blob': return blobPath(l.seed);
    case 'ticket': return ticketPath();
    default: {
      const r = Math.min(l.radius, Math.min(l.w, l.h) / 2);
      return r > 0 ? roundedRectPath(r / l.w, r / l.h) : 'M0,0 L1,0 L1,1 L0,1 Z';
    }
  }
}

function Pattern({ id, kind, color }: { id: string; kind: string; color: string }) {
  switch (kind) {
    case 'stripes':
      return (
        <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="28" fill={color} />
        </pattern>
      );
    case 'dots':
      return (
        <pattern id={id} width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="13" cy="13" r="5" fill={color} />
        </pattern>
      );
    case 'grid':
      return (
        <pattern id={id} width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M30 0 L0 0 0 30" fill="none" stroke={color} strokeWidth="3" />
        </pattern>
      );
    case 'gingham':
      return (
        <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="20" height="40" fill={color} />
          <rect width="40" height="20" fill={color} />
        </pattern>
      );
    default:
      return null;
  }
}

export function ShapeView({ l }: { l: ShapeLayer }) {
  const uidBase = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const d = shapeUnitPath(l);
  const pid = `pat-${uidBase}`;
  const cid = `clip-${uidBase}`;
  const hasPattern = l.pattern && l.pattern !== 'none';
  if (l.shape === 'tape') return <TapeView l={l} pid={pid} cid={cid} />;
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${l.w} ${l.h}`} preserveAspectRatio="none" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        {hasPattern && <Pattern id={pid} kind={l.pattern!} color={l.patternColor ?? 'rgba(255,255,255,.5)'} />}
        <clipPath id={cid}>
          <path d={d} transform={`scale(${l.w},${l.h})`} />
        </clipPath>
      </defs>
      <path d={d} transform={`scale(${l.w},${l.h})`} fill={l.fill} />
      {hasPattern && <rect width={l.w} height={l.h} fill={`url(#${pid})`} clipPath={`url(#${cid})`} />}
      {l.strokeWidth > 0 && (
        <path
          d={d} transform={`scale(${l.w},${l.h})`} fill="none" stroke={l.stroke}
          strokeWidth={l.strokeWidth} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
