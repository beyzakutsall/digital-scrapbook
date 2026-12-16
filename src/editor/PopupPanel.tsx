// Pop-ups standing in the gutter of a spread: add a folded-page vase with a bouquet,
// a standing card or a tunnel, arrange the pieces and preview how it opens.

import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { AssetMeta, Popup, PopupPiece, WindowCut } from '../model/types';
import { uid } from '../model/factory';
import { assetsRepo } from '../storage/repo';
import { useAssetUrl } from '../lib/assets';
import { Section, Segmented, Sheet, Slider } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { BookStage } from '../book/BookStage';
import { AssetTextures } from '../book/popupTextures';
import type { Silhouette } from '../book/curl';

const VASE_COLOURS = [
  { c: '#fffaf0', label: 'Kitap sayfası' }, { c: '#e9cfa6', label: 'Kraft' }, { c: '#f7d7de', label: 'Pudra' },
  { c: '#d9e6dc', label: 'Adaçayı' }, { c: '#dfe6f5', label: 'Gök' },
];

const BOUQUET: (Omit<PopupPiece, 'assetId'> & { k: string })[] = [
  { k: 'euca', x: -250, y: 330, w: 250, h: 525, rot: -26, sway: 0.7 },
  { k: 'euca', x: 250, y: 300, w: 235, h: 495, rot: 24, sway: 0.7 },
  { k: 'lavender', x: -150, y: 470, w: 125, h: 460, rot: -11, sway: 0.9 },
  { k: 'lavender', x: 175, y: 430, w: 118, h: 430, rot: 13, sway: 0.9 },
  { k: 'breath', x: 10, y: 520, w: 300, h: 345, sway: 0.8 },
  { k: 'peony', x: -125, y: 230, w: 300, h: 300, delay: 0.08 },
  { k: 'rose', x: 125, y: 260, w: 280, h: 280, delay: 0.14 },
  { k: 'tulip', x: -10, y: 390, w: 190, h: 225, delay: 0.18, rot: -4 },
  { k: 'daisy', x: 255, y: 140, w: 215, h: 215, delay: 0.24, rot: 10 },
  { k: 'daisy', x: -265, y: 125, w: 195, h: 195, delay: 0.3, rot: -14 },
  { k: 'roseCream', x: 10, y: 150, w: 235, h: 235, delay: 0.34 },
];

async function bouquetPieces(): Promise<PopupPiece[]> {
  const { ensureShowcaseAssets } = await import('../showcase/showcase');
  await ensureShowcaseAssets();
  return BOUQUET.map(({ k, ...p }) => ({ ...p, assetId: `sc-${k}` }));
}

function paperCanvas(color: string) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 90;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 90);
  return c;
}

/** A small live 3D preview of one pop-up at a chosen opening angle. */
function PopupPreview({ popup, pageW, pageH, colorL, colorR }: { popup: Popup; pageW: number; pageH: number; colorL: string; colorR: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<BookStage | null>(null);
  const [open, setOpen] = useState(1);
  const [playing, setPlaying] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const tx = new AssetTextures();
    const st = new BookStage(canvas.current!, tx, 'balanced');
    stage.current = st;
    const vw = canvas.current!.clientWidth || 300, vh = canvas.current!.clientHeight || 210;
    const k = Math.min((vw * 0.92) / (2 * pageW), (vh * 0.86) / pageH);
    st.resize(vw, vh, pageW * k, pageH * k, k);
    let raf = 0, prev = performance.now(), t = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (playingRef.current) {
        t += dt;
        const v = 0.5 - 0.5 * Math.cos(t * 1.4);
        setOpen(v);
      }
      st.setCurl(openRef.current * Math.PI, 0, 0.15);
      st.render(dt);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      st.dispose();
      tx.dispose();
    };
  }, [pageW, pageH]);

  const playingRef = useRef(playing);
  playingRef.current = playing;

  // rebuild when the pop-up or the paper changes
  useEffect(() => {
    stage.current?.beginFlip({
      dir: 1, left: null, right: paperCanvas(colorR), front: paperCanvas(colorL), back: paperCanvas(colorL),
      popupsLeftOfLeaf: [], popupsRightOfLeaf: [popup],
    });
  }, [popup, colorL, colorR]);

  return (
    <div className="popup-preview">
      <canvas ref={canvas} />
      <div className="row">
        <button className="icon-btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Duraklat' : 'Oynat'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input type="range" min={0} max={1} step={0.01} value={open} onChange={(e) => { setPlaying(false); setOpen(Number(e.target.value)); }} />
        <span className="field-value">{Math.round(open * 180)}°</span>
      </div>
    </div>
  );
}

