// Inspector sections for 3D: a model's pose, height, unfolding and edge-crossing, its
// credit line and the way into the Animation Studio; and, for photos, paper, drawings and
// words, "3D pop-up'a çevir".

import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { Section, Slider } from '../ui/controls';
import type { Layer, ModelGen, ModelLayer } from '../model/types';
import { creditLine, modelsRepo } from '../models/store';
import { convertSceneTo3D, convertTo3D, type ConvertKind } from './convert3d';

const POSES: { label: string; r: ModelLayer['rot3'] }[] = [
  { label: 'Karşıdan', r: { x: 0, y: 0, z: 0 } },
  { label: 'Ayakta', r: { x: 90, y: 0, z: 0 } },
  { label: 'Yatık', r: { x: 45, y: 0, z: 0 } },
  { label: 'Yandan', r: { x: 0, y: 90, z: 0 } },
  { label: 'Üstten', r: { x: -90, y: 0, z: 0 } },
];

export function ModelProps({ l }: { l: ModelLayer }) {
  const s = useStore.getState();
  const [credit, setCredit] = useState<string | null>(null);
  useEffect(() => {
    if (!l.modelId) { setCredit(null); return; }
    void modelsRepo.get(l.modelId).then((m) => setCredit(m ? creditLine(m) : 'Model bu tablette yok (başka bir cihazda eklenmiş olabilir)'));
  }, [l.modelId]);
  const live = (fn: (m: ModelLayer) => void, checkpoint = false) =>
    s.updateLayer(l.id, (x) => { if (x.kind === 'model') fn(x); }, checkpoint);
  const gen = l.gen;
  const setGen = (patch: Partial<ModelGen>) => live((m) => { if (m.gen) m.gen = { ...m.gen, ...patch } as ModelGen; });

  return (
    <>
      <Section title="3D model">
        {credit && <p className="hint">© {credit}</p>}
        <div className="chip-row">
          {POSES.map((p) => (
            <button key={p.label} className={`chip ${l.rot3.x === p.r.x && l.rot3.y === p.r.y && l.rot3.z === p.r.z ? 'on' : ''}`}
              onClick={() => live((m) => { m.rot3 = { ...p.r }; }, true)}>{p.label}</button>
          ))}
        </div>
        <Slider label="Öne/arkaya eğ" value={l.rot3.x} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => live((m) => { m.rot3 = { ...m.rot3, x: v }; })} />
        <Slider label="Kendi etrafında çevir" value={l.rot3.y} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => live((m) => { m.rot3 = { ...m.rot3, y: v }; })} />
        <Slider label="Yana yatır" value={l.rot3.z} min={-180} max={180} format={(v) => `${v}°`} onChange={(v) => live((m) => { m.rot3 = { ...m.rot3, z: v }; })} />
        <Slider label="Sayfadan yükseklik" value={l.z} min={0} max={300} format={(v) => `${v}`} onChange={(v) => live((m) => { m.z = v; })} />
        <label className="field check">
          <input type="checkbox" checked={l.unfold} onChange={(e) => live((m) => { m.unfold = e.target.checked; }, true)} />
          <span>Kitap açıldıkça doğrulsun (kapalıyken düz)</span>
        </label>
        <label className="field check">
          <input type="checkbox" checked={l.outOfEdges} onChange={(e) => live((m) => { m.outOfEdges = e.target.checked; }, true)} />
          <span>Sayfa kenarından taşabilir (gölgesi masaya düşer, kapanırken içeri katlanır)</span>
        </label>
        <button className="btn primary" onClick={() => s.setPanel('anim3d')}>✦ Animasyon stüdyosu</button>
      </Section>
      {gen?.kind === 'extrude' && (
        <Section title="Kalın karton">
          <Slider label="Kalınlık" value={gen.depth} min={2} max={120} onChange={(v) => setGen({ depth: v })} />
        </Section>
      )}
      {gen?.kind === 'vfold' && (
        <Section title="V-katlama katmanları">
          <Slider label="Katman sayısı" value={gen.layers} min={1} max={5} onChange={(v) => setGen({ layers: v })} />
          <Slider label="Katman aralığı" value={gen.spacing} min={5} max={150} onChange={(v) => setGen({ spacing: v })} />
          <Slider label="Eğim" value={gen.lean} min={-60} max={60} format={(v) => `${v}°`} onChange={(v) => setGen({ lean: v })} />
        </Section>
      )}
      {gen?.kind === 'scene' && (
        <Section title="Serbest sahne">
          {gen.items.map((it, i) => (
            <Slider key={i} label={`${i + 1}. parçanın derinliği`} value={it.z} min={-200} max={400}
              onChange={(v) => setGen({ items: gen.items.map((x, k) => (k === i ? { ...x, z: v } : x)) })} />
          ))}
        </Section>
      )}
    </>
  );
}

/** "3D pop-up'a çevir" for photos, paper, drawings and words. */
export function ConvertTo3DSection({ l }: { l: Layer }) {
  const sel = useStore((s) => s.selection);
  const [busy, setBusy] = useState(false);
  if (l.kind === 'model' || l.kind === 'module' || l.kind === 'group') return null;
  const go = async (k: ConvertKind | 'scene') => {
    setBusy(true);
    try {
      if (k === 'scene') {
        const st = useStore.getState();
        const layers = sel.map((id) => st.findLayer(id)).filter((x): x is Layer => !!x && x.kind !== 'model' && x.kind !== 'module');
        await convertSceneTo3D(layers);
      } else await convertTo3D(l, k);
    } catch (e) {
      useStore.getState().notify(e instanceof Error ? `Olmadı: ${e.message}` : 'Olmadı');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="3D pop-up’a çevir">
      <div className="row gap">
        <button className="btn" disabled={busy} onClick={() => void go('extrude')}>Kalın karton</button>
        <button className="btn" disabled={busy} onClick={() => void go('vfold')}>Katmanlı V-katlama</button>
        {sel.length > 1 && <button className="btn" disabled={busy} onClick={() => void go('scene')}>Seçilenlerle sahne ({sel.length})</button>}
      </div>
      <p className="hint">{busy ? 'Hazırlanıyor…' : 'Kitap açıldıkça sayfadan doğrulur. Birden çok parça seçersen derinlikli bir sahne olur.'}</p>
    </Section>
  );
}
