// Two-page book reader. At rest the open spread is the live DOM page (everything stays
// interactive) and a transparent WebGL layer on top draws only the paper pop-ups that
// stand in the gutter. When a page is turned, the stage swaps to snapshots: the leaf is
// a real curling sheet wearing both pages, and the pop-ups fold and unfold with it.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { domToCanvas } from 'modern-screenshot';
import { useStore } from '../state/store';
import { PageView } from '../render/PageView';
import { CoverView } from '../render/CoverView';
import type { RenderEnv } from '../render/LayerView';
import type { Page, Popup } from '../model/types';
import { Icon } from '../ui/Icon';
import { modelsOf, type ModelItem } from './modelSet';
import { onModelTap } from '../anim3d/triggers';
import { BookStage, type FlipSetup } from './BookStage';
import { AssetTextures } from './popupTextures';
import { angleForEdgeX } from './curl';
import { spreadPicture, type SpreadPicture } from './composer';
import { requestFrames } from '../engine/frames';
import { onRasterStats, rasterStats, setTurning } from './LayerRasterizer';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';
import { holesFor } from '../lib/windows';

const BEND = 0.9;

interface FlipState {
  lo: number;                 // the turning leaf sits between spread lo and lo + 1 (lo = -1: cover)
  a: number;                  // 0 = leaf on the right (spread lo open) … π = on the left (lo + 1)
  twist: number;
  ready: boolean;
  drag: { id: number; x0: number; edge0: number; lastX: number; lastT: number; vx: number } | null;
  anim: { from: number; to: number; t0: number; dur: number } | null;
}


