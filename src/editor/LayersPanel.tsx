import { useState } from 'react';
import { useStore } from '../state/store';
import type { Layer } from '../model/types';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/controls';
import { useAssetUrl } from '../lib/assets';

function Thumb({ l }: { l: Layer }) {
  const url = useAssetUrl(l.kind === 'image' ? l.assetId : undefined);
  if (l.kind === 'image' && url) return <img className="layer-thumb" src={url} alt="" />;
  if (l.kind === 'text') return <span className="layer-thumb t" style={{ fontFamily: `'${l.font}'`, color: l.color }}>Aa</span>;
  if (l.kind === 'shape') return <span className="layer-thumb" style={{ background: l.fill }} />;
  if (l.kind === 'group') return <span className="layer-thumb"><Icon name="group" size={18} /></span>;
  return <span className="layer-thumb"><Icon name="sparkle" size={18} /></span>;
}

function Row({ l, depth }: { l: Layer; depth: number }) {
  const selected = useStore((s) => s.selection.includes(l.id));
  const [open, setOpen] = useState(false);
  const s = useStore.getState;
  return (
    <>
      <div
        className={`layer-row ${selected ? 'on' : ''} ${l.hidden ? 'dim' : ''}`}
        style={{ paddingLeft: 8 + depth * 18 }}
        onClick={(e) => {
          if (depth > 0) return;
          const cur = s().selection;
          // tap = select; the checkbox area toggles multi-select
          if ((e.target as HTMLElement).closest('.multi')) {
            s().select(cur.includes(l.id) ? cur.filter((x) => x !== l.id) : [...cur, l.id]);
          } else s().select([l.id]);
        }}
      >
        {depth === 0 && <span className={`multi ${selected ? 'on' : ''}`}>{selected && <Icon name="check" size={14} />}</span>}
        {l.kind === 'group' && (
          <button className="icon-btn tiny" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
            <Icon name={open ? 'down' : 'back'} size={14} />
          </button>
        )}
        <Thumb l={l} />
        <span className="layer-name">{l.name}</span>
        <button className="icon-btn tiny" title={l.hidden ? 'Göster' : 'Gizle'}
          onClick={(e) => { e.stopPropagation(); s().updateLayer(l.id, { hidden: !l.hidden }); }}>
          <Icon name={l.hidden ? 'eyeOff' : 'eye'} size={18} />
        </button>
        <button className="icon-btn tiny" title={l.locked ? 'Kilidi aç' : 'Kilitle'}
          onClick={(e) => { e.stopPropagation(); s().updateLayer(l.id, { locked: !l.locked }); }}>
          <Icon name={l.locked ? 'lock' : 'unlock'} size={18} />
        </button>
        {depth === 0 && (
          <>
            <button className="icon-btn tiny" title="Öne" onClick={(e) => { e.stopPropagation(); s().reorder(l.id, 'up'); }}>
              <Icon name="up" size={18} />
            </button>
            <button className="icon-btn tiny" title="Arkaya" onClick={(e) => { e.stopPropagation(); s().reorder(l.id, 'down'); }}>
              <Icon name="down" size={18} />
            </button>
          </>
        )}
      </div>
      {open && l.kind === 'group' && [...l.children].reverse().map((c) => <Row key={c.id} l={c} depth={depth + 1} />)}
    </>
  );
}

export function LayersPanel() {
  const journal = useStore((s) => s.journal);
  const pageIndex = useStore((s) => s.pageIndex);
  const selection = useStore((s) => s.selection);
  const page = journal?.pages[pageIndex];
  if (!page) return null;
  const s = useStore.getState();
  const single = selection.length === 1 ? s.findLayer(selection[0]) : null;
  return (
    <Sheet title="Katmanlar" onClose={() => s.setPanel('layers')}>
      <div className="row gap wrap">
        <button className="btn subtle" disabled={selection.length < 2} onClick={() => s.groupSelection()}>
          <Icon name="group" size={18} /> Grupla
        </button>
        <button className="btn subtle" disabled={single?.kind !== 'group'} onClick={() => single && s.ungroup(single.id)}>
          <Icon name="ungroup" size={18} /> Grubu çöz
        </button>
        <button className="btn subtle" disabled={!single} onClick={() => single && s.reorder(single.id, 'top')}>
          <Icon name="toTop" size={18} /> En öne
        </button>
        <button className="btn subtle" disabled={!single} onClick={() => single && s.reorder(single.id, 'bottom')}>
          <Icon name="toBottom" size={18} /> En arkaya
        </button>
      </div>
      <p className="hint">Birden fazla katman seçmek için dairelere dokun (ya da sayfadaki öğelere uzun bas).</p>
      <div className="layer-list">
        {page.layers.length === 0 && <p className="muted">Bu sayfa boş.</p>}
        {[...page.layers].reverse().map((l) => <Row key={l.id} l={l} depth={0} />)}
      </div>
    </Sheet>
  );
}
