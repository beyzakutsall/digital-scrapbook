import { useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { PageThumb } from '../render/PageThumb';
import { canvasW } from '../model/factory';
import { Icon } from '../ui/Icon';

/** Journal home: pages fanned out in a 3D carousel. Swipe to browse, tap the
 *  front page to open it, or open the book to read it. */
export function JournalOverview() {
  const journal = useStore((s) => s.journal)!;
  const startIndex = useStore((s) => s.pageIndex);
  const [pos, setPos] = useState(startIndex);          // fractional while dragging
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 600 });
  const drag = useRef<{ x: number; pos0: number; t: number; lastX: number; v: number; moved: boolean } | null>(null);
  const s = useStore.getState();
  const n = journal.pages.length;

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cw = canvasW(journal);
  const cardW = Math.min((Math.min(size.h * 0.72, 560) * cw) / journal.pageH, size.w * 0.62);
  const cardH = (cardW * journal.pageH) / cw;
  const spacing = cardW * (cw > journal.pageW ? 0.45 : 0.62);

  const snap = (p: number) => Math.max(0, Math.min(n - 1, Math.round(p)));

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, pos0: pos, t: performance.now(), lastX: e.clientX, v: 0, moved: false };
    setDragging(true);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    d.v = (e.clientX - d.lastX) / Math.max(1, now - d.t);
    d.t = now;
    d.lastX = e.clientX;
    if (Math.abs(e.clientX - d.x) > 8) d.moved = true;
    const p = d.pos0 - (e.clientX - d.x) / spacing;
    // rubber-band past the ends
    setPos(p < 0 ? p * 0.3 : p > n - 1 ? n - 1 + (p - n + 1) * 0.3 : p);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (!d.moved) {
      const card = (e.target as HTMLElement).closest('[data-page]') as HTMLElement | null;
      if (card) {
        const i = Number(card.dataset.page);
        if (i === Math.round(pos)) {
          s.setPage(i);
          useStore.setState({ screen: 'editor', mode: 'edit' });
        } else setPos(i);
      }
      return;
    }
    setPos(snap(pos - d.v * 4)); // flick carries a little momentum
  };

  const current = snap(pos);

  return (
    <div className="overview">
      <header className="ov-head">
        <button className="icon-btn" onClick={() => s.closeJournal()} aria-label="Kitaplık"><Icon name="back" /></button>
        <span className="spacer" />
      </header>
      <div className="ov-title">
        <h1>{journal.title}</h1>
        <small><Icon name="pages" size={15} /> {n} sayfa</small>
      </div>
      <div
        className="ov-stage" ref={box}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      >
        {journal.pages.map((p, i) => {
          const o = i - pos;
          const a = Math.abs(o);
          if (a > 7) return null;
          const x = Math.sign(o) * (Math.min(a, 1) * spacing + Math.max(0, a - 1) * spacing * 0.28);
          return (
            <div
              key={p.id} data-page={i} className="ov-card"
              style={{
                width: cardW, height: cardH, marginLeft: -cardW / 2, marginTop: -cardH / 2,
                transform: `translateX(${x}px) translateZ(${-Math.min(a, 3) * 90}px) rotateY(${-Math.max(-1, Math.min(1, o)) * 52}deg)`,
                zIndex: 100 - Math.round(a * 10),
                transition: dragging ? 'none' : 'transform 380ms cubic-bezier(.2,.8,.2,1)',
                filter: `brightness(${1 - Math.min(a, 4) * 0.06})`,
              }}
            >
              <PageThumb page={p} w={cw} h={journal.pageH} width={cardW} />
            </div>
          );
        })}
      </div>
      <div className="ov-actions">
        <button className="round-btn" title="Oku" onClick={() => { s.setPage(current); s.setMode('play'); useStore.setState({ screen: 'editor' }); }}>
          <Icon name="book" />
        </button>
        <button className="round-btn" title="Bu sayfayı düzenle" onClick={() => { s.setPage(current); useStore.setState({ screen: 'editor', mode: 'edit' }); }}>
          <Icon name="edit" />
        </button>
        <button className="round-btn" title="Sayfayı sil" disabled={n < 2}
          onClick={() => { if (confirm(`${current + 1}. sayfa silinsin mi?`)) { s.deletePage(current); setPos(Math.min(current, n - 2)); } }}>
          <Icon name="trash" />
        </button>
        <button className="round-btn" title="Yeni sayfa" onClick={() => { s.addPage(current); setPos(current + 1); }}>
          <Icon name="plus" />
        </button>
      </div>
      <div className="ov-pos">{current + 1} / {n}</div>
    </div>
  );
}
