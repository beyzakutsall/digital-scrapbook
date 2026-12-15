// How paper behaves on the page: it lifts and casts two shadows, shows a cut edge with
// thickness, is held by tape or photo corners, can be cut, torn, windowed and peeled up at
// a corner. Everything is drawn from the layer's fields; nothing is baked into pictures.

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { Corner, Layer, MaterialKind } from '../model/types';
import { cutPathD, holesClipD, tearCoreD } from '../lib/cutpath';
import { rng } from '../lib/geometry';

/** Light comes from the top left of the page, like the book's 3D sun. */
const SUN = { x: 0.34, y: 0.58 };

const PAPERY: MaterialKind[] = ['paper', 'cardstock', 'photo', 'vellum'];

export const defaultThickness = (k: MaterialKind | undefined) =>
  k === 'cardstock' ? 2.4 : k === 'photo' ? 1.3 : k === 'puffy' ? 3 : k === 'epoxy' ? 2 : k === 'acetate' ? 0.5 : 0.8;

/** Effective lift: what the user set, or what the mount implies. */
export function liftOf(l: Layer) {
  if (l.lift != null) return l.lift;
  return l.mount === 'popDot' ? 14 : l.mount === 'cornerTape' ? 2.5 : l.mount === 'photoCorners' ? 1.5 : 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * A page-space offset expressed in the layer's own (rotated, scaled, maybe mirrored) frame,
 * as a CSS length; `tiltK` adds a gyroscope term driven by the --tx/--ty page variables.
 */
function local(l: Layer, px: number, py: number, tiltK = 0): [string, string] {
  const a = (l.t.rotation * Math.PI) / 180, s = l.t.scale || 1, f = l.t.flipX ? -1 : 1;
  const c = Math.cos(a), sn = Math.sin(a);
  const lx = ((c * px + sn * py) / s) * f, ly = (-sn * px + c * py) / s;
  if (!tiltK) return [`${r2(lx)}px`, `${r2(ly)}px`];
  // tilt vector (tx, ty) * tiltK, rotated the same way
  const ax = (c * tiltK / s) * f, bx = (sn * tiltK / s) * f, ay = -sn * tiltK / s, by = c * tiltK / s;
  return [
    `calc(${r2(lx)}px + var(--tx, 0) * ${r2(ax)}px + var(--ty, 0) * ${r2(bx)}px)`,
    `calc(${r2(ly)}px + var(--tx, 0) * ${r2(ay)}px + var(--ty, 0) * ${r2(by)}px)`,
  ];
}

/** Cut edge, contact shadow and cast shadow, in that order (each traces the one before). */
export function paperFilters(l: Layer): string[] {
  const out: string[] = [];
  const kind = l.material?.kind;
  const cutish = !!(l.cut || l.holes?.length) && (l.kind === 'image' || l.kind === 'shape' || l.kind === 'group');
  if ((kind && PAPERY.includes(kind)) || cutish) {
    const T = l.material?.thickness ?? defaultThickness(kind);
    const [hx, hy] = local(l, 0, -0.7);
    out.push(`drop-shadow(${hx} ${hy} 0 rgba(255,255,255,.6))`);
    const [ex, ey] = local(l, T * 0.25, T);
    out.push(`drop-shadow(${ex} ${ey} 0 rgba(72,52,32,${kind === 'cardstock' ? 0.45 : 0.3}))`);
  }
  const L = liftOf(l);
  if (L > 0) {
    const pop = l.mount === 'popDot';
    const [cx, cy] = local(l, SUN.x * Math.min(L, 3) * 0.5, SUN.y * Math.min(L, 3) * 0.5);
    out.push(`drop-shadow(${cx} ${cy} ${r2(0.6 + Math.min(L, 6) * 0.12)}px rgba(30,20,10,.34))`);
    const [sx, sy] = local(l, SUN.x * L, SUN.y * L, pop ? -L * 0.7 : 0);
    out.push(`drop-shadow(${sx} ${sy} ${r2(1 + L * 0.95)}px rgba(40,25,10,${r2(Math.max(0.14, 0.32 - L * 0.003))}))`);
  }
  return out;
}

/** Pop-dots float: the piece slides a little against the page when the tablet tilts. */
export function parallaxStyle(l: Layer): CSSProperties | undefined {
  if (l.mount !== 'popDot') return undefined;
  const [x, y] = local(l, 0, 0, liftOf(l) * 0.32);
  return { transform: `translate(${x}, ${y})` };
}

// ---------- clips: cut outlines, windows, a peeled corner ----------

function curlPoly(corner: Corner, s: number, w: number, h: number) {
  const u = Math.min(0.95, s / w), v = Math.min(0.95, s / h);
  switch (corner) {
    case 'tl': return `M${u},0 L1,0 L1,1 L0,1 L0,${v} Z`;
    case 'tr': return `M0,0 L${1 - u},0 L1,${v} L1,1 L0,1 Z`;
    case 'bl': return `M0,0 L1,0 L1,1 L${u},1 L0,${1 - v} Z`;
    case 'br': return `M0,0 L1,0 L1,${1 - v} L${1 - u},1 L0,1 Z`;
  }
}

/** Nested clipping wrappers: each cut outline, then the windows, then the peeled corner. */
export function PaperClips({ l, uid, children }: { l: Layer; uid: string; children: ReactNode }) {
  const keepDs = useMemo(() => (l.cut?.keep ?? []).map((k) => cutPathD(k, l.w, l.h)), [l.cut, l.w, l.h]);
  const holesD = useMemo(() => (l.holes?.length ? holesClipD(l.holes) : null), [l.holes]);
  const curl = l.material?.curl && l.material.curl.size > 4 ? curlPoly(l.material.curl.corner, l.material.curl.size, l.w, l.h) : null;
  if (!keepDs.length && !holesD && !curl) return <>{children}</>;
  const clips: { id: string; d: string; evenodd?: boolean }[] = [
    ...keepDs.map((d, i) => ({ id: `k${i}-${uid}`, d })),
    ...(holesD ? [{ id: `h-${uid}`, d: holesD, evenodd: true }] : []),
    ...(curl ? [{ id: `c-${uid}`, d: curl }] : []),
  ];
  let inner: ReactNode = children;
  for (let i = clips.length - 1; i >= 0; i--) {
    inner = <div style={{ width: '100%', height: '100%', clipPath: `url(#${clips[i].id})` }}>{inner}</div>;
  }
  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        {clips.map((c) => (
          <clipPath key={c.id} id={c.id} clipPathUnits="objectBoundingBox">
            <path d={c.d} clipRule={c.evenodd ? 'evenodd' : undefined} fillRule={c.evenodd ? 'evenodd' : undefined} />
          </clipPath>
        ))}
      </svg>
      {inner}
    </>
  );
}