function AssetPick({ onPick }: { onPick: (a: AssetMeta) => void }) {
  const [list, setList] = useState<AssetMeta[]>([]);
  const version = useStore((s) => s.assetsVersion);
  useEffect(() => {
    void assetsRepo.list().then((l) => setList(l.filter((a) => a.kind === 'image').sort((a, b) => b.createdAt - a.createdAt)));
  }, [version]);
  return (
    <div className="pick-grid">
      {list.map((a) => <PickTile key={a.id} a={a} onClick={() => onPick(a)} />)}
    </div>
  );
}

function PickTile({ a, onClick }: { a: AssetMeta; onClick: () => void }) {
  const url = useAssetUrl(a.id);
  return (
    <button className="pick-tile" onClick={onClick} title={a.name}>
      {url && <img src={url} alt="" draggable={false} />}
    </button>
  );
}

function PieceRow({ p, on, onClick }: { p: PopupPiece; on: boolean; onClick: () => void }) {
  const url = useAssetUrl(p.assetId);
  return (
    <button className={`piece-chip ${on ? 'on' : ''}`} onClick={onClick}>
      {url && <img src={url} alt="" draggable={false} />}
    </button>
  );
}

const WINDOW_SHAPES: { shape: WindowCut['shape']; label: string }[] = [
  { shape: 'circle', label: '◯' }, { shape: 'heart', label: '♡' }, { shape: 'arch', label: '⌒' }, { shape: 'rect', label: '▢' }, { shape: 'star', label: '☆' },
];