const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** A satin ribbon bookmark with a little charm, hanging from the spine. Tap the charm. */
/** Ring binding: punched holes along both inner edges and metal rings arching over the gutter. */
function RingBinding({ H, W, holesOnly }: { H: number; W: number; holesOnly?: boolean }) {
  const n = Math.max(4, Math.round(H / 105));
  const gap = H / n;
  const dx = Math.max(14, W * 0.045), r = Math.max(4, W * 0.011), lift = dx * 0.55;
  const cx = W;
  return (
    <svg className="bk-rings" width={2 * W} height={H} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }} aria-hidden>
      <defs>
        <linearGradient id="ring-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8d949b" />
          <stop offset="0.35" stopColor="#f4f6f8" />
          <stop offset="0.55" stopColor="#b9c0c6" />
          <stop offset="1" stopColor="#6c737a" />
        </linearGradient>
      </defs>
      {Array.from({ length: n }, (_, i) => {
        const y = gap * (i + 0.5);
        const arc = `M${cx - dx},${y} C${cx - dx},${y - lift * 1.3} ${cx + dx},${y - lift * 1.3} ${cx + dx},${y}`;
        return (
          <g key={i}>
            <ellipse cx={cx - dx} cy={y} rx={r} ry={r * 0.9} fill="#2b2420" opacity={0.78} />
            <ellipse cx={cx + dx} cy={y} rx={r} ry={r * 0.9} fill="#2b2420" opacity={0.78} />
            {!holesOnly && (
              <>
                <path d={arc} fill="none" stroke="rgba(30,20,10,.28)" strokeWidth={r * 0.9} strokeLinecap="round" transform={`translate(${r * 0.4} ${r * 0.9})`} />
                <path d={arc} fill="none" stroke="url(#ring-metal)" strokeWidth={r * 0.8} strokeLinecap="round" />
                <path d={arc} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={r * 0.18} strokeLinecap="round" transform={`translate(0 ${-r * 0.2})`} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Ribbon({ H, color, tilt }: { H: number; color: string; tilt: () => { x: number; y: number } }) {
  const path = useRef<SVGPathElement>(null);
  const charm = useRef<SVGGElement>(null);
  const st = useRef({ a: 0, v: 0 });
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = st.current, t = tilt();
      s.v += (-s.a * 9 + t.x * 1.2 - s.v * 1.6) * dt;
      s.a += s.v * dt;
      const L = 26, x0 = 0, y0 = H + 2;
      const ex = x0 + Math.sin(s.a) * L, ey = y0 + Math.cos(s.a) * L;
      path.current?.setAttribute('d', `M${x0 - 5} ${-6} L${x0 + 5} ${-6} L${x0 + 5} ${y0} Q${(x0 + ex) / 2 + 5} ${(y0 + ey) / 2} ${ex + 5} ${ey} L${ex} ${ey + 8} L${ex - 5} ${ey} Q${(x0 + ex) / 2 - 5} ${(y0 + ey) / 2} ${x0 - 5} ${y0} Z`);
      charm.current?.setAttribute('transform', `translate(${ex} ${ey + 14}) rotate(${-s.a * 57})`);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [H, tilt]);
  return (
    <svg className="bk-ribbon" width="80" height={H * 1.3} viewBox={`-40 -10 80 ${H * 1.3}`} style={{ left: 'calc(50% - 26px)', top: -6 }}>
      <defs>
        <linearGradient id="rb" x1="0" x2="1"><stop offset="0" stopColor={color} /><stop offset=".45" stopColor="#ffffff" stopOpacity=".35" /><stop offset=".55" stopColor={color} /><stop offset="1" stopColor={color} /></linearGradient>
      </defs>
      <path ref={path} fill={color} />
      <path d={`M-5 -6 L5 -6 L5 ${H + 2} L-5 ${H + 2} Z`} fill="url(#rb)" opacity=".4" />
      <g ref={charm} className="bk-charm" onPointerDown={(e) => {
        e.stopPropagation();
        st.current.v += (Math.random() > 0.5 ? 1 : -1) * 2.4;
        play('ring', { pitch: 1.4 + Math.random() * 0.3, volume: 0.5 });
        haptic('light');
      }}>
        <circle r="3" cy="-4" fill="#c9a24a" />
        <path d="M0 18 C-16 6 -18 -6 -9 -10 C-4 -12 0 -8 0 -5 C0 -8 4 -12 9 -10 C18 -6 16 6 0 18Z" fill="#e0b54e" stroke="#8f6b1e" strokeWidth="1.4" />
        <path d="M-6 -5 C-4 -8 -1 -7 -1 -5" stroke="#fff6d0" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** A page picture shown under the live spread (seen through its windows); fills in as it arrives. */
function SnapHalf({ pic, side, style }: { pic: SpreadPicture; side: 0 | 1; style: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const el = ref.current;
      if (!el) return;
      const c = side ? pic.right : pic.left;
      el.width = c.width;
      el.height = c.height;
      el.getContext('2d')!.drawImage(c, 0, 0);
    };
    draw();
    return pic.subscribe(draw);
  }, [pic, side]);
  return <canvas ref={ref} style={{ position: 'absolute', top: 0, ...style }} />;
}

/** Developer counter: frame time while turning, and what the layer pictures cost. */
function DevStats({ fps }: { fps: React.MutableRefObject<number> }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    const off = onRasterStats(() => tick((n) => n + 1));
    return () => { clearInterval(id); off(); };
  }, []);
  return (
    <div className="dev-stats">
      {fps.current ? `${Math.round(fps.current)} fps` : '— fps'} · doku {Math.round(rasterStats.bytes / 1048576)} MB ({rasterStats.entries})
      · basılan {rasterStats.made} · önbellekten {rasterStats.hits} · son parti {rasterStats.lastMs} ms
    </div>
  );
}

export function BookReader() {
  const journal = useStore((s) => s.journal)!;
  const quality = useStore((s) => s.settings.quality);
  const devStats = useStore((s) => s.settings.devStats);
  const fps = useRef(0);
  const startPage = useStore((s) => s.pageIndex);
  const last = journal.pages.length - 1;
  const [pos, setPos] = useState(Math.min(startPage, last));
  const [flipping, setFlipping] = useState(false);
  const [nightPick, setNight] = useState<boolean | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const stageEl = useRef<HTMLDivElement>(null);
  const canvasEl = useRef<HTMLCanvasElement>(null);
  const coverEl = useRef<HTMLDivElement>(null);   // off-screen copy used for the snapshot
  const [size, setSize] = useState({ w: 0, h: 0 });
  const stage = useRef<BookStage | null>(null);
  const textures = useRef<AssetTextures | null>(null);
  const flip = useRef<FlipState | null>(null);
  const tiltFn = useMemo(() => () => stage.current?.tilt ?? { x: 0, y: 0 }, []);
  const posRef = useRef(pos);
  posRef.current = pos;

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const k = size.w ? Math.min((size.w - 120) / (journal.pageW * 2), (size.h - 110) / journal.pageH) : 0.2;
  const W = journal.pageW * k, H = journal.pageH * k;
  const dpr = quality === 'battery' ? 1 : Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.5);
  const snapScale = Math.round(Math.min(2, k * dpr) * 20) / 20;

  // a contents dial on the page can ask for a spread: the book riffles there
  const navRef = useRef<(i: number) => void>(() => {});
  const env = useMemo<RenderEnv>(() => ({
    playing: true,
    stage3d: true,
    onNavigate: (i) => navRef.current(i),
    onModuleConfig: (id, patch) => useStore.getState().updateLayer(id, (l) => {
      if (l.kind === 'module') l.config = { ...l.config, ...patch };
    }, false),
  }), []);

  const popupsAt = (i: number): Popup[] => {
    const pages = useStore.getState().journal?.pages ?? [];
    return i >= 0 && i < pages.length ? pages[i].popups ?? [] : [];
  };
  const modelsAt = (i: number): ModelItem[] => {
    const j = useStore.getState().journal;
    return j && i >= 0 && i < j.pages.length ? modelsOf(j.pages[i], j.pageW) : [];
  };
  // taps on models reach the stage through the page
  useEffect(() => onModelTap((id) => { stage.current?.tapModel(id); }), []);

  // ---- three.js stage -----------------------------------------------------------
  useEffect(() => {
    const tx = new AssetTextures();
    textures.current = tx;
    const st = new BookStage(canvasEl.current!, tx, quality);
    stage.current = st;
    return () => {
      st.dispose();
      tx.dispose();
      stage.current = null;
    };
  }, [quality]);

  useEffect(() => {
    const st = stage.current;
    if (!st || !size.w) return;
    st.resize(size.w, size.h, W, H, k);
    st.setRings(journal.binding === 'rings');
    if (!flip.current) st.showResting(popupsAt(posRef.current), modelsAt(posRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, W, H, k, quality, journal.binding]);

  // pop-ups of the open spread (also when the page content changes)
  useEffect(() => {
    if (!flip.current) stage.current?.showResting(popupsAt(pos), modelsAt(pos));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, journal.pages]);

  // keep the editor on the spread being read
  useEffect(() => {
    if (pos >= 0 && pos !== useStore.getState().pageIndex) useStore.getState().setPage(pos);
  }, [pos]);

  // ---- page pictures (composed from cached layer pictures) ------------------------------
  const pic = (i: number, urgent = false) => {
    const pages = useStore.getState().journal?.pages ?? journal.pages;
    return spreadPicture(pages[i], { pageW: journal.pageW, pageH: journal.pageH, scale: snapScale, holes: holesFor(pages, i, journal.pageW), urgent });
  };

  if (import.meta.env.DEV) (window as unknown as { __pic: typeof pic }).__pic = pic;

  // what shows through windows cut in this spread: the next right page / the previous left page
  const holes = pos >= 0 ? holesFor(journal.pages, pos, journal.pageW) : [];
  const underRight = pos >= 0 && (journal.pages[pos]?.windows ?? []).length && pos + 1 <= last ? pic(pos + 1) : null;
  const underLeft = pos >= 0 && (journal.pages[pos - 1]?.windows ?? []).length ? pic(pos - 1) : null;
  const under = { left: underLeft, right: underRight };
  const coverCache = useRef<{ key: unknown; c: Promise<HTMLCanvasElement> } | null>(null);
  const coverSnap = () => {
    if (coverCache.current?.key === journal.cover && coverEl.current) return coverCache.current.c;
    const node = coverEl.current;
    const c = node
      ? domToCanvas(node, { scale: dpr, backgroundColor: null })
      : Promise.resolve(Object.assign(document.createElement('canvas'), { width: 4, height: 4 }));
    coverCache.current = { key: journal.cover, c };
    return c;
  };

  // warm the neighbours once the live page has settled; magic boxes send a picture of
  // themselves now and then, so a turn always shows their latest look
  useEffect(() => {
    const t = setTimeout(() => {
      for (const i of [pos, pos + 1, pos - 1]) if (i >= 0 && i <= last) pic(i);
      if (pos <= 0) void coverSnap().catch(() => undefined);
    }, 300);
    const boxes = pos >= 0 && journal.pages[pos]?.layers.some((l) => l.kind === 'module' && l.moduleId === 'magicbox');
    const f = boxes ? setInterval(() => { if (!flip.current) requestFrames(); }, 2500) : 0;
    if (boxes) setTimeout(requestFrames, 900);
    return () => { clearTimeout(t); clearInterval(f); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, journal.pages, snapScale]);

  const liveSubs = useRef<(() => void)[]>([]);
  const watch = (pics: SpreadPicture[]) => {
    liveSubs.current.forEach((u) => u());
    liveSubs.current = pics.map((p) => p.subscribe(() => stage.current?.refresh()));
  };

  const setupFor = async (lo: number): Promise<FlipSetup> => {
    if (lo < 0) {
      const p0 = pic(0, true);
      const cover = await coverSnap();
      watch([p0]);
      return {
        dir: 1, left: null, right: p0.right, front: cover, back: p0.left, popupsLeftOfLeaf: [], popupsRightOfLeaf: popupsAt(0),
        lifted: { front: [], back: p0.lifted.filter((x) => x.side === 0), under: p0.lifted.filter((x) => x.side === 1) },
        models: { front: [], back: modelsAt(0).filter((x) => x.side === 0), under: modelsAt(0).filter((x) => x.side === 1) },
      };
    }
    // no waiting: the turn starts with what is ready and fills in as pictures arrive
    const a = pic(lo, true), b = pic(lo + 1, true);
    watch([a, b]);
    return {
      dir: 1, left: a.left, right: b.right, front: a.right, back: b.left, popupsLeftOfLeaf: popupsAt(lo), popupsRightOfLeaf: popupsAt(lo + 1),
      lifted: {
        front: a.lifted.filter((x) => x.side === 1),
        back: b.lifted.filter((x) => x.side === 0),
        under: [...a.lifted.filter((x) => x.side === 0), ...b.lifted.filter((x) => x.side === 1)],
      },
      models: {
        front: modelsAt(lo).filter((x) => x.side === 1),
        back: modelsAt(lo + 1).filter((x) => x.side === 0),
        under: [...modelsAt(lo).filter((x) => x.side === 0), ...modelsAt(lo + 1).filter((x) => x.side === 1)],
      },
    };
  };

  const startFlip = (lo: number, a: number, twist: number): FlipState => {
    const f: FlipState = { lo, a, twist, ready: false, drag: null, anim: null };
    flip.current = f;
    setTurning(true);
    const giveUp = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('pages not ready')), 9000));
    void Promise.race([setupFor(lo), giveUp]).then((setup) => {
      if (flip.current !== f || !stage.current) return;
      stage.current.beginFlip(setup);
      f.ready = true;
      if (f.anim) f.anim.t0 = performance.now();   // the turn starts when the pages are ready
      setFlipping(true);
    }).catch((e) => {
      console.warn('flip', e);
      if (flip.current !== f) return;
      // couldn't picture the pages: turn without the animation rather than getting stuck
      flip.current = null;
      setTurning(false);
      if (f.anim) setPos(f.anim.to > Math.PI / 2 ? f.lo + 1 : f.lo);
    });
    return f;
  };

  const finish = (f: FlipState) => {
    const newPos = f.a > Math.PI / 2 ? f.lo + 1 : f.lo;
    setPos(newPos);
    // let React paint the new spread under the snapshot planes, then reveal it
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      if (flip.current !== f) return;
      flip.current = null;
      setFlipping(false);
      setTurning(false);
      liveSubs.current.forEach((u) => u());
      liveSubs.current = [];
      requestAnimationFrame(() => {
        if (!flip.current) stage.current?.showResting(popupsAt(newPos), modelsAt(newPos));
        nextLeaf();
      });
    }, 70)));
  };

  const animateTo = (f: FlipState, to: number, dur?: number) => {
    const d = dur ?? 140 + 520 * Math.abs(to - f.a) / Math.PI;
    f.anim = { from: f.a, to, t0: performance.now(), dur: d };
  };

  // ---- render loop ------------------------------------------------------------------
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    let skip = false;
    let cleared = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const st = stage.current;
      if (!st) return;
      if (quality === 'battery' && (skip = !skip)) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      if (flip.current?.ready && now - prev > 0) fps.current = fps.current ? fps.current * 0.9 + (1000 / (now - prev)) * 0.1 : 1000 / (now - prev);
      prev = now;
      const f = flip.current;
      if (f?.anim && f.ready) {
        const t = Math.min(1, (now - f.anim.t0) / f.anim.dur);
        const e = f.drag === null && f.anim.dur > 650 ? easeInOut(t) : easeOut(t);
        f.a = f.anim.from + (f.anim.to - f.anim.from) * e;
        if (t >= 1) {
          f.anim = null;
          finish(f);
        }
      }
      if (f) {
        st.setCurl(f.a, f.twist);
        // a closed book sits centred; it slides over as the cover opens
        const tx = f.lo === -1 ? -(W / 2) * (1 - f.a / Math.PI) : 0;
        if (stageEl.current) stageEl.current.style.transform = `translateX(${tx}px)`;
      }
      if ((f && f.ready) || st.hasPopups) {
        st.render(dt);
        cleared = false;
      } else if (!f && !cleared) {
        st.renderer.clear();   // nothing to draw: clear once, then idle
        cleared = true;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality, W]);

  // resting position of the stage (closed book centred)
  useLayoutEffect(() => {
    if (!flip.current && stageEl.current) stageEl.current.style.transform = `translateX(${pos < 0 ? -W / 2 : 0}px)`;
  }, [pos, W]);

  // tilt the tablet → pop-ups lean and sway
  useEffect(() => {
    let base: { x: number; y: number } | null = null;
    const onTilt = (e: DeviceOrientationEvent) => {
      const st = stage.current;
      if (!st || e.beta == null || e.gamma == null) return;
      const ang = (screen.orientation?.angle ?? 0) % 360;
      let gx = e.gamma, gy = e.beta;
      if (ang === 90) [gx, gy] = [gy, -gx];
      else if (ang === 270 || ang === -90) [gx, gy] = [-gy, gx];
      else if (ang === 180) [gx, gy] = [-gx, -gy];
      base ??= { x: gx, y: gy };
      base.x += (gx - base.x) * 0.01;
      base.y += (gy - base.y) * 0.01;
      const c = (v: number) => Math.max(-1, Math.min(1, v));
      st.tilt.x += (c((gx - base.x) / 20) - st.tilt.x) * 0.3;
      st.tilt.y += (c((gy - base.y) / 20) - st.tilt.y) * 0.3;
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, []);

  // ---- input ------------------------------------------------------------------------
  const go = (dir: 1 | -1, dur = 900) => {
    if (flip.current) return;
    const p = posRef.current;
    if (dir === 1 && p >= last) return;
    if (dir === -1 && p <= -1) return;
    const lo = dir === 1 ? p : p - 1;
    const f = startFlip(lo, dir === 1 ? 0 : Math.PI, 0.25);
    animateTo(f, dir === 1 ? Math.PI : 0, dur);
    play(lo === -1 ? 'cover' : 'page', { pitch: 0.9 + Math.random() * 0.2 });
    haptic('light');
  };

  // riffle leaf by leaf to a spread asked for by the page (quicker when it is far)
  const pendingGo = useRef<number | null>(null);
  const nextLeaf = () => {
    const t = pendingGo.current;
    if (t == null || flip.current) return;
    const p = posRef.current;
    if (t === p) { pendingGo.current = null; return; }
    go(t > p ? 1 : -1, Math.abs(t - p) > 1 ? 460 : 820);
  };
  navRef.current = (i: number) => {
    pendingGo.current = Math.max(-1, Math.min(last, Math.round(i)));
    nextLeaf();
  };

  const drag0 = useRef<{ id: number; x: number; y: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-interactive], button, input, textarea')) return;
    requestFrames();
    const st = stage.current;
    if (st && !flip.current && canvasEl.current && st.pick(e.clientX, e.clientY, canvasEl.current.getBoundingClientRect())) {
      play('pop', { pitch: 1.1 + Math.random() * 0.3, volume: 0.6 });
      haptic('tick');
      return;
    }
    if (flip.current?.drag) return;
    drag0.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d0 = drag0.current;
    if (!d0 || d0.id !== e.pointerId) return;
    let f = flip.current;
    const dx = e.clientX - d0.x;
    if (!f) {
      if (Math.abs(dx) < 12) return;
      const p = posRef.current;
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      if ((dir === 1 && p >= last) || (dir === -1 && p <= -1)) return;
      const lo = dir === 1 ? p : p - 1;
      // grabbing high on the page lifts the top corner first (and vice versa)
      const rect = box.current!.getBoundingClientRect();
      const yn = -((d0.y - (rect.top + rect.height / 2)) / H);
      const twist = Math.max(-1, Math.min(1, yn * 1.8));
      f = startFlip(lo, dir === 1 ? 0 : Math.PI, twist);
      f.drag = { id: e.pointerId, x0: d0.x, edge0: dir === 1 ? W : -W, lastX: e.clientX, lastT: performance.now(), vx: 0 };
      haptic('tick');
    }
    const dr = f.drag;
    if (!dr || dr.id !== e.pointerId) return;
    const now = performance.now();
    const v = (e.clientX - dr.lastX) / Math.max(1, now - dr.lastT);
    dr.vx = dr.vx * 0.6 + v * 0.4;
    dr.lastX = e.clientX;
    dr.lastT = now;
    const edge = dr.edge0 + (e.clientX - dr.x0) * 1.1;
    f.anim = null;
    f.a = angleForEdgeX(edge, W, BEND);
  };

  const onUp = (e: React.PointerEvent) => {
    const d0 = drag0.current;
    if (d0?.id === e.pointerId) drag0.current = null;
    const f = flip.current;
    if (!f?.drag || f.drag.id !== e.pointerId) return;
    const vx = f.drag.vx;
    f.drag = null;
    let to = f.a > Math.PI / 2 ? Math.PI : 0;
    if (vx < -0.45) to = Math.PI;
    else if (vx > 0.45) to = 0;
    const startedOpen = f.lo === posRef.current ? 0 : Math.PI;
    if (to !== startedOpen) {
      play(f.lo === -1 ? 'cover' : 'page', { pitch: 0.9 + Math.random() * 0.2 });
      haptic('light');
    }
    animateTo(f, to);
  };

  // ---- view ---------------------------------------------------------------------------
  const n = journal.pages.length;
  const edgeL = pos < 0 ? 0 : 3 + Math.round(9 * (pos + 1) / n);
  const edgeR = pos < 0 ? 0 : 3 + Math.round(9 * (n - pos) / n);
  const spread: Page | null = pos >= 0 ? journal.pages[pos] : null;
  const night = nightPick ?? (spread?.darkness ?? 0) > 0.5;
  const cover = journal.cover;
  const ribbonColor = cover.color;

  return (
    <div className={`reader bk-reader ${night ? 'night' : ''}`} ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="bk-stage" ref={stageEl}>
        <div className="bk-book" style={{ width: 2 * W, height: H, left: `calc(50% - ${W}px)`, top: `calc(50% - ${H / 2}px)` }}>
          {pos >= 0 && (
            <div className="bk-board" style={{ background: cover.color }}>
              <span className="bk-edges l" style={{ width: edgeL }} />
              <span className="bk-edges r" style={{ width: edgeR }} />
            </div>
          )}
          {spread && (
            <div className="bk-spread" style={{ visibility: flipping ? 'hidden' : 'visible' }}>
              {/* until the picture is ready, the paper colour of the page behind shows through */}
              {(journal.pages[pos - 1]?.windows ?? []).length > 0 && !under.left && (
                <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, background: journal.pages[pos - 1].paper.color }} />
              )}
              {(spread.windows ?? []).length > 0 && !under.right && journal.pages[pos + 1] && (
                <div style={{ position: 'absolute', left: W, top: 0, width: W, height: H, background: (journal.pages[pos + 1].paperRight ?? journal.pages[pos + 1].paper).color }} />
              )}
              {under.left && <SnapHalf pic={under.left} side={0} style={{ left: 0, width: W, height: H }} />}
              {under.right && <SnapHalf pic={under.right} side={1} style={{ left: W, width: W, height: H }} />}
              <div style={{ transform: `scale(${k})`, transformOrigin: '0 0', width: journal.pageW * 2, height: journal.pageH, position: 'relative' }}>
                <PageView page={spread} w={journal.pageW * 2} h={journal.pageH} env={env} clip holes={holes} />
              </div>
              {journal.binding === 'rings' ? <RingBinding H={H} W={W} holesOnly /> : (
                <>
                  <div className="bk-stitch" style={{ height: H }} />
                  <Ribbon H={H} color={ribbonColor} tilt={tiltFn} />
                </>
              )}
            </div>
          )}
          {pos < 0 && (
            <div className="bk-cover" style={{ left: W, width: W, height: H, visibility: flipping ? 'hidden' : 'visible' }}>
              <CoverView cover={cover} w={journal.pageW} h={journal.pageH} width={W} />
            </div>
          )}
        </div>
        <canvas key={quality} ref={canvasEl} className="bk-canvas" />
      </div>
      {pos <= 0 && (
        <div className="bk-offscreen" aria-hidden>
          <div ref={coverEl} style={{ width: W, height: H }}>
            <CoverView cover={cover} w={journal.pageW} h={journal.pageH} width={W} />
          </div>
        </div>
      )}
      <button className="reader-nav prev" disabled={pos <= -1} onClick={() => go(-1)} aria-label="Önceki sayfa"><Icon name="back" size={28} /></button>
      <button className="reader-nav next" disabled={pos >= last} onClick={() => go(1)} aria-label="Sonraki sayfa">
        <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="back" size={28} /></span>
      </button>
      {devStats && <DevStats fps={fps} />}
      <div className="reader-pos">{pos < 0 ? 'Kapak' : `${pos * 2 + 1}–${pos * 2 + 2} / ${n * 2}`}</div>
      <button className={`night-btn ${night ? 'on' : ''}`} onClick={() => { setNight(!night); play('click'); }} aria-label="Işıkları kapat">
        {night ? '☀︎' : '☾'}
      </button>
    </div>
  );
}
