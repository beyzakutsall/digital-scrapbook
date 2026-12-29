import { useEffect } from 'react';
import { useStore, type Panel } from '../state/store';
import { EditorCanvas } from './EditorCanvas';
import { Inspector } from './Inspector';
import { LayersPanel } from './LayersPanel';
import { AssetsPanel } from './AssetsPanel';
import { AddPanel, CoverPanel, PagesPanel, PalettesPanel, PaperPanel } from './Panels';
import { addImagesFromFiles, pasteFromClipboard } from './imageActions';
import { Reader } from '../reader/Reader';
import { BookReader } from '../book/BookReader';
import { PopupPanel } from './PopupPanel';
import { PenTray } from './PenTray';
import { ImportPanel } from './ImportPanel';
import { isSpread } from '../model/factory';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/controls';
import type { Blade } from '../lib/scissors';
import { tr } from '../i18n/tr';
import { ModelLibrary } from './ModelLibrary';
import { StampPunch } from './StampPunch';
import { AnimationStudio } from './AnimationStudio';
import { Preview3D } from './Preview3D';

const RAIL: { panel: Panel; icon: string; label: string }[] = [
  { panel: 'shapes', icon: 'plus', label: 'Ekle' },
  { panel: 'assets', icon: 'sparkle', label: 'Sticker' },
  { panel: 'paper', icon: 'paper', label: 'Kağıt' },
  { panel: 'layers', icon: 'layers', label: 'Katmanlar' },
  { panel: 'palettes', icon: 'palette', label: 'Renkler' },
  { panel: 'pages', icon: 'pages', label: 'Sayfalar' },
  { panel: 'cover', icon: 'cover', label: 'Kapak' },
  { panel: 'popups', icon: 'popup', label: 'Pop-up' },
];

function PathEditBar() {
  const pe = useStore((s) => s.pathEdit);
  if (!pe) return null;
  const s = useStore.getState();
  const done = () => {
    s.updateLayer(pe.layerId, (l) => {
      const b = l.behaviors?.find((x) => x.id === pe.behaviorId);
      if (b) b.params = { ...b.params, points: pe.points };
    });
    useStore.setState({ pathEdit: null, panel: 'inspector', selection: [pe.layerId] });
  };
  return (
    <div className="selection-bar path-bar">
      <span className="path-info">Yol: {pe.points.length} nokta · yol boyunca dokun</span>
      <button className="btn subtle" disabled={pe.points.length < 2}
        onClick={() => useStore.setState({ pathEdit: { ...pe, points: pe.points.slice(0, -1) } })}>Son noktayı sil</button>
      <button className="btn subtle" onClick={() => useStore.setState({ pathEdit: null, panel: 'inspector' })}>Vazgeç</button>
      <button className="btn primary" disabled={pe.points.length < 2} onClick={done}>Bitti</button>
    </div>
  );
}

function ScissorsBar() {
  const sc = useStore((s) => s.scissors);
  if (!sc) return null;
  const set = (p: Partial<NonNullable<typeof sc>>) => useStore.setState({ scissors: { ...sc, ...p } });
  return (
    <div className="selection-bar path-bar">
      <Segmented<'cut' | 'knife' | 'tear'> value={sc.mode} onChange={(m) => set({ mode: m })}
        options={[{ value: 'cut', label: '✂︎ Makas' }, { value: 'knife', label: '🔪 Bıçak' }, { value: 'tear', label: '✋ Yırt' }]} />
      <span className="path-info">{sc.mode === 'cut' ? tr.cut.drawLoop : sc.mode === 'knife' ? tr.cut.drawKnife : tr.cut.drawTear}</span>
      {sc.mode === 'cut' && (
        <Segmented<Blade> value={sc.blade} onChange={(b) => set({ blade: b })}
          options={(Object.keys(tr.blades) as Blade[]).map((b) => ({ value: b, label: tr.blades[b] }))} />
      )}
      <button className="btn subtle" onClick={() => useStore.setState({ scissors: null })}>{tr.common.cancel}</button>
    </div>
  );
}

function CutEditBar() {
  const ce = useStore((s) => s.cutEdit);
  if (!ce) return null;
  return (
    <div className="selection-bar path-bar">
      <span className="path-info">✂︎ Pembe noktaları sürükleyerek kesim yolunu düzelt; küçük noktalar yeni köşe ekler.</span>
      <button className="btn primary" onClick={() => useStore.setState({ cutEdit: null })}>{tr.common.done}</button>
    </div>
  );
}