/** The paper core showing along a torn edge (drawn inside the clips, over the content). */
export function TearCores({ l }: { l: Layer }) {
  const tears = l.cut?.tears;
  const paths = useMemo(() => (tears ?? []).map((t) => ({ ...tearCoreD(t.pts, l.w, l.h, t.seed, t.core ?? 1), seed: t.seed })), [tears, l.w, l.h]);
  if (!paths.length) return null;
  const core = l.material?.back ?? '#fffdf6';
  return (
    <svg width={l.w} height={l.h} viewBox={`0 0 ${l.w} ${l.h}`} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden>
      {paths.map((p) => (
        <g key={p.seed}>
          <path d={p.band} fill={core} opacity={0.96} />
          <path d={p.fibres} stroke={core} strokeOpacity={0.75} strokeWidth={Math.max(0.8, Math.min(l.w, l.h) * 0.0018)} strokeLinecap="round" fill="none" />
        </g>
      ))}
    </svg>
  );
}

/** The peeled-up corner: the back of the paper, folded over, with its own shadow. */
export function CurlFlap({ l }: { l: Layer }) {
  const c = l.material?.curl;
  if (!c || c.size <= 4) return null;
  const s = Math.min(c.size, l.w * 0.95, l.h * 0.95);
  const back = l.material?.back ?? '#f8f4ea';
  // tip of the fold, reflected over the crease; flaps are drawn for the top-left and mirrored
  const sx = c.corner === 'tr' || c.corner === 'br' ? -1 : 1;
  const sy = c.corner === 'bl' || c.corner === 'br' ? -1 : 1;
  const ox = sx < 0 ? l.w : 0, oy = sy < 0 ? l.h : 0;
  const bulge = s * 0.1;
  const d = `M${s},0 Q${s + bulge * 0.4},${s * 0.55} ${s * 0.92},${s * 0.92} Q${s * 0.55},${s + bulge * 0.4} 0,${s} Z`;
  const gid = `curl-${l.id}`;
  return (
    <svg width={l.w} height={l.h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.45" stopColor="#000" stopOpacity="0.16" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#000" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <g transform={`translate(${ox} ${oy}) scale(${sx} ${sy})`} style={{ filter: `drop-shadow(${2 * sx}px ${3 * sy}px 4px rgba(40,25,10,.32))` }}>
        <path d={d} fill={back} />
        <path d={d} fill={`url(#${gid})`} />
        <path d={`M${s},0 L0,${s}`} stroke="rgba(255,255,255,.7)" strokeWidth={1.2} />
      </g>
    </svg>
  );
}

// ---------- mounts: tape at the corners, photo corners ----------

const TAPES = ['#f7c6d4', '#cddafd', '#fdf0c4', '#cfe8d0', '#e9d3a6', '#e5d4f5', '#f9d8b8'];
const hash = (s: string) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

function tornStrip(len: number, wid: number, seed: number) {
  const r = rng(seed);
  const teeth = 6;
  let d = `M0,0 L${len},0`;
  for (let i = 1; i <= teeth; i++) d += ` L${r2(len + (r() - 0.5) * wid * 0.16)},${r2((i / teeth) * wid)}`;
  d += ` L0,${wid}`;
  for (let i = teeth - 1; i >= 0; i--) d += ` L${r2((r() - 0.5) * wid * 0.16)},${r2((i / teeth) * wid)}`;
  return `${d} Z`;
}

export function MountDecor({ l }: { l: Layer }) {
  // corners hold a rectangle: once it has been cut to a shape they have nothing to hold
  if ((l.mount !== 'cornerTape' && l.mount !== 'photoCorners') || l.cut?.keep.length) return null;
  const m = Math.min(l.w, l.h);
  const corners: [number, number, number][] = [[0, 0, -45], [l.w, 0, 45], [l.w, l.h, -45], [0, l.h, 45]];
  if (l.mount === 'cornerTape') {
    const seed = hash(l.id);
    const color = TAPES[seed % TAPES.length];
    const len = Math.max(60, Math.min(180, m * 0.3)), wid = len * 0.36;
    return (
      <svg width={l.w} height={l.h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
        {corners.map(([x, y, a], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${a + ((seed >> i) % 9) - 4}) translate(${-len / 2} ${-wid / 2})`} style={{ mixBlendMode: 'multiply' }}>
            <path d={tornStrip(len, wid, seed + i * 977)} fill={color} fillOpacity={0.82} />
            <path d={`M${len * 0.15},${wid * 0.2} L${len * 0.85},${wid * 0.32}`} stroke="#fff" strokeOpacity={0.35} strokeWidth={wid * 0.12} strokeLinecap="round" />
          </g>
        ))}
      </svg>
    );
  }
  const k = Math.max(44, Math.min(140, m * 0.2));
  return (
    <svg width={l.w} height={l.h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', filter: 'drop-shadow(0.6px 1px 0.8px rgba(0,0,0,.35))' }} aria-hidden>
      {[[0, 0, 1, 1], [l.w, 0, -1, 1], [l.w, l.h, -1, -1], [0, l.h, 1, -1]].map(([x, y, sx, sy], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
          <path d={`M${-k * 0.12},${-k * 0.12} L${k},${-k * 0.12} L${-k * 0.12},${k} Z`} fill="#2a2522" />
          <path d={`M${k * 0.95},${-k * 0.08} L${-k * 0.08},${k * 0.95}`} stroke="#fff" strokeOpacity={0.18} strokeWidth={1.5} />
        </g>
      ))}
    </svg>
  );
}

// ---------- puffy and epoxy shine (for pictures and shapes) ----------

/** A dome of light and shade masked to the picture's own outline; it slides with tilt. */
export function Gloss({ l, url }: { l: Layer; url: string }) {
  const kind = l.material?.kind;
  if (kind !== 'puffy' && kind !== 'epoxy') return null;
  const m = Math.min(l.w, l.h);
  const d = Math.max(3, m * (kind === 'puffy' ? 0.03 : 0.015));
  const mask = (pos: string): CSSProperties => ({
    WebkitMaskImage: `url("${url}"), url("${url}")`, maskImage: `url("${url}"), url("${url}")`,
    WebkitMaskSize: '100% 100%, 100% 100%', maskSize: '100% 100%, 100% 100%',
    WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
    WebkitMaskPosition: `0 0, ${pos}`, maskPosition: `0 0, ${pos}`,
    WebkitMaskComposite: 'source-out', maskComposite: 'subtract',
  });
  const single: CSSProperties = {
    WebkitMaskImage: `url("${url}")`, maskImage: `url("${url}")`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
    WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
  };
  const hx = 'calc(30% + var(--tx, 0) * -16%)', hy = 'calc(24% + var(--ty, 0) * -16%)';
  const fill: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };
  return (
    <>
      {/* shade inside the lower-right rim, light inside the upper-left one */}
      <div style={{ ...fill, ...mask(`${-d}px ${-d}px`), background: `rgba(40,25,10,${kind === 'puffy' ? 0.34 : 0.22})`, filter: `blur(${r2(d * 0.6)}px)` }} />
      <div style={{ ...fill, ...mask(`${d}px ${d}px`), background: `rgba(255,255,255,${kind === 'puffy' ? 0.45 : 0.6})`, filter: `blur(${r2(d * 0.4)}px)` }} />
      <div style={{
        ...fill, ...single, mixBlendMode: 'screen',
        background: kind === 'puffy'
          ? `radial-gradient(ellipse 48% 36% at ${hx} ${hy}, rgba(255,255,255,.55), rgba(255,255,255,0) 70%)`
          : `radial-gradient(ellipse 20% 11% at ${hx} ${hy}, rgba(255,255,255,.95), rgba(255,255,255,0) 100%), radial-gradient(ellipse 60% 45% at ${hx} ${hy}, rgba(255,255,255,.25), rgba(255,255,255,0) 70%)`,
      }} />
    </>
  );
}
