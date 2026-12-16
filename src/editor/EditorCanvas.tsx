import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore, type View } from '../state/store';
import { canvasW, defaultAnim3D, shapeLayer, textLayer, uid } from '../model/factory';
import { thinPath } from '../anim3d/motionPath';
import type { Corner, Layer, Stroke, TextLayer, Transform } from '../model/types';
import { drawStroke, strokesNear } from '../ink/draw';
import { knifeCut, scissorCut, tearAny } from '../lib/scissors';
import { holesFor, unitPath } from '../lib/windows';
import { play } from '../fx/sound';
import { haptic, tickMeter } from '../fx/haptics';
import { rustleLoop } from '../fx/sound';
import { flatten, pageToUnit, pairs, unitToPage, type V } from '../lib/cutpath';
import { findHolder } from '../lib/attach';
import { tr } from '../i18n/tr';
import { liftOf } from '../render/paperFx';
import { clamp, rot } from '../lib/geometry';
import { sampleColor } from '../lib/eyedrop';
import { PageView } from '../render/PageView';
import { layerTransform, type RenderEnv } from '../render/LayerView';
import { SelectionOverlay } from './SelectionOverlay';

type Pt = { x: number; y: number };

type Gesture =
  | { kind: 'none' }
  | { kind: 'pan'; start: Pt; view0: View }
  | { kind: 'move'; ids: string[]; start: Pt; t0: Record<string, Transform>; dirty: boolean }
  | { kind: 'scale' | 'rotate'; id: string; t0: Transform; startDist: number; startAngle: number; dirty: boolean }
  | { kind: 'width'; id: string; t0: Transform; w0: number; dirty: boolean }
  | { kind: 'pinch-view'; mid0: Pt; d0: number; a0: number; view0: View; anchor: Pt }
  | { kind: 'pinch-layer'; id: string; mid0: Pt; d0: number; a0: number; t0: Transform; dirty: boolean }
  | { kind: 'ink'; pointerId: number; stroke: Stroke }
  | { kind: 'erase'; pointerId: number; dirty: boolean }
  | { kind: 'scissor'; pointerId: number; pts: [number, number][]; travel: number; last: Pt }
  | { kind: 'tapePull'; pointerId: number; a: Pt; b: Pt; color: string }
  | { kind: 'curl'; id: string; corner: Corner; dirty: boolean; last: Pt; lastT: number; tick: ReturnType<typeof tickMeter>; sound: ReturnType<typeof rustleLoop> }
  | { kind: 'lift'; id: string; startY: number; lift0: number; dirty: boolean; last: Pt; lastT: number; tick: ReturnType<typeof tickMeter> }
  | { kind: 'cutHandle'; id: string; index: number; i: number; pts: V[]; dirty: boolean; last: Pt; tick: ReturnType<typeof tickMeter> };

const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a: Pt, b: Pt) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function snapAngle(deg: number, tol = 4) {
  const n = ((deg % 360) + 360) % 360;
  for (const target of [0, 45, 90, 135, 180, 225, 270, 315, 360]) {
    if (Math.abs(n - target) < (target % 90 === 0 ? tol : tol * 0.75)) return deg - n + target;
  }
  return deg;
}