/** Peek-through windows cut in the right-hand page. */
function WindowsSection() {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const wins = journal.pages[pageIndex].windows ?? [];
  const [sel, setSel] = useState<string | null>(wins[0]?.id ?? null);
  const s = useStore.getState();
  const W = journal.pageW, H = journal.pageH;
  const cur = wins.find((w) => w.id === sel) ?? null;
  const edit = (patch: Partial<WindowCut>, snapshot = false) => s.mutate((j) => {
    const w = j.pages[pageIndex].windows?.find((x) => x.id === sel);
    if (w) Object.assign(w, patch);
  }, snapshot);
  const isLast = pageIndex >= journal.pages.length - 1;
  return (
    <Section title="Sayfa penceresi (içinden bakılan)">
      <p className="muted small">Sağ sayfada açılan bir delik: içinden sonraki sayfaya bakarsın, çevirdikten sonra da bu sayfaya.</p>
      <div className="row wrap">
        {WINDOW_SHAPES.map((w) => (
          <button key={w.shape} className="chip" disabled={isLast} onClick={() => {
            const size = Math.min(W, H) * 0.38;
            const win: WindowCut = { id: uid(), shape: w.shape, side: 'right', x: W + W / 2 - size / 2, y: H * 0.35 - size / 2, w: size, h: size };
            s.mutate((j) => { const pg = j.pages[pageIndex]; pg.windows = [...(pg.windows ?? []), win]; });
            setSel(win.id);
          }}>+ {w.label}</button>
        ))}
      </div>
      {isLast && <p className="hint">Önce bundan sonra bir sayfa ekle: pencerenin arkasında bir şey olmalı.</p>}
      {wins.length > 1 && (
        <div className="row wrap">
          {wins.map((w, i) => <button key={w.id} className={`chip ${w.id === sel ? 'on' : ''}`} onClick={() => setSel(w.id)}>Pencere {i + 1}</button>)}
        </div>
      )}
      {cur && (
        <>
          <Slider label="Yatay" min={W} max={2 * W - cur.w} value={cur.x} onChange={(v) => edit({ x: v })} format={(v) => `${Math.round(((v - W) / W) * 100)}%`} />
          <Slider label="Dikey" min={0} max={H - cur.h} value={cur.y} onChange={(v) => edit({ y: v })} format={(v) => `${Math.round((v / H) * 100)}%`} />
          <Slider label="Boyut" min={60} max={Math.min(W, H) * 0.8} value={cur.w} onChange={(v) => {
            const k = v / cur.w;
            edit({ w: v, h: cur.h * k, x: Math.min(cur.x, 2 * W - v), y: Math.min(cur.y, H - cur.h * k) });
          }} format={(v) => `${Math.round(v)}`} />
          <Slider label="Yükseklik" min={0.4} max={2.2} step={0.01} value={cur.h / cur.w} onChange={(v) => edit({ h: cur.w * v })} format={(v) => `${Math.round(v * 100)}%`} />
          <button className="btn subtle danger" onClick={() => {
            s.mutate((j) => { const pg = j.pages[pageIndex]; pg.windows = (pg.windows ?? []).filter((x) => x.id !== cur.id); });
            setSel(null);
          }}><Icon name="trash" size={18} /> Pencereyi kaldır</button>
        </>
      )}
    </Section>
  );
}

type Tab = 'shape' | 'pieces' | 'timing';