function SelectionBar() {
  const selection = useStore((s) => s.selection);
  const journal = useStore((s) => s.journal);
  if (!selection.length || !journal) return null;
  const s = useStore.getState();
  const l = selection.length === 1 ? s.findLayer(selection[0]) : null;
  return (
    <div className="selection-bar">
      <button className="icon-btn" title="Düzenle" onClick={() => useStore.setState({ panel: 'inspector' })}><Icon name="sliders" /></button>
      <button className="icon-btn" title="Çoğalt" onClick={() => s.duplicateSelection()}><Icon name="copy" /></button>
      {l && (
        <>
          <button className="icon-btn" title="Öne getir" onClick={() => s.reorder(l.id, 'up')}><Icon name="up" /></button>
          <button className="icon-btn" title="Arkaya gönder" onClick={() => s.reorder(l.id, 'down')}><Icon name="down" /></button>
          <button className="icon-btn" title={l.locked ? 'Kilidi aç' : 'Kilitle'} onClick={() => s.updateLayer(l.id, { locked: !l.locked })}>
            <Icon name={l.locked ? 'lock' : 'unlock'} />
          </button>
          {l.kind === 'group' && <button className="icon-btn" title="Grubu çöz" onClick={() => s.ungroup(l.id)}><Icon name="ungroup" /></button>}
        </>
      )}
      {selection.length > 1 && <button className="icon-btn" title="Grupla" onClick={() => s.groupSelection()}><Icon name="group" /></button>}
      <button className="icon-btn danger" title="Sil" onClick={() => s.deleteSelection()}><Icon name="trash" /></button>
    </div>
  );
}

