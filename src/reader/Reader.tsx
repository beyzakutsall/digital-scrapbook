import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { PageView } from '../render/PageView';
import { CoverView } from '../render/CoverView';
import type { RenderEnv } from '../render/LayerView';
import { Icon } from '../ui/Icon';

/** Play mode: read the journal like a book. Drag a page to peel it over (the turn
 *  follows your finger) or use the arrows. Interactive layers receive their own touches. */
export function Reader() {
  const journal = useStore((s) => s.journal)!;
  const startPage = useStore((s) => s.pageIndex);
  const [pos, setPos] = useState(startPage); // -1 = cover
  const [turn, setTurn] = useState<{ dir: 1 | -1; p: number; animating: boolean } | null>(null);
  const [nightPick, setNight] = useState<boolean | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const drag = useRef<{ x: number; id: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const k = size.w ? Math.min((size.w - 80) / journal.pageW, (size.h - 60) / journal.pageH) : 0.3;
  const W = journal.pageW * k, H = journal.pageH * k;
  const last = journal.pages.length - 1;

  const env = useMemo<RenderEnv>(() => ({
    playing: true,
    onModuleConfig: (id, patch) => useStore.getState().updateLayer(id, (l) => {
      if (l.kind === 'module') l.config = { ...l.config, ...patch };
    }, false),
  }), []);

  const face = (i: number): ReactNode =>
    i < 0
      ? <CoverView cover={journal.cover} w={journal.pageW} h={journal.pageH} width={W} />
      : i > last
        ? <div className="book-end" style={{ width: W, height: H }}>Son ♡</div>
        : (
          <div style={{ width: W, height: H, overflow: 'hidden' }}>
            <div style={{ transform: `scale(${k})`, transformOrigin: '0 0' }}>
              <PageView page={journal.pages[i]} w={journal.pageW} h={journal.pageH} env={env} clip />
            </div>
          </div>
        );

  const animateTo = (dir: 1 | -1, from: number, complete: boolean) => {
    setTurn({ dir, p: from, animating: true });
    requestAnimationFrame(() => requestAnimationFrame(() => setTurn({ dir, p: complete ? 1 : 0, animating: true })));
    setTimeout(() => {
      if (complete) setPos((p) => p + dir);
      setTurn(null);
    }, 520);
  };

  const go = (dir: 1 | -1) => {
    if (turn) return;
    if (dir === 1 && pos >= last) return;
    if (dir === -1 && pos <= -1) return;
    animateTo(dir, 0, true);
  };

  const onDown = (e: React.PointerEvent) => {
    if (turn || (e.target as HTMLElement).closest('[data-interactive], button')) return;
    drag.current = { x: e.clientX, id: e.pointerId, w: W };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) < 10 && !turn) return;
    const dir: 1 | -1 = dx < 0 ? 1 : -1;
    if ((dir === 1 && pos >= last) || (dir === -1 && pos <= -1)) return;
    setTurn({ dir, p: Math.min(1, Math.abs(dx) / d.w), animating: false });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !turn || turn.animating) return;
    animateTo(turn.dir, turn.p, turn.p > 0.3);
  };

  // Forward: the current page lifts off its left (spine) edge revealing the next.
  // Backward: the previous page comes back down over the current one.
  const under = turn ? (turn.dir === 1 ? pos + 1 : pos) : pos;
  const flipping = turn ? (turn.dir === 1 ? pos : pos - 1) : null;
  const angle = turn ? (turn.dir === 1 ? -180 * turn.p : -180 * (1 - turn.p)) : 0;
  const shade = turn ? Math.sin(Math.abs(angle) * Math.PI / 180) : 0;

  return (
    <div className={`reader ${(nightPick ?? (journal.pages[Math.max(0, pos)]?.darkness ?? 0) > 0.5) ? 'night' : ''}`} ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="book" style={{ width: W, height: H }}>
        <div className="book-page">{face(under)}</div>
        {turn && (
          <div className="book-shadow" style={{ opacity: shade * 0.5 }} />
        )}
        {flipping !== null && (
          <div
            className="book-leaf"
            style={{
              transform: `perspective(${W * 4}px) rotateY(${angle}deg)`,
              transition: turn?.animating ? 'transform 500ms cubic-bezier(.3,.7,.3,1)' : 'none',
            }}
          >
            <div className="leaf-front">
              {face(flipping)}
              <div className="leaf-gloss" style={{ opacity: shade * 0.35 }} />
            </div>
            <div className="leaf-back" />
          </div>
        )}
      </div>
      <button className="reader-nav prev" disabled={pos <= -1} onClick={() => go(-1)} aria-label="Önceki sayfa"><Icon name="back" size={28} /></button>
      <button className="reader-nav next" disabled={pos >= last} onClick={() => go(1)} aria-label="Sonraki sayfa">
        <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="back" size={28} /></span>
      </button>
      <button className={`night-btn ${nightPick ? 'on' : ''}`} onClick={() => setNight(!(nightPick ?? false))} aria-label="Işıkları kapat">{nightPick ? '☀︎' : '☾'}</button>
      <div className="reader-pos">{pos < 0 ? 'Kapak' : `${pos + 1} / ${last + 1}`}</div>
    </div>
  );
}