export function PopupPanel() {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const page = journal.pages[pageIndex];
  const popups = page.popups ?? [];
  const [selId, setSelId] = useState<string | null>(popups[0]?.id ?? null);
  const [pieceIdx, setPieceIdx] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [top, setTop] = useState<'popups' | 'windows'>('popups');
  const [tab, setTab] = useState<Tab>('shape');
  const s = useStore.getState();
  const sel = popups.find((p) => p.id === selId) ?? null;

  const edit = (fn: (p: Popup) => void, snapshot = false) =>
    s.mutate((j) => {
      const pp = j.pages[pageIndex].popups?.find((x) => x.id === selId);
      if (pp) fn(pp);
    }, snapshot);

  const add = async (type: Popup['type']) => {
    const p: Popup = {
      id: uid(), type, y: type === 'vase' ? journal.pageH * 0.9 : journal.pageH * 0.75,
      params: type === 'vase' ? { silhouette: 'vase', height: journal.pageH * 0.39, radius: journal.pageW * 0.2, strips: 30, color: '#fffaf0' } : {},
      pieces: type === 'vase' ? await bouquetPieces() : [],
    };
    s.mutate((j) => {
      const pg = j.pages[pageIndex];
      pg.popups = [...(pg.popups ?? []), p];
    });
    setSelId(p.id);
    setPieceIdx(null);
    setTab(type === 'vase' ? 'shape' : 'pieces');
    if (type !== 'vase') setAdding(true);
  };

  const prm = (sel?.params ?? {}) as { silhouette?: Silhouette; height?: number; radius?: number; color?: string };
  const piece = sel && pieceIdx !== null ? sel.pieces[pieceIdx] : null;
  const setPiece = (patch: Partial<PopupPiece>) => edit((p) => {
    if (pieceIdx !== null && p.pieces[pieceIdx]) p.pieces[pieceIdx] = { ...p.pieces[pieceIdx], ...patch };
  });
  const kindName = (p: Popup) => (p.type === 'vase' ? 'Vazo' : p.type === 'tunnel' ? 'Tünel' : 'Kart');
  const pieceChips = sel && (
    <div className="row wrap">
      {sel.pieces.map((p, i) => <PieceRow key={i} p={p} on={i === pieceIdx} onClick={() => setPieceIdx(i === pieceIdx ? null : i)} />)}
      {tab === 'pieces' && <button className="piece-chip add" onClick={() => setAdding((a) => !a)} aria-label="Parça ekle"><Icon name="plus" /></button>}
    </div>
  );

  return (
    <Sheet title="Pop-up" onClose={() => s.setPanel('popups')}>
      <Segmented<'popups' | 'windows'> value={top} onChange={setTop}
        options={[{ value: 'popups', label: 'Pop-up’lar' }, { value: 'windows', label: 'Sayfa penceresi' }]} />
      {top === 'windows' ? <WindowsSection /> : (
        <>
          <p className="muted small">Kitap açılınca ortadan ayağa kalkan kağıt parçaları. Hareketlerini Okuma modunda gör.</p>
          <div className="row wrap">
            <button className="btn subtle" onClick={() => void add('vase')}>✿ Vazoda buket</button>
            <button className="btn subtle" onClick={() => void add('vfold')}>Ayakta kart</button>
            <button className="btn subtle" onClick={() => void add('tunnel')}>Tünel katmanları</button>
          </div>
          {popups.length > 1 && (
            <div className="row wrap">
              {popups.map((p, i) => (
                <button key={p.id} className={`chip ${p.id === selId ? 'on' : ''}`} onClick={() => { setSelId(p.id); setPieceIdx(null); }}>
                  {i + 1}. {kindName(p)}
                </button>
              ))}
            </div>
          )}
          {sel && (
            <>
              <PopupPreview popup={sel} pageW={journal.pageW} pageH={journal.pageH} colorL={page.paper.color} colorR={(page.paperRight ?? page.paper).color} />
              <Segmented<Tab> value={tab} onChange={(t) => { setTab(t); setAdding(false); }}
                options={[{ value: 'shape', label: 'Şekil' }, { value: 'pieces', label: 'Parçalar' }, { value: 'timing', label: 'Zamanlama' }]} />

              {tab === 'shape' && (
                <Section title={kindName(sel)}>
                  <Slider label="Durduğu yer" min={journal.pageH * 0.3} max={journal.pageH} value={sel.y} onChange={(v) => edit((p) => { p.y = v; })}
                    format={(v) => `${Math.round((v / journal.pageH) * 100)}%`} />
                  {sel.type === 'vase' && (
                    <>
                      <Segmented<Silhouette>
                        value={prm.silhouette ?? 'vase'}
                        options={[{ value: 'vase', label: 'Vazo' }, { value: 'tall', label: 'Uzun' }, { value: 'round', label: 'Yuvarlak' }, { value: 'bowl', label: 'Kase' }, { value: 'heart', label: '♡' }]}
                        onChange={(v) => edit((p) => { p.params = { ...p.params, silhouette: v }; }, true)}
                      />
                      <Slider label="Yükseklik" min={journal.pageH * 0.15} max={journal.pageH * 0.6} value={prm.height ?? 690} onChange={(v) => edit((p) => { p.params = { ...p.params, height: v }; })} format={(v) => `${Math.round(v)}`} />
                      <Slider label="Genişlik" min={journal.pageW * 0.08} max={journal.pageW * 0.35} value={prm.radius ?? 250} onChange={(v) => edit((p) => { p.params = { ...p.params, radius: v }; })} format={(v) => `${Math.round(v)}`} />
                      <div className="row wrap">
                        {VASE_COLOURS.map((c) => (
                          <button key={c.c} className={`swatch ${prm.color === c.c ? 'on' : ''}`} title={c.label} style={{ background: c.c }}
                            onClick={() => edit((p) => { p.params = { ...p.params, color: c.c }; }, true)} />
                        ))}
                      </div>
                    </>
                  )}
                  <button className="btn subtle danger" onClick={() => {
                    s.mutate((j) => { const pg = j.pages[pageIndex]; pg.popups = (pg.popups ?? []).filter((x) => x.id !== sel.id); });
                    setSelId(null);
                  }}><Icon name="trash" size={18} /> Pop-up’ı kaldır</button>
                </Section>
              )}

              {tab === 'pieces' && (
                <Section title={sel.type === 'vase' ? 'Çiçekler' : 'Parçalar'}>
                  {pieceChips}
                  {adding && (
                    <AssetPick onPick={(a) => {
                      const aw = a.w ?? 300, ah = a.h ?? 300;
                      const w = Math.min(320, aw), h = (ah / aw) * w;
                      edit((p) => {
                        const n = p.pieces.length;
                        p.pieces.push({ assetId: a.id, x: ((n % 3) - 1) * 160, y: p.type === 'vase' ? 200 + (n % 2) * 120 : 40, w, h, sway: 0.5, delay: p.type === 'tunnel' ? Math.min(1, 0.2 + n * 0.2) : 0 });
                      }, true);
                      setPieceIdx(sel.pieces.length);
                      setAdding(false);
                    }} />
                  )}
                  {piece ? (
                    <>
                      <Slider label="Yatay" min={-journal.pageW * 0.45} max={journal.pageW * 0.45} value={piece.x} onChange={(v) => setPiece({ x: v })} format={(v) => `${Math.round(v)}`} />
                      <Slider label={sel.type === 'vase' ? 'Yükselme' : 'Yukarı'} min={-200} max={journal.pageH * 0.6} value={piece.y} onChange={(v) => setPiece({ y: v })} format={(v) => `${Math.round(v)}`} />
                      <Slider label="Boyut" min={0.2} max={2.5} step={0.01} value={piece.w / 300}
                        onChange={(v) => setPiece({ w: v * 300, h: (piece.h / piece.w) * v * 300 })} format={(v) => `${Math.round(v * 100)}%`} />
                      <Slider label="Eğim" min={-60} max={60} value={piece.rot ?? 0} onChange={(v) => setPiece({ rot: v })} format={(v) => `${Math.round(v)}°`} />
                      <button className="btn subtle danger" onClick={() => { edit((p) => { p.pieces.splice(pieceIdx!, 1); }, true); setPieceIdx(null); }}>
                        <Icon name="trash" size={18} /> Bu parçayı kaldır
                      </button>
                    </>
                  ) : <p className="hint">Ayarlamak için bir parçaya dokun; + envanterden yeni parça ekler.</p>}
                </Section>
              )}

              {tab === 'timing' && (
                <Section title="Zamanlama">
                  {pieceChips}
                  {piece ? (
                    <>
                      <Slider label={sel.type === 'tunnel' ? 'Derinlik' : 'Belirme anı'} min={0} max={0.9} step={0.01} value={piece.delay ?? 0} onChange={(v) => setPiece({ delay: v })} format={(v) => `${Math.round(v * 100)}%`} />
                      <Slider label="Salınım" min={0} max={1} step={0.01} value={piece.sway ?? 0.5} onChange={(v) => setPiece({ sway: v })} format={(v) => `${Math.round(v * 100)}%`} />
                    </>
                  ) : <p className="hint">Bir parça seç: kitap açılırken ne zaman belireceğini ve ne kadar sallanacağını ayarla.</p>}
                  {sel.type !== 'tunnel' && sel.pieces.length > 1 && (
                    <button className="btn subtle" onClick={() => edit((p) => {
                      const n = p.pieces.length;
                      p.pieces.forEach((pc, i) => { pc.delay = Math.round((i / Math.max(1, n - 1)) * 0.6 * 100) / 100; });
                    }, true)}>Hepsini sırayla açılacak şekilde dağıt</button>
                  )}
                </Section>
              )}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
