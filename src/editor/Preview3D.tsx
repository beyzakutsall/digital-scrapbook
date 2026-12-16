// Canlı 3D Önizleme: the page being edited, shown in 3D on top of the editing canvas.
// Pieces on pop-dots float at their height with their shadow, pop-ups stand up, the left
// page can be folded up and the book turned around with a finger or the pen. The editing
// canvas stays mounted underneath, so closing the preview returns to the same selection
// and zoom.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { modelsOf } from '../book/modelSet';
import { BookStage } from '../book/BookStage';
import { AssetTextures } from '../book/popupTextures';
import { spreadPicture } from '../book/composer';
import { holesFor } from '../lib/windows';
import { isSpread } from '../model/factory';
import { Slider } from '../ui/controls';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';
import type { Popup } from '../model/types';

export function Preview3D({ mode, onClose }: { mode: 'view' | 'popups'; onClose: () => void }) {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const quality = useStore((s) => s.settings.quality);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<BookStage | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [angle, setAngle] = useState(180);
  const orbit = useRef({ yaw: 0.28, pitch: 0.62 });
  const spread = isSpread(journal);
  const page = journal.pages[pageIndex];

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // the 3D stage, sized so the whole open book fits with room to turn it
  useEffect(() => {
    if (!size.w || !canvas.current) return;
    const tx = new AssetTextures();
    const st = new BookStage(canvas.current, tx, quality);
    stage.current = st;
    if (import.meta.env.DEV) (window as unknown as { __preview: BookStage }).__preview = st;
    const pages = spread ? 2 : 1;
    const k = Math.min((size.w * 0.78) / (journal.pageW * pages), (size.h * 0.78) / journal.pageH);
    kPx.current = k;
    const W = journal.pageW * k, H = journal.pageH * k;
    st.resize(size.w, size.h, W, H, k);
    const dpr = quality === 'battery' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const pic = spreadPicture(page, {
      pageW: journal.pageW, pageH: journal.pageH, scale: Math.round(Math.min(2, k * dpr) * 20) / 20,
      holes: spread ? holesFor(journal.pages, pageIndex, journal.pageW) : [], urgent: true, pages,
    });
    st.showStill({
      left: spread ? pic.left : null, right: pic.right, lifted: pic.lifted, popups: spread ? page.popups ?? [] : [],
      models: modelsOf(page, journal.pageW, pages),
    });
    st.setOrbit(orbit.current.yaw, orbit.current.pitch);
    const off = pic.subscribe(() => st.refresh());
    let raf = 0, prev = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      st.render(dt);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      off();
      st.dispose();
      tx.dispose();
      stage.current = null;
    };
    // the preview shows the page as it was when it opened; reopen it after editing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, quality]);

  useEffect(() => {
    stage.current?.setBookAngle((angle * Math.PI) / 180);
  }, [angle]);

  // gyroscope → light and pop-dots; when there is none, the pointer stands in
  useEffect(() => {
    const onTilt = (e: DeviceOrientationEvent) => {
      const st = stage.current;
      if (!st || e.gamma == null || e.beta == null) return;
      st.tilt.x += (Math.max(-1, Math.min(1, e.gamma / 25)) - st.tilt.x) * 0.3;
      st.tilt.y += (Math.max(-1, Math.min(1, (e.beta - 40) / 25)) - st.tilt.y) * 0.3;
    };
    window.addEventListener('deviceorientation', onTilt);
    return () => window.removeEventListener('deviceorientation', onTilt);
  }, []);

  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number } | null>(null);
  // dragging a pop-up piece (pop-up editing mode): a working copy, saved on release
  const moving = useRef<{ id: number; x: number; y: number; popup: number; piece: number; list: Popup[]; base: Popup } | null>(null);
  const kPx = useRef(1);

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input, .preview3d-bar')) return;
    const st = stage.current;
    const rect = canvas.current?.getBoundingClientRect();
    if (st && rect && mode === 'popups') {
      const hit = st.pickPiece(e.clientX, e.clientY, rect);
      const list = useStore.getState().page()?.popups ?? [];
      if (hit && list[hit.popup]) {
        useStore.getState().checkpoint();
        moving.current = { id: e.pointerId, x: e.clientX, y: e.clientY, popup: hit.popup, piece: hit.piece, list: structuredClone(list), base: structuredClone(list[hit.popup]) };
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        play('peel', { volume: 0.4 });
        haptic('tick');
        return;
      }
    }
    if (st && rect && st.pick(e.clientX, e.clientY, rect)) {
      play('pop', { volume: 0.5 });
      return;
    }
    const model = st && rect ? st.pickModel(e.clientX, e.clientY, rect) : null;
    if (model && st) st.tapModel(model);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ...orbit.current };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const m = moving.current;
    if (m && m.id === e.pointerId) {
      const du = (e.clientX - m.x) / kPx.current, dv = (e.clientY - m.y) / kPx.current;
      const p = structuredClone(m.base);
      const piece = p.pieces[m.piece];
      if (p.type === 'boxpleat' || (p.type === 'shadowbox' && m.piece <= 0) || !piece) {
        // the whole structure: along the gutter, and across the page for a shadow box
        p.y = m.base.y + dv;
        if (p.type === 'shadowbox') p.params = { ...p.params, x: Number((m.base.params as { x?: number }).x ?? 0) + du };
      } else if (p.type === 'shadowbox') {
        piece.x += du;
        piece.y += dv;
      } else {
        piece.x += du;
        piece.y -= dv;
      }
      m.list[m.popup] = p;
      stage.current?.setStillPopups(m.list);
      return;
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const yaw = Math.max(-1.1, Math.min(1.1, d.yaw + (e.clientX - d.x) * 0.006));
    const pitch = Math.max(0, Math.min(1.2, d.pitch + (e.clientY - d.y) * 0.006));
    orbit.current = { yaw, pitch };
    stage.current?.setOrbit(yaw, pitch);
  };
  const onUp = (e: React.PointerEvent) => {
    const m = moving.current;
    if (m && m.id === e.pointerId) {
      moving.current = null;
      const st = useStore.getState();
      st.mutate((j) => { j.pages[st.pageIndex].popups = m.list; }, false);
      play('place', { volume: 0.4 });
      haptic('light');
    }
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  return (
    <div className="preview3d" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onDoubleClick={() => { orbit.current = { yaw: 0, pitch: 0 }; stage.current?.setOrbit(0, 0); }}>
      <canvas ref={canvas} className="preview3d-canvas" />
      <div className="preview3d-bar">
        <b>{mode === 'popups' ? 'Pop-up’ları 3D düzenle' : 'Canlı 3D önizleme'}</b>
        {spread && (
          <div className="preview3d-angle">
            <Slider label="Kitap açısı" value={angle} min={90} max={180} onChange={setAngle} format={(v) => `${Math.round(v)}°`} />
          </div>
        )}
        <span className="muted small">{mode === 'popups'
          ? 'Bir parçayı sürükle: yerini değiştir · boşluğu sürükle: kitabı çevir'
          : 'Sürükle: kitabı çevir · çift dokun: üstten bak'}</span>
        <button className="btn primary" onClick={onClose}>Kapat</button>
      </div>
    </div>
  );
}
