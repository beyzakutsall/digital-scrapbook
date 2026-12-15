import { useId } from 'react';
import type { ShapeLayer } from '../model/types';
import {
  blobPath, heartPath, roundedRectPath, scallopPath, starPath, tapePath, ticketPath,
} from '../lib/geometry';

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
