// Settings for the paper mechanisms on a page (waterfall, envelope, petal album):
// pictures for the cards, colours and a few words.

import { useState } from 'react';
import { useStore } from '../state/store';
import type { ModuleLayer } from '../model/types';
import { Section, Segmented } from '../ui/controls';
import { ColorField } from './ColorField';
import { AssetPick } from './PopupPanel';
import { useAssetUrl } from '../lib/assets';

const set = (l: ModuleLayer, patch: Record<string, unknown>, snapshot = true) =>
  useStore.getState().updateLayer(l.id, (x) => { if (x.kind === 'module') x.config = { ...x.config, ...patch }; }, snapshot);

function Thumb({ id, label, on, onClick }: { id?: string; label: string; on: boolean; onClick: () => void }) {
  const url = useAssetUrl(id);
  return (
    <button className={`piece-chip ${on ? 'on' : ''}`} onClick={onClick} title={label}>
      {id && url ? <img src={url} alt="" /> : <span>{label}</span>}
    </button>
  );
}

/** One picture slot: tap to pick from the inventory, “×” to go back to colour. */
function PicSlot({ value, onPick, label }: { value?: string; onPick: (id: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="row gap">
        <Thumb id={value || undefined} label={label} on={open} onClick={() => setOpen(!open)} />
        {value && <button className="btn subtle" onClick={() => onPick('')}>Resmi kaldır</button>}
      </div>
      {open && <AssetPick onPick={(a) => { onPick(a.id); setOpen(false); }} />}
    </div>
  );
}

export function MechanismProps({ l }: { l: ModuleLayer }) {
  const c = l.config;
  if (l.moduleId === 'waterfall') {
    const n = Number(c.count) || 4;
    const cards = (c.cards as string[] | undefined) ?? [];
    const texts = (c.texts as string[] | undefined) ?? [];
    const colors = (c.colors as string[] | undefined) ?? [];
    const at = (arr: string[], i: number, v: string) => { const a = arr.slice(); a[i] = v; return a; };
    return (
      <Section title="Şelale kart">
        <Segmented<string> value={String(n)} onChange={(v) => set(l, { count: Number(v) })} options={['3', '4', '5', '6'].map((v) => ({ value: v, label: `${v} kart` }))} />
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="hole-row">
            <b>{i + 1}. kart</b>
            <PicSlot value={cards[i]} label="Resim" onPick={(id) => set(l, { cards: at(cards, i, id) })} />
            <label className="field"><span className="field-label">Yazı</span>
              <input value={texts[i] ?? ''} onChange={(e) => set(l, { texts: at(texts, i, e.target.value) }, false)} />
            </label>
            <ColorField label="Renk" value={colors[i] ?? '#f3ead8'} onChange={(v) => set(l, { colors: at(colors, i, v) }, false)} />
          </div>
        ))}
        <ColorField label="Kartların arkası" value={String(c.back ?? '#f3ead8')} onChange={(v) => set(l, { back: v }, false)} />
        <ColorField label="Çekme şeridi" value={String(c.tab ?? '#c96f4a')} onChange={(v) => set(l, { tab: v }, false)} />
      </Section>
    );
  }
  if (l.moduleId === 'envelope') {
    return (
      <Section title="Zarf">
        <ColorField label="Zarf" value={String(c.color ?? '#e9cfa6')} onChange={(v) => set(l, { color: v }, false)} />
        <ColorField label="Astar" value={String(c.lining ?? '#c96f4a')} onChange={(v) => set(l, { lining: v }, false)} />
        <PicSlot value={String(c.card ?? '')} label="Kart resmi" onPick={(id) => set(l, { card: id })} />
        <label className="field"><span className="field-label">Karttaki yazı</span>
          <input value={String(c.text ?? '')} onChange={(e) => set(l, { text: e.target.value }, false)} />
        </label>
        <ColorField label="Kart rengi" value={String(c.cardColor ?? '#fffaf0')} onChange={(v) => set(l, { cardColor: v }, false)} />
      </Section>
    );
  }
  if (l.moduleId === 'petal') {
    return (
      <Section title="Yaprak albüm">
        <Segmented<string> value={String(Number(c.petals) || 4)} onChange={(v) => set(l, { petals: Number(v) })} options={['4', '6', '8'].map((v) => ({ value: v, label: `${v} yaprak` }))} />
        <PicSlot value={String(c.photo ?? '')} label="Ortadaki resim" onPick={(id) => set(l, { photo: id })} />
        <ColorField label="Dış yüz" value={String(c.outside ?? '#f2b8c6')} onChange={(v) => set(l, { outside: v }, false)} />
        <ColorField label="İç yüz" value={String(c.inside ?? '#fffaf0')} onChange={(v) => set(l, { inside: v }, false)} />
        <label className="field"><span className="field-label">Kapaktaki yazı</span>
          <input value={String(c.text ?? '')} onChange={(e) => set(l, { text: e.target.value }, false)} />
        </label>
        <label className="field check"><input type="checkbox" checked={!!c.pattern} onChange={(e) => set(l, { pattern: e.target.checked })} /><span>Puantiyeli dış yüz</span></label>
      </Section>
    );
  }
  return null;
}