export function EditorCanvas() {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const view = useStore((s) => s.view);
  const selection = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const pathEdit = useStore((s) => s.pathEdit);
  const cutEdit = useStore((s) => s.cutEdit);
  const page = journal.pages[pageIndex];
  const CW = canvasW(journal);

  const vpRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<{ v: number | false; h: boolean }>({ v: false, h: false });

  const pointers = useRef(new Map<number, Pt & { type: string }>());
  const gesture = useRef<Gesture>({ kind: 'none' });
  const penDown = useRef(false);
  const tapInfo = useRef<{ t: number; x: number; y: number; moved: boolean; layer: string | null } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const raf = useRef<number>(0);
  const pendingLive = useRef<Record<string, Partial<Layer>>>({});
  const overlay = useRef<HTMLCanvasElement>(null);
  const predicted = useRef<number[]>([]);
  const ovRaf = useRef(0);
  const penSeen = useRef(false);   // once the S Pen has drawn, fingers never draw (palm)

  // ---- viewport size + fit on open ----
  useLayoutEffect(() => {
    const el = vpRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (size.w && fitted.current !== journal.id) {
      fitted.current = journal.id;
      useStore.getState().fitView(size.w, size.h);
    }
  }, [size, journal.id]);

  // ---- coordinate helpers (always read the latest view) ----
  const toPage = useCallback((sx: number, sy: number, v: View = useStore.getState().view): Pt => {
    const r = vpRef.current!.getBoundingClientRect();
    const j = useStore.getState().journal!;
    const [dx, dy] = rot(sx - (r.left + r.width / 2 + v.x), sy - (r.top + r.height / 2 + v.y), -v.rotation);
    return { x: dx / v.zoom + canvasW(j) / 2, y: dy / v.zoom + j.pageH / 2 };
  }, []);

  const flushLive = useCallback(() => {
    raf.current = 0;
    const u = pendingLive.current;
    pendingLive.current = {};
    if (Object.keys(u).length) useStore.getState().liveTransforms(u);
  }, []);
  const queueLive = (id: string, patch: Partial<Layer>) => {
    pendingLive.current[id] = { ...pendingLive.current[id], ...patch };
    if (!raf.current) raf.current = requestAnimationFrame(flushLive);
  };

  const topLayerAt = (target: EventTarget | null): Layer | null => {
    const el = (target as HTMLElement | null)?.closest?.('[data-top]') as HTMLElement | null;
    if (!el) return null;
    const id = el.dataset.layerId!;
    return useStore.getState().page()?.layers.find((l) => l.id === id) ?? null;
  };

  const markDirty = (g: { dirty: boolean }) => {
    if (!g.dirty) {
      g.dirty = true;
      useStore.getState().checkpoint();
    }
  };

  const startTwoFinger = () => {
    const pts = [...pointers.current.values()];
    const [a, b] = pts;
    const s = useStore.getState();
    const g = gesture.current;
    // Two fingers on the selected layer transform the layer; anywhere else they move the view.
    const onLayer = g.kind === 'move' && g.ids.length === 1 && !s.settings.stylusOnly;
    if (onLayer) {
      const l = s.findLayer(g.ids[0])!;
      const pa = toPage(a.x, a.y), pb = toPage(b.x, b.y);
      gesture.current = {
        kind: 'pinch-layer', id: l.id, mid0: mid(pa, pb), d0: dist(pa, pb), a0: angle(pa, pb),
        t0: { ...l.t }, dirty: g.dirty,
      };
    } else {
      const m = mid(a, b);
      gesture.current = {
        kind: 'pinch-view', mid0: m, d0: dist(a, b), a0: angle(a, b), view0: { ...s.view }, anchor: toPage(m.x, m.y),
      };
    }
    clearTimeout(longPress.current);
    if (tapInfo.current) tapInfo.current.moved = true;
  };

  // ---- ink: the live stroke is drawn in screen space, crisp at any zoom ----
  const drawOverlay = () => {
    ovRaf.current = 0;
    const c = overlay.current, vp = vpRef.current;
    if (!c || !vp) return;
    const dpr = window.devicePixelRatio || 1;
    const W = vp.clientWidth, H = vp.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const gs = gesture.current;
    if (gs.kind !== 'ink' && gs.kind !== 'scissor' && gs.kind !== 'tapePull') return;
    const st = useStore.getState();
    const v = st.view, j = st.journal!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(W / 2 + v.x, H / 2 + v.y);
    g.rotate((v.rotation * Math.PI) / 180);
    g.scale(v.zoom, v.zoom);
    g.translate(-canvasW(j) / 2, -j.pageH / 2);
    if (gs.kind === 'tapePull') {
      const len = Math.hypot(gs.b.x - gs.a.x, gs.b.y - gs.a.y);
      g.save();
      g.translate(gs.a.x, gs.a.y);
      g.rotate(Math.atan2(gs.b.y - gs.a.y, gs.b.x - gs.a.x));
      g.globalAlpha = 0.78;
      g.fillStyle = gs.color;
      g.beginPath();
      g.moveTo(0, -45);
      for (let i = 0; i <= 8; i++) g.lineTo(len + (i % 2 ? 6 : -2), -45 + i * 11.25);
      g.lineTo(0, 45);
      for (let i = 8; i >= 0; i--) g.lineTo(i % 2 ? -6 : 2, -45 + i * 11.25);
      g.fill();
      g.globalAlpha = 0.35;
      g.fillStyle = '#ffffff';
      for (let x = 10; x < len; x += 36) g.fillRect(x, -45, 14, 90);
      g.restore();
      return;
    }
    if (gs.kind === 'scissor') {
      const tear = st.scissors?.mode === 'tear';
      const pts = tear && gs.pts.length > 1 ? [gs.pts[0], gs.pts[gs.pts.length - 1]] : gs.pts;
      g.lineWidth = 3 / v.zoom;
      g.setLineDash([12 / v.zoom, 8 / v.zoom]);
      g.strokeStyle = tear ? '#ffffff' : '#2b2b2b';
      g.shadowColor = 'rgba(0,0,0,.35)';
      g.shadowBlur = 3;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      const [lx, ly] = gs.pts[gs.pts.length - 1];
      const [px, py] = gs.pts[Math.max(0, gs.pts.length - 4)];
      g.setLineDash([]);
      g.save();
      g.translate(lx, ly);
      g.rotate(Math.atan2(ly - py, lx - px));
      g.font = `${44 / v.zoom}px system-ui`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tear ? '✋' : st.scissors?.mode === 'knife' ? '🔪' : '✂️', 0, 0);
      g.restore();
      return;
    }
    const pts = predicted.current.length ? [...gs.stroke.pts, ...predicted.current] : gs.stroke.pts;
    drawStroke(g, { ...gs.stroke, pts }, 0, true);
  };
  const queueOverlay = () => {
    if (!ovRaf.current) ovRaf.current = requestAnimationFrame(drawOverlay);
  };
  const inkPoint = (ev: PointerEvent, into: number[]) => {
    const q = toPage(ev.clientX, ev.clientY);
    const pr = ev.pointerType === 'pen' ? Math.max(0.05, ev.pressure || 0.5) : 0.5;
    into.push(Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(pr * 100) / 100);
  };
  const eraseAt = (g: { dirty: boolean }, clientX: number, clientY: number) => {
    const st = useStore.getState();
    const p = toPage(clientX, clientY);
    const r = 18 / st.view.zoom;
    const ids: string[] = [];
    for (const l of st.page()?.layers ?? []) {
      if (l.kind !== 'ink' || l.locked || l.hidden) continue;
      const [rx, ry] = rot(p.x - l.t.x, p.y - l.t.y, -l.t.rotation);
      ids.push(...strokesNear(l.strokes, rx / l.t.scale + l.w / 2, ry / l.t.scale + l.h / 2, r / l.t.scale));
    }
    if (ids.length) {
      st.eraseStrokes(ids, !g.dirty);
      g.dirty = true;
    }
  };

  // ---- pointer handlers ----
  const onPointerDown = async (e: React.PointerEvent) => {
    const s = useStore.getState();
    if (e.pointerType === 'touch') {
      // Palm rejection: ignore big contact patches and any touch while the pen is down.
      if (penDown.current || e.width > 44 || e.height > 44) return;
    }
    if (e.pointerType === 'pen') penDown.current = true;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

    if (pointers.current.size === 2) {
      if (gesture.current.kind === 'ink') {
        // a second finger: this was a pinch, not a drawing
        gesture.current = { kind: 'none' };
        predicted.current = [];
        queueOverlay();
      }
      startTwoFinger();
      return;
    }
    if (pointers.current.size > 2) return;

    if (s.scissors && !(s.settings.stylusOnly && e.pointerType === 'touch')) {
      const p0 = toPage(e.clientX, e.clientY);
      gesture.current = { kind: 'scissor', pointerId: e.pointerId, pts: [[p0.x, p0.y]], travel: 0, last: { x: e.clientX, y: e.clientY } };
      tapInfo.current = null;
      queueOverlay();
      return;
    }

    if (s.tool === 'tape' && !(s.settings.stylusOnly && e.pointerType === 'touch')) {
      const p0 = toPage(e.clientX, e.clientY);
      const colors = ['#f7c6d4', '#cddafd', '#fdf0c4', '#cfe8d0', '#e9d3a6', '#e5d4f5'];
      gesture.current = { kind: 'tapePull', pointerId: e.pointerId, a: p0, b: p0, color: colors[Math.floor(Math.random() * colors.length)] };
      tapInfo.current = null;
      play('tape', { volume: 0.7 });
      haptic('tick');
      return;
    }

    if (s.tool === 'draw' || s.tool === 'erase') {
      const fingersNavigate = e.pointerType === 'touch' && (s.settings.stylusOnly || penSeen.current);
      if (!fingersNavigate) {
        if (e.pointerType === 'pen') penSeen.current = true;
        // the S Pen's side button (or an eraser end) erases while held
        const eraser = s.tool === 'erase' || e.button === 5 || (e.buttons & 32) !== 0 || (e.pointerType === 'pen' && (e.buttons & 2) !== 0);
        tapInfo.current = null;
        if (eraser) {
          const g = { kind: 'erase' as const, pointerId: e.pointerId, dirty: false };
          gesture.current = g;
          eraseAt(g, e.clientX, e.clientY);
        } else {
          const pen = s.settings.pen;
          const stroke: Stroke = {
            id: uid(), pen: pen.type, color: pen.color, size: pen.size, opacity: pen.opacity, pts: [],
            seed: Math.floor(Math.random() * 1e9),
            ...(pen.rainbow ? { rainbow: pen.rainbow, hue: Math.floor(Math.random() * 360) } : {}),
            ...(pen.rainbow === 'palette' ? { palette: s.palettes[0]?.colors.slice(0, 6) ?? [] } : {}),
          };
          inkPoint(e.nativeEvent, stroke.pts);
          gesture.current = { kind: 'ink', pointerId: e.pointerId, stroke };
          queueOverlay();
        }
        return;
      }
      tapInfo.current = { t: performance.now(), x: e.clientX, y: e.clientY, moved: true, layer: null };
      gesture.current = { kind: 'pan', start: { x: e.clientX, y: e.clientY }, view0: { ...s.view } };
      return;
    }

    const p = toPage(e.clientX, e.clientY);

    if (s.pathEdit) {
      useStore.setState({ pathEdit: { ...s.pathEdit, points: [...s.pathEdit.points, [Math.round(p.x), Math.round(p.y)]] } });
      gesture.current = { kind: 'none' };
      return;
    }

    if (s.tool === 'text' && !(s.settings.stylusOnly && e.pointerType === 'touch')) {
      const t = textLayer(p.x, p.y, '', s.settings.lastFont || 'Caveat');
      t.size = 72;
      t.h = 100;
      t.w = 700;
      s.addLayer(t);
      useStore.setState({ editingText: t.id, tool: 'select' });
      gesture.current = { kind: 'none' };
      tapInfo.current = null;
      return;
    }

    if (s.tool === 'eyedropper') {
      const c = await sampleColor(s.page()!, p.x, p.y);
      if (s.eyedropTarget) s.eyedropTarget(c);
      else s.setActiveColor(c);
      useStore.setState({ tool: 'select', eyedropTarget: null });
      s.notify(`Seçilen renk ${c}`);
      gesture.current = { kind: 'none' };
      return;
    }

    const handle = (e.target as HTMLElement).closest?.('[data-handle]') as HTMLElement | null;
    const touchOnlyNavigates = s.settings.stylusOnly && e.pointerType === 'touch';

    // dragging a point of a cut outline (or a midpoint, which adds one)
    const cutPt = (e.target as Element).closest?.('[data-cut-pt]') as SVGElement | null;
    if (cutPt && s.cutEdit && !touchOnlyNavigates) {
      const l = s.findLayer(s.cutEdit.layerId);
      const k = l?.cut?.keep[s.cutEdit.index];
      if (l && k) {
        const pts = pairs(k.pts);
        let i = Number(cutPt.dataset.cutPt);
        if (cutPt.dataset.mid) {
          const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
          pts.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          i += 1;
        }
        gesture.current = { kind: 'cutHandle', id: l.id, index: s.cutEdit.index, i, pts, dirty: false, last: { x: e.clientX, y: e.clientY }, tick: tickMeter('handle') };
        tapInfo.current = null;
        haptic('tick');
        return;
      }
    }

    if (handle && !touchOnlyNavigates && s.selection.length === 1 && (handle.dataset.handle === 'curl' || handle.dataset.handle === 'lift')) {
      const l = s.findLayer(s.selection[0])!;
      const now = performance.now();
      if (handle.dataset.handle === 'curl') {
        gesture.current = {
          kind: 'curl', id: l.id, corner: handle.dataset.corner as Corner, dirty: false, last: { x: e.clientX, y: e.clientY }, lastT: now,
          tick: tickMeter('curl'), sound: rustleLoop(),
        };
      } else {
        gesture.current = { kind: 'lift', id: l.id, startY: e.clientY, lift0: liftOf(l), dirty: false, last: { x: e.clientX, y: e.clientY }, lastT: now, tick: tickMeter('lift') };
      }
      tapInfo.current = null;
      return;
    }

    if (handle && !touchOnlyNavigates && s.selection.length === 1) {
      const l = s.findLayer(s.selection[0])!;
      const kind = handle.dataset.handle!;
      if (kind === 'rotate' || kind === 'scale') {
        gesture.current = {
          kind, id: l.id, t0: { ...l.t }, dirty: false,
          startDist: Math.max(1, dist(p, { x: l.t.x, y: l.t.y })), startAngle: angle({ x: l.t.x, y: l.t.y }, p),
        };
      } else if (kind === 'width') {
        gesture.current = { kind: 'width', id: l.id, t0: { ...l.t }, w0: l.w, dirty: false };
      }
      return;
    }

    const hit = touchOnlyNavigates ? null : topLayerAt(e.target);
    tapInfo.current = { t: performance.now(), x: e.clientX, y: e.clientY, moved: false, layer: hit?.id ?? null };

    if (hit && !hit.locked) {
      const sel = s.selection.includes(hit.id) ? s.selection : [hit.id];
      if (!s.selection.includes(hit.id)) s.select(sel);
      const page = s.page()!;
      const t0: Record<string, Transform> = {};
      for (const id of sel) {
        const l = page.layers.find((x) => x.id === id);
        if (l && !l.locked) t0[id] = { ...l.t };
      }
      gesture.current = { kind: 'move', ids: Object.keys(t0), start: p, t0, dirty: false };
      // Long-press adds/removes a layer from a multi-selection.
      clearTimeout(longPress.current);
      longPress.current = setTimeout(() => {
        const ti = tapInfo.current;
        if (!ti || ti.moved) return;
        const cur = useStore.getState().selection;
        const next = cur.includes(hit.id) && cur.length > 1 ? cur.filter((x) => x !== hit.id) : [...new Set([...cur, hit.id])];
        useStore.getState().select(next);
        navigator.vibrate?.(15);
        ti.moved = true; // swallow the tap
        gesture.current = { kind: 'none' };
      }, 520);
    } else {
      if (hit?.locked) s.select([hit.id]);
      gesture.current = { kind: 'pan', start: { x: e.clientX, y: e.clientY }, view0: { ...s.view } };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const known = pointers.current.get(e.pointerId);
    if (!known) return;
    known.x = e.clientX;
    known.y = e.clientY;
    const ti = tapInfo.current;
    if (ti && !ti.moved && Math.hypot(e.clientX - ti.x, e.clientY - ti.y) > 8) {
      ti.moved = true;
      clearTimeout(longPress.current);
    }
    const s = useStore.getState();
    const g = gesture.current;
    const j = s.journal!;

    if (g.kind === 'ink' && g.pointerId === e.pointerId) {
      const ne = e.nativeEvent;
      const evs = ne.getCoalescedEvents?.() ?? [];
      for (const ev of evs.length ? evs : [ne]) inkPoint(ev, g.stroke.pts);
      const pr: number[] = [];
      for (const ev of ne.getPredictedEvents?.() ?? []) inkPoint(ev, pr);
      predicted.current = pr;
      queueOverlay();
      return;
    }
    if (g.kind === 'erase' && g.pointerId === e.pointerId) {
      eraseAt(g, e.clientX, e.clientY);
      return;
    }
    if (g.kind === 'tapePull' && g.pointerId === e.pointerId) {
      g.b = toPage(e.clientX, e.clientY);
      queueOverlay();
      return;
    }
    if (g.kind === 'scissor' && g.pointerId === e.pointerId) {
      const q = toPage(e.clientX, e.clientY);
      g.pts.push([q.x, q.y]);
      g.travel += Math.hypot(e.clientX - g.last.x, e.clientY - g.last.y);
      g.last = { x: e.clientX, y: e.clientY };
      // the blades close every few millimetres: snip… snip…
      if (g.travel > 46 && s.scissors?.mode === 'cut') {
        g.travel = 0;
        play('snip', { pitch: 0.85 + Math.random() * 0.3, volume: 0.6 });
        haptic('tick');
      } else if (g.travel > 70 && s.scissors?.mode === 'knife') {
        g.travel = 0;
        play('peel', { pitch: 1.6 + Math.random() * 0.3, volume: 0.25 });
        haptic('tick');
      }
      queueOverlay();
      return;
    }

    if (g.kind === 'curl' || g.kind === 'lift') {
      const now = performance.now();
      const d = Math.hypot(e.clientX - g.last.x, e.clientY - g.last.y);
      const speed = d / Math.max(1, now - g.lastT);
      g.last = { x: e.clientX, y: e.clientY };
      g.lastT = now;
      const l = s.findLayer(g.id);
      if (!l) return;
      markDirty(g);
      g.tick(d, speed);
      if (g.kind === 'curl') {
        g.sound.set(speed / 1.4);
        const [u, v] = pageToUnit(l, [toPage(e.clientX, e.clientY).x, toPage(e.clientX, e.clientY).y]);
        const dx = (g.corner === 'tl' || g.corner === 'bl' ? u : 1 - u) * l.w;
        const dy = (g.corner === 'tl' || g.corner === 'tr' ? v : 1 - v) * l.h;
        const size = clamp((dx + dy) / 2, 0, Math.min(l.w, l.h) * 0.9);
        const mat = l.material ?? { kind: 'paper' as const };
        queueLive(g.id, { material: { ...mat, curl: size < 10 ? undefined : { corner: g.corner, size: Math.round(size) } } });
      } else {
        const lift = clamp(g.lift0 + ((g.startY - e.clientY) / s.view.zoom) * 0.12, 0, 60);
        queueLive(g.id, { lift: Math.round(lift * 2) / 2, shadow: undefined });
      }
      return;
    }
    if (g.kind === 'cutHandle') {
      const l = s.findLayer(g.id);
      const k = l?.cut?.keep[g.index];
      if (!l || !k) return;
      markDirty(g);
      g.tick(Math.hypot(e.clientX - g.last.x, e.clientY - g.last.y), 0.5);
      g.last = { x: e.clientX, y: e.clientY };
      const p = toPage(e.clientX, e.clientY);
      g.pts[g.i] = pageToUnit(l, [p.x, p.y]);
      const keep = l.cut!.keep.slice();
      keep[g.index] = { ...k, pts: flatten(g.pts) };
      queueLive(g.id, { cut: { ...l.cut!, keep } });
      return;
    }

    switch (g.kind) {
      case 'pan': {
        if (!ti?.moved) return;
        s.setView({ x: g.view0.x + e.clientX - g.start.x, y: g.view0.y + e.clientY - g.start.y });
        return;
      }
      case 'move': {
        if (!ti?.moved) return;
        markDirty(g);
        const p = toPage(e.clientX, e.clientY);
        let dx = p.x - g.start.x, dy = p.y - g.start.y;
        let v: number | false = false, h = false;
        if (g.ids.length === 1) {
          const t0 = g.t0[g.ids[0]];
          const tol = 10 / s.view.zoom;
          // snap to the canvas centre (the gutter on spreads) and each page's centre
          const xs = canvasW(j) > j.pageW ? [j.pageW / 2, j.pageW, j.pageW * 1.5] : [j.pageW / 2];
          for (const gx of xs) if (Math.abs(t0.x + dx - gx) < tol) { dx = gx - t0.x; v = gx; break; }
          if (Math.abs(t0.y + dy - j.pageH / 2) < tol) { dy = j.pageH / 2 - t0.y; h = true; }
        }
        if (v !== guides.v || h !== guides.h) setGuides({ v, h });
        for (const id of g.ids) queueLive(id, { t: { ...g.t0[id], x: g.t0[id].x + dx, y: g.t0[id].y + dy } });
        return;
      }
      case 'scale':
      case 'rotate': {
        markDirty(g);
        const p = toPage(e.clientX, e.clientY);
        const c = { x: g.t0.x, y: g.t0.y };
        if (g.kind === 'scale') {
          queueLive(g.id, { t: { ...g.t0, scale: clamp(g.t0.scale * (dist(p, c) / g.startDist), 0.05, 40) } });
        } else {
          queueLive(g.id, { t: { ...g.t0, rotation: snapAngle(g.t0.rotation + angle(c, p) - g.startAngle) } });
        }
        return;
      }
      case 'width': {
        markDirty(g);
        const p = toPage(e.clientX, e.clientY);
        const [lx] = rot(p.x - g.t0.x, p.y - g.t0.y, -g.t0.rotation);
        queueLive(g.id, { w: Math.max(40, (Math.abs(lx) * 2) / g.t0.scale) });
        return;
      }
      case 'pinch-view': {
        const [a, b] = [...pointers.current.values()];
        if (!a || !b) return;
        const m = mid(a, b);
        const zoom = clamp(g.view0.zoom * (dist(a, b) / g.d0), 0.08, 8);
        let rotation = g.view0.rotation + angle(a, b) - g.a0;
        if (Math.abs(((rotation % 360) + 360) % 360) < 4 || Math.abs((((rotation % 360) + 360) % 360) - 360) < 4) {
          rotation = Math.round(rotation / 360) * 360;
        }
        // keep the page point that started under the fingers under the fingers
        const r = vpRef.current!.getBoundingClientRect();
        const [ox, oy] = rot((g.anchor.x - canvasW(j) / 2) * zoom, (g.anchor.y - j.pageH / 2) * zoom, rotation);
        s.setView({ zoom, rotation, x: m.x - (r.left + r.width / 2) - ox, y: m.y - (r.top + r.height / 2) - oy });
        return;
      }
      case 'pinch-layer': {
        const [a, b] = [...pointers.current.values()];
        if (!a || !b) return;
        markDirty(g);
        const pa = toPage(a.x, a.y), pb = toPage(b.x, b.y);
        const m = mid(pa, pb);
        queueLive(g.id, {
          t: {
            ...g.t0,
            scale: clamp(g.t0.scale * (dist(pa, pb) / g.d0), 0.05, 40),
            rotation: snapAngle(g.t0.rotation + angle(pa, pb) - g.a0, 3),
            x: g.t0.x + m.x - g.mid0.x,
            y: g.t0.y + m.y - g.mid0.y,
          },
        });
        return;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen') penDown.current = false;
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    clearTimeout(longPress.current);
    if (raf.current) {
      cancelAnimationFrame(raf.current);
      flushLive();
    }
    setGuides({ v: false, h: false });

    const g = gesture.current;
    const s = useStore.getState();
    if (g.kind === 'ink' && g.pointerId === e.pointerId) {
      gesture.current = { kind: 'none' };
      predicted.current = [];
      if (g.stroke.pts.length >= 3) s.addStroke(g.stroke);
      // keep the live stroke up until the saved one has been painted
      requestAnimationFrame(() => requestAnimationFrame(queueOverlay));
      return;
    }
    if (g.kind === 'erase') {
      gesture.current = { kind: 'none' };
      return;
    }
    if (g.kind === 'curl' || g.kind === 'lift' || g.kind === 'cutHandle') {
      gesture.current = { kind: 'none' };
      if (g.kind === 'curl') g.sound.stop();
      if (g.kind === 'lift' && g.dirty) {
        const l = s.findLayer(g.id);
        if (l && liftOf(l) > 8 && g.lift0 <= 8) { play('pop', { volume: 0.35 }); haptic('light'); }
      }
      return;
    }
    if (g.kind === 'move' && g.dirty && pointers.current.size === 0) {
      // a clip dropped on a paper's edge grips it; dropped on bare page it lets go
      const page = s.page();
      for (const id of g.ids) {
        const l = page?.layers.find((x) => x.id === id);
        if (!l || l.kind !== 'image' || !l.fastener || !page) continue;
        const holder = findHolder(page.layers, id);
        if ((holder?.id ?? undefined) === l.attachTo) continue;
        s.updateLayer(id, { attachTo: holder?.id }, false);
        if (holder) {
          play('clip');
          haptic('medium');
          s.notify(tr.attach.clipped);
        }
      }
    }
    if (g.kind === 'tapePull') {
      gesture.current = { kind: 'none' };
      queueOverlay();
      const len = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y);
      if (len < 40) return;
      const t = shapeLayer('tape', (g.a.x + g.b.x) / 2, (g.a.y + g.b.y) / 2, g.color);
      t.w = len + 24;
      t.h = 92;
      t.t.rotation = (Math.atan2(g.b.y - g.a.y, g.b.x - g.a.x) * 180) / Math.PI;
      s.addLayer(t);
      useStore.setState({ tool: 'tape', selection: [] });
      play('tapeRip', { pitch: 0.9 + Math.random() * 0.2 });
      haptic('light');
      return;
    }
    if (g.kind === 'scissor') {
      gesture.current = { kind: 'none' };
      queueOverlay();
      const sc = s.scissors;
      const l = sc ? s.findLayer(sc.layerId) : null;
      if (!sc || !l) return;
      useStore.setState({ scissors: null });
      const pts = g.pts;
      if (sc.mode === 'cut') scissorCut(l, pts, sc.blade);
      else if (sc.mode === 'knife') knifeCut(l, pts);
      else tearAny(l, pts[0], pts[pts.length - 1]);
      return;
    }
    // Lifting one of two fingers: carry on with a one-finger pan rather than jumping.
    if (pointers.current.size === 1 && (g.kind === 'pinch-view' || g.kind === 'pinch-layer')) {
      const [rest] = [...pointers.current.values()];
      gesture.current = { kind: 'pan', start: { x: rest.x, y: rest.y }, view0: { ...s.view } };
      tapInfo.current = { t: 0, x: rest.x, y: rest.y, moved: true, layer: null };
      return;
    }
    if (pointers.current.size > 0) return;

    const ti = tapInfo.current;
    tapInfo.current = null;
    gesture.current = { kind: 'none' };
    if (!ti || ti.moved || performance.now() - ti.t > 450) return;

    // ---- it was a tap ----
    const now = performance.now();
    const lt = lastTap.current;
    const isDouble = lt && now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30;
    lastTap.current = isDouble ? null : { t: now, x: e.clientX, y: e.clientY };

    if (!ti.layer) {
      if (isDouble) s.fitView(size.w, size.h);
      else s.select([]);
      return;
    }
    if (isDouble) {
      const l = s.findLayer(ti.layer);
      if (l?.kind === 'text') useStore.setState({ editingText: l.id, selection: [l.id] });
    }
  };

  // ---- mouse wheel / trackpad (handy in desktop development) ----
  const onWheel = (e: React.WheelEvent) => {
    const s = useStore.getState();
    if (e.ctrlKey || e.metaKey) {
      const anchor = toPage(e.clientX, e.clientY);
      const zoom = clamp(s.view.zoom * Math.exp(-e.deltaY * 0.01), 0.08, 8);
      const r = vpRef.current!.getBoundingClientRect();
      const j = s.journal!;
      const [ox, oy] = rot((anchor.x - canvasW(j) / 2) * zoom, (anchor.y - j.pageH / 2) * zoom, s.view.rotation);
      s.setView({ zoom, x: e.clientX - (r.left + r.width / 2) - ox, y: e.clientY - (r.top + r.height / 2) - oy });
    } else {
      s.setView({ x: s.view.x - e.deltaX, y: s.view.y - e.deltaY });
    }
  };

  // ---- render env (stable so memoised layers don't re-render) ----
  const env = useMemo<RenderEnv>(() => ({
    playing: false,
    onTextMeasure: (id, h) => {
      const l = useStore.getState().findLayer(id);
      if (l) useStore.getState().updateLayer(id, { h }, false);
    },
    onModuleConfig: (id, patch) => useStore.getState().updateLayer(id, (l) => {
      if (l.kind === 'module') l.config = { ...l.config, ...patch };
    }, false),
  }), []);

  const stage = `translate(${size.w / 2 + view.x}px, ${size.h / 2 + view.y}px) rotate(${view.rotation}deg) scale(${view.zoom}) translate(${-CW / 2}px, ${-journal.pageH / 2}px)`;

  return (
    <div
      ref={vpRef}
      className={`viewport ${tool === 'eyedropper' ? 'eyedropping' : ''} ${tool === 'draw' ? 'drawing' : tool === 'erase' ? 'erasing' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="stage" style={{ transform: stage, width: CW, height: journal.pageH }}>
        <PageView page={page} w={CW} h={journal.pageH} env={env} />
        {(page.popups ?? []).map((pp) => {
          const prm = pp.params as { height?: number; radius?: number };
          const hgt = pp.type === 'vase' ? prm.height ?? 690 : 360;
          const wid = pp.type === 'vase' ? (prm.radius ?? 250) * 2 : 420;
          return (
            <div key={pp.id} className="popup-marker" style={{ left: journal.pageW - wid / 2, top: pp.y - hgt, width: wid, height: hgt }}>
              <span>{pp.type === 'vase' ? 'pop-up buket ✿' : 'pop-up'}</span>
            </div>
          );
        })}
        {(page.windows?.length || journal.pages[pageIndex - 1]?.windows?.length) ? (
          <svg className="window-marks" width={CW} height={journal.pageH} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }}>
            {holesFor(journal.pages, pageIndex, journal.pageW).map((h, i) => {
              const own = i < (page.windows?.length ?? 0);
              return (
                <path key={i} d={unitPath(h.shape)} transform={`translate(${h.x} ${h.y}) scale(${h.w} ${h.h})`} fill={own ? 'rgba(59,130,196,.08)' : 'rgba(0,0,0,.04)'}
                  stroke={own ? '#3b82c4' : '#8a8a8a'} strokeWidth={3 / view.zoom} vectorEffect="non-scaling-stroke" strokeDasharray={own ? '10 7' : '3 6'} />
              );
            })}
          </svg>
        ) : null}
        {guides.v !== false && <div className="guide guide-v" style={{ left: guides.v, height: journal.pageH, width: 2 / view.zoom }} />}
        {guides.h && <div className="guide guide-h" style={{ top: journal.pageH / 2, width: CW, height: 2 / view.zoom }} />}
        <SelectionOverlay layers={page.layers.filter((l) => selection.includes(l.id))} zoom={view.zoom} />
        {cutEdit && <CutEditOverlay layer={page.layers.find((l) => l.id === cutEdit.layerId)} index={cutEdit.index} zoom={view.zoom} w={CW} h={journal.pageH} />}
        {pathEdit && (
          <svg className="path-overlay" width={CW} height={journal.pageH}>
            <polyline points={pathEdit.points.map((q) => q.join(',')).join(' ')} fill="none" stroke="#e2508c"
              strokeWidth={5 / view.zoom} strokeDasharray={`${14 / view.zoom} ${10 / view.zoom}`} strokeLinecap="round" />
            {pathEdit.points.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={(i === 0 ? 14 : 10) / view.zoom} fill={i === 0 ? '#3b82c4' : '#e2508c'} stroke="#fff" strokeWidth={3 / view.zoom} />
            ))}
          </svg>
        )}
      </div>
      <canvas ref={overlay} className="ink-overlay" />
      <MotionPathDraw toPage={toPage} stage={stage} w={CW} h={journal.pageH} zoom={view.zoom} />
      <InlineTextEditor stage={stage} />
    </div>
  );
}

/**
 * Animation Studio: the selected model's drawn path, and (while "yol çiz" is on) a sheet
 * over the page that turns the next pen stroke into that path.
 */
function MotionPathDraw({ toPage, stage, w, h, zoom }: { toPage: (x: number, y: number) => Pt; stage: string; w: number; h: number; zoom: number }) {
  const md = useStore((s) => s.motionDraw);
  const panel = useStore((s) => s.panel);
  const sel = useStore((s) => (s.selection.length === 1 ? s.page()?.layers.find((l) => l.id === s.selection[0]) : undefined));
  const [live, setLive] = useState<number[] | null>(null);
  const model = sel?.kind === 'model' ? sel : null;
  if (!md && !(panel === 'anim3d' && model?.anim?.path)) return null;
  const target = md ? useStore.getState().page()?.layers.find((l) => l.id === md.layerId) : model;
  const cx = target?.t.x ?? 0, cy = target?.t.y ?? 0;
  const shown = live ?? (model?.anim?.path ? model.anim.path.pts.flatMap((v, i) => (i % 3 === 0 ? [v + cx] : i % 3 === 1 ? [v + cy] : [])) : []);
  const pairsOf = (a: number[]) => {
    const out: string[] = [];
    for (let i = 0; i + 1 < a.length; i += 2) out.push(`${a[i]},${a[i + 1]}`);
    return out.join(' ');
  };
  return (
    <>
      <div className="stage" style={{ transform: stage, width: w, height: h, pointerEvents: 'none', position: 'absolute', left: 0, top: 0 }}>
        <svg className="path-overlay" width={w} height={h}>
          {shown.length > 2 && (
            <polyline points={pairsOf(shown)} fill="none" stroke="#7c4dff" strokeWidth={5 / zoom}
              strokeDasharray={`${14 / zoom} ${9 / zoom}`} strokeLinecap="round" strokeLinejoin="round" />
          )}
          {shown.length > 1 && <circle cx={shown[0]} cy={shown[1]} r={11 / zoom} fill="#7c4dff" stroke="#fff" strokeWidth={3 / zoom} />}
        </svg>
      </div>
      {md && (
        <div className="motion-draw" onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          const p = toPage(e.clientX, e.clientY);
          setLive([p.x, p.y]);
        }} onPointerMove={(e) => {
          if (!live) return;
          const p = toPage(e.clientX, e.clientY);
          setLive((a) => (a ? [...a, p.x, p.y] : a));
        }} onPointerUp={() => {
          const s = useStore.getState();
          const pts = live ?? [];
          setLive(null);
          if (pts.length < 6 || !target) { useStore.setState({ motionDraw: null }); return; }
          const rel: number[] = [];
          for (let i = 0; i + 1 < pts.length; i += 2) rel.push(pts[i] - cx, pts[i + 1] - cy, md.z);
          const path = thinPath(rel, 14);
          s.updateLayer(md.layerId, (l) => {
            if (l.kind !== 'model') return;
            const a = l.anim ?? defaultAnim3D();
            l.anim = { ...a, path: { pts: path, duration: a.path?.duration ?? 4, face: a.path?.face ?? false } };
          });
          useStore.setState({ motionDraw: null });
          play('place', { volume: 0.4 });
        }}>
          <span>Kalemle modelin yolunu çiz</span>
        </div>
      )}
    </>
  );
}

/** Handles on a cut outline: drag a point to move it, drag a small midpoint to add one. */
function CutEditOverlay({ layer, index, zoom, w, h }: { layer?: Layer; index: number; zoom: number; w: number; h: number }) {
  const k = layer?.cut?.keep[index];
  if (!layer || !k) return null;
  const pts = pairs(k.pts).map((p) => unitToPage(layer, p));
  const r = 9 / zoom;
  return (
    <svg className="cut-edit" width={w} height={h}>
      <polygon points={pts.map((q) => q.join(',')).join(' ')} fill="rgba(226,80,140,.06)" stroke="#e2508c" strokeWidth={2.5 / zoom} strokeDasharray={`${10 / zoom} ${7 / zoom}`} />
      {pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length];
        return <circle key={`m${i}`} className="cut-pt" data-cut-pt={i} data-mid="1" cx={(a[0] + b[0]) / 2} cy={(a[1] + b[1]) / 2} r={r * 0.6} fill="#fff" stroke="#e2508c" strokeWidth={2 / zoom} opacity={0.75} />;
      })}
      {pts.map(([x, y], i) => <circle key={i} className="cut-pt" data-cut-pt={i} cx={x} cy={y} r={r} fill="#e2508c" stroke="#fff" strokeWidth={3 / zoom} />)}
    </svg>
  );
}

/** Typing straight onto the page: a textarea laid exactly over the text box. */
function InlineTextEditor({ stage }: { stage: string }) {
  const id = useStore((s) => s.editingText);
  const journal = useStore((s) => s.journal);
  const pageIndex = useStore((s) => s.pageIndex);
  const ref = useRef<HTMLTextAreaElement>(null);
  const l = id && journal ? (journal.pages[pageIndex]?.layers.find((x) => x.id === id) as TextLayer | undefined) : undefined;
  useEffect(() => {
    if (!id) return;
    useStore.getState().checkpoint();
    const t = setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 30);
    return () => clearTimeout(t);
  }, [id]);
  if (!l || l.kind !== 'text' || !journal) return null;
  const done = () => {
    const st = useStore.getState();
    const cur = st.findLayer(l.id);
    useStore.setState({ editingText: null });
    if (cur && cur.kind === 'text' && !cur.text.trim()) {
      st.select([cur.id]);
      st.deleteSelection();
    }
  };
  return (
    <div className="stage inline-edit-stage" style={{ transform: stage, width: canvasW(journal), height: journal.pageH }}>
      <style>{`[data-layer-id="${l.id}"] { visibility: hidden; }`}</style>
      <textarea
        ref={ref}
        className="inline-text"
        value={l.text}
        placeholder="Buraya yaz…"
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => useStore.getState().updateLayer(l.id, { text: e.target.value }, false)}
        onBlur={done}
        onKeyDown={(e) => { if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur(); }}
        style={{
          position: 'absolute', left: 0, top: 0, width: l.w, minHeight: l.h, height: Math.max(l.h, l.size * l.lineHeight * (l.text.split('\n').length + 0.2)),
          transform: layerTransform(l), transformOrigin: 'center center',
          fontFamily: `'${l.font}', cursive`, fontSize: l.size, fontWeight: l.weight, color: l.look === 'rainbow' || l.look === 'glitter' ? '#3b2f2f' : l.color,
          textAlign: l.align, letterSpacing: l.letterSpacing, lineHeight: l.lineHeight,
        }}
      />
    </div>
  );
}