export function Editor() {
  const journal = useStore((s) => s.journal)!;
  const preview3d = useStore((s) => s.preview3d);
  const panel = useStore((s) => s.panel);
  const punching = useStore((s) => !!s.punch);
  const mode = useStore((s) => s.mode);
  const pageIndex = useStore((s) => s.pageIndex);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const saving = useStore((s) => s.saving);
  const tool = useStore((s) => s.tool);
  const pathEditing = useStore((s) => !!s.pathEdit);
  const scissoring = useStore((s) => !!s.scissors);
  const stylusOnly = useStore((s) => s.settings.stylusOnly);
  const s = useStore.getState();

  // Keyboard shortcuts (a tablet keyboard cover, or desktop testing) and image paste.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const st = useStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); st.duplicateSelection(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') st.deleteSelection();
      else if (e.key === 'Escape') st.select([]);
    };
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void addImagesFromFiles(files, 'clipboard');
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  return (
    <div className={`editor mode-${mode}`}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => { void s.flushSave(); useStore.setState({ screen: 'overview', selection: [], panel: 'none' }); }} aria-label="Tüm sayfalar"><Icon name="back" /></button>
        <div className="title-block">
          <strong>{journal.title}</strong>
          <small>{mode === 'edit' ? `Sayfa ${pageIndex + 1} / ${journal.pages.length}` : 'Okuma'} · {saving ? 'kaydediliyor…' : 'kaydedildi'}</small>
        </div>
        <span className="spacer" />
        {mode === 'edit' && (
          <>
            <button className="icon-btn" disabled={pageIndex === 0} onClick={() => s.setPage(pageIndex - 1)} aria-label="Önceki sayfa"><Icon name="back" /></button>
            <button className="icon-btn" disabled={pageIndex >= journal.pages.length - 1} onClick={() => s.setPage(pageIndex + 1)} aria-label="Sonraki sayfa">
              <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="back" /></span>
            </button>
            <span className="divider" />
            <button className="icon-btn" disabled={!canUndo} onClick={() => s.undo()} aria-label="Geri al"><Icon name="undo" /></button>
            <button className="icon-btn" disabled={!canRedo} onClick={() => s.redo()} aria-label="Yinele"><Icon name="redo" /></button>
            <span className="divider" />
            <button className={`icon-btn ${tool === 'eyedropper' ? 'on' : ''}`} onClick={() => tool === 'eyedropper' ? s.setTool('select') : s.startEyedrop(null)} aria-label="Renk damlalığı">
              <Icon name="dropper" />
            </button>
            <button className={`icon-btn ${preview3d ? 'on' : ''}`} title="Canlı 3D önizleme" aria-label="Canlı 3D önizleme"
              onClick={() => { void s.flushSave(); useStore.setState({ preview3d: preview3d ? null : 'view' }); }}>
              <Icon name="cube" />
            </button>
            <button
              className={`icon-btn ${stylusOnly ? 'on' : ''}`}
              title="Kalem modu: parmaklar yalnızca kaydırır ve yakınlaştırır, düzenleme kalemle"
              onClick={() => { s.updateSettings({ stylusOnly: !stylusOnly }); s.notify(stylusOnly ? 'Parmaklar yine düzenleyebilir' : 'Kalem modu: parmaklar yalnızca kaydırır ve yakınlaştırır'); }}
            ><Icon name="pen" /></button>
          </>
        )}
        <button className="btn primary" onClick={() => s.setMode(mode === 'edit' ? 'play' : 'edit')}>
          <Icon name={mode === 'edit' ? 'book' : 'edit'} size={18} /> {mode === 'edit' ? 'Oku' : 'Düzenle'}
        </button>
      </header>

      {mode === 'edit' ? (
        <div className="workspace">
          <nav className="rail">
            {RAIL.filter((r) => r.panel !== 'popups' || isSpread(journal)).map((r) => (
              <button key={r.panel} className={`rail-btn ${panel === r.panel ? 'on' : ''}`} onClick={() => s.setPanel(r.panel)}>
                <Icon name={r.icon} /><small>{r.label}</small>
              </button>
            ))}
            <span className="divider-h" />
            <button className={`rail-btn ${tool === 'draw' || tool === 'erase' ? 'on' : ''}`}
              onClick={() => { if (tool === 'draw' || tool === 'erase') s.setTool('select'); else { s.select([]); s.setTool('draw'); } }}>
              <Icon name="brush" /><small>Çiz</small>
            </button>
            <button className={`rail-btn ${tool === 'tape' ? 'on' : ''}`}
              onClick={() => { if (tool === 'tape') s.setTool('select'); else { s.select([]); s.setTool('tape'); s.notify('Sayfanın üstünden bir şerit bant çek'); } }}>
              <Icon name="tape" /><small>Bant</small>
            </button>
            <button className={`rail-btn ${tool === 'text' ? 'on' : ''}`}
              onClick={() => { if (tool === 'text') s.setTool('select'); else { s.select([]); s.setTool('text'); s.notify('Yazının gideceği yere dokun'); } }}>
              <Icon name="font" /><small>Yazı</small>
            </button>
            <button className={`rail-btn ${panel === 'import' ? 'on' : ''}`} onClick={() => s.setPanel('import')}><Icon name="image" /><small>Fotoğraf</small></button>
            <button className="rail-btn" onClick={() => void pasteFromClipboard()}><Icon name="copy" /><small>Yapıştır</small></button>
          </nav>
          <div className="canvas-wrap">
            <EditorCanvas />
            {(tool === 'draw' || tool === 'erase') && <PenTray />}
            {!pathEditing && !scissoring && tool !== 'draw' && tool !== 'erase' && <SelectionBar />}
            <PathEditBar />
            <ScissorsBar />
            <CutEditBar />
            {preview3d && <Preview3D mode={preview3d} onClose={() => useStore.setState({ preview3d: null })} />}
          </div>
          {panel === 'inspector' && <Inspector />}
          {panel === 'layers' && <LayersPanel />}
          {panel === 'assets' && <AssetsPanel />}
          {panel === 'paper' && <PaperPanel />}
          {panel === 'shapes' && <AddPanel />}
          {panel === 'models' && <ModelLibrary />}
          {panel === 'anim3d' && <AnimationStudio />}
          {panel === 'palettes' && <PalettesPanel />}
          {panel === 'pages' && <PagesPanel />}
          {panel === 'cover' && <CoverPanel />}
          {panel === 'popups' && <PopupPanel />}
          {panel === 'import' && <ImportPanel />}
          {punching && <StampPunch />}
        </div>
      ) : isSpread(journal) ? (
        <BookReader />
      ) : (
        <Reader />
      )}
    </div>
  );
}
