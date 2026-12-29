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
    const n = Math.max(1, Math.min(3, Number(c.count) || 1));
    const extra = (c.cards as string[] | undefined) ?? [];
    const texts = (c.texts as string[] | undefined) ?? [];
    const at = (arr: string[], i: number, v: string) => { const a = arr.slice(); a[i] = v; return a; };
    return (
      <Section title="Zarf">
        <Segmented<string> value={String(n)} onChange={(v) => set(l, { count: Number(v) })} options={['1', '2', '3'].map((v) => ({ value: v, label: `${v} kart` }))} />
        <ColorField label="Zarf" value={String(c.color ?? '#e9cfa6')} onChange={(v) => set(l, { color: v }, false)} />
        <ColorField label="Astar" value={String(c.lining ?? '#c96f4a')} onChange={(v) => set(l, { lining: v }, false)} />
        {Array.from({ length: n - 1 }, (_, k) => k + 1).map((i) => (
          <div key={i} className="hole-row">
            <b>{i + 1}. kart</b>
            <PicSlot value={extra[i]} label="Resim" onPick={(id) => set(l, { cards: at(extra, i, id) })} />
            <label className="field"><span className="field-label">Yazı</span>
              <input value={texts[i] ?? ''} onChange={(e) => set(l, { texts: at(texts, i, e.target.value) }, false)} />
            </label>
          </div>
        ))}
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
  if (l.moduleId === 'bloom') {
    return (
      <Section title="Açan kağıt çiçek">
        <Segmented<string> value={String(Number(c.petals) || 6)} onChange={(v) => set(l, { petals: Number(v) })} options={['5', '6', '8'].map((v) => ({ value: v, label: `${v} yaprak` }))} />
        <Segmented<string> value={String(Number(c.rings) || 3)} onChange={(v) => set(l, { rings: Number(v) })} options={[{ value: '2', label: '2 kat' }, { value: '3', label: '3 kat' }]} />
        <Segmented<string> value={String(c.shape ?? 'round')} onChange={(v) => set(l, { shape: v })} options={[{ value: 'round', label: 'Yuvarlak' }, { value: 'heart', label: 'Kalp uçlu' }, { value: 'pointed', label: 'Sivri' }]} />
        <ColorField label="Yaprak" value={String(c.color ?? '#f4b9c3')} onChange={(v) => set(l, { color: v }, false)} />
        <ColorField label="Uçlar" value={String(c.tip ?? '#e27f98')} onChange={(v) => set(l, { tip: v }, false)} />
        <Segmented<string> value={String(c.center ?? 'hex')} onChange={(v) => set(l, { center: v })} options={[{ value: 'hex', label: 'Altıgen kart' }, { value: 'circle', label: 'Yuvarlak kart' }]} />
        <PicSlot value={String(c.photo ?? '')} label="Ortadaki fotoğraf" onPick={(id) => set(l, { photo: id })} />
        <label className="field"><span className="field-label">Fotoğraf yoksa yazı</span>
          <input value={String(c.text ?? '')} onChange={(e) => set(l, { text: e.target.value }, false)} />
        </label>
        <label className="field check"><input type="checkbox" checked={!!c.auto} onChange={(e) => set(l, { auto: e.target.checked })} /><span>Sayfa açılınca kendiliğinden açılsın</span></label>
      </Section>
    );
  }
  if (l.moduleId === 'crumple') {
    return (
      <Section title="Buruşuk kağıt">
        <PicSlot value={String(c.photo ?? '')} label="Kağıttaki fotoğraf" onPick={(id) => set(l, { photo: id })} />
        <label className="field"><span className="field-label">Fotoğraf yoksa yazı</span>
          <input value={String(c.text ?? '')} onChange={(e) => set(l, { text: e.target.value }, false)} />
        </label>
        <ColorField label="Kağıt" value={String(c.paper ?? '#f6f2e9')} onChange={(v) => set(l, { paper: v }, false)} />
        <button className="btn subtle" onClick={() => set(l, { seed: Math.floor(Math.random() * 1000) })}>Başka türlü buruştur</button>
        <label className="field check"><input type="checkbox" checked={!!c.auto} onChange={(e) => set(l, { auto: e.target.checked })} /><span>Sayfa açılınca kendiliğinden açılsın</span></label>
      </Section>
    );
  }
  if (l.moduleId === 'tearstrip') {
    return (
      <Section title="Yırtma şeridi">
        <PicSlot value={String(c.front ?? '')} label="Üstteki fotoğraf" onPick={(id) => set(l, { front: id })} />
        <PicSlot value={String(c.inside ?? '')} label="Alttaki fotoğraf" onPick={(id) => set(l, { inside: id })} />
        <label className="field"><span className="field-label">Üstte yazı (resim yoksa)</span>
          <input value={String(c.frontText ?? '')} onChange={(e) => set(l, { frontText: e.target.value }, false)} />
        </label>
        <label className="field"><span className="field-label">Altta yazı (resim yoksa)</span>
          <input value={String(c.insideText ?? '')} onChange={(e) => set(l, { insideText: e.target.value }, false)} />
        </label>
        <label className="field"><span className="field-label">Şeritteki yazı</span>
          <input value={String(c.label ?? 'ÇEK')} maxLength={10} onChange={(e) => set(l, { label: e.target.value }, false)} />
        </label>
      </Section>
    );
  }
  if (l.moduleId === 'planewindow') {
    return (
      <Section title="Uçak penceresi">
        <PicSlot value={String(c.photo ?? '')} label="Manzara" onPick={(id) => set(l, { photo: id })} />
        <ColorField label="Çerçeve" value={String(c.frame ?? '#efe9df')} onChange={(v) => set(l, { frame: v }, false)} />
        <ColorField label="Perde" value={String(c.shade ?? '#f6f3ec')} onChange={(v) => set(l, { shade: v }, false)} />
      </Section>
    );
  }
  if (l.moduleId === 'dial') {
    const pages = useStore.getState().journal?.pages.length ?? 1;
    const targets = (c.targets as number[] | undefined) ?? [];
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    const at = (i: number, v: number) => { const a = digits.map((d, k) => targets[k] ?? (d === 0 ? 11 : d + 1)); a[i] = v; return a; };
    return (
      <Section title="Döner telefon içindekiler">
        <label className="field"><span className="field-label">Ortadaki yazı</span>
          <input value={String(c.title ?? '')} maxLength={16} onChange={(e) => set(l, { title: e.target.value }, false)} />
        </label>
        <p className="hint">Her numara kitabın kaçıncı çift sayfasına gitsin?</p>
        <div className="dial-targets">
          {digits.map((d, i) => (
            <label key={d} className="field"><span className="field-label">{d} →</span>
              <input type="number" min={1} max={pages} value={targets[i] ?? (d === 0 ? 11 : d + 1)} onChange={(e) => set(l, { targets: at(i, Math.max(1, Math.min(pages, Number(e.target.value) || 1))) }, false)} />
            </label>
          ))}
        </div>
        <ColorField label="Metal" value={String(c.color ?? '#c9cdd2')} onChange={(v) => set(l, { color: v }, false)} />
        <ColorField label="Rakamların zemini" value={String(c.plate ?? '#f4efe6')} onChange={(v) => set(l, { plate: v }, false)} />
        <ColorField label="Rakamlar" value={String(c.ink ?? '#5a1f22')} onChange={(v) => set(l, { ink: v }, false)} />
      </Section>
    );
  }
  return null;
}
