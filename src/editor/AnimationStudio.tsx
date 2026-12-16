// 3D Animasyon Stüdyosu: how a model on the page moves. The animations inside its file,
// ready-made moves (spin, float, sway, spring, pulse, orbit) with speed, amount and delay,
// a path drawn with the S Pen, and what starts it all — the book opening past an angle,
// always, a tap, or tilting the tablet. Moves run together or one after another.

import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { Section, Segmented, Sheet, Slider } from '../ui/controls';
import { defaultAnim3D, uid } from '../model/factory';
import type { Anim3D, ModelLayer, Move3DKind } from '../model/types';
import { MOVE_DEFAULTS, MOVE_LABELS } from '../anim3d/procedural';
import { modelTemplate } from '../models/loaders';
import { play } from '../fx/sound';

const u = (unit: string) => (v: number) => `${Math.round(v * 100) / 100}${unit}`;
const KINDS: Move3DKind[] = ['spin', 'float', 'sway', 'spring', 'pulse', 'orbit'];
const ICONS: Record<Move3DKind, string> = { spin: '↻', float: '☁', sway: '〰', spring: '⤒', pulse: '◎', orbit: '◌' };

export function AnimationStudio() {
  const s = useStore.getState();
  const layer = useStore((st) => {
    const id = st.selection[0];
    const l = id ? st.page()?.layers.find((x) => x.id === id) : undefined;
    return l?.kind === 'model' ? l : undefined;
  });
  const motionDraw = useStore((st) => st.motionDraw);
  const [clips, setClips] = useState<string[]>([]);
  const [pathZ, setPathZ] = useState(40);

  useEffect(() => {
    if (!layer) return;
    void modelTemplate(layer).then((t) => setClips(t?.animations.map((a) => a.name) ?? []));
  }, [layer?.modelId, layer?.gen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!layer) {
    return (
      <Sheet title="3D animasyon" onClose={() => s.setPanel('none')}>
        <p className="hint">Önce sayfadaki bir 3D modeli seç.</p>
      </Sheet>
    );
  }
  const a: Anim3D = layer.anim ?? defaultAnim3D();
  const set = (patch: Partial<Anim3D>, checkpoint = true) =>
    s.updateLayer(layer.id, (l) => { if (l.kind === 'model') l.anim = { ...(l.anim ?? defaultAnim3D()), ...patch }; }, checkpoint);
  const setMove = (id: string, patch: Partial<Anim3D['moves'][number]>, checkpoint = false) =>
    set({ moves: a.moves.map((m) => (m.id === id ? { ...m, ...patch } : m)) }, checkpoint);

  return (
    <Sheet title="3D animasyon stüdyosu" onClose={() => s.setPanel('inspector')}>
      <Section title="Ne başlatsın?">
        <Segmented<Anim3D['trigger']> value={a.trigger} onChange={(v) => set({ trigger: v })} options={[
          { value: 'open', label: 'Açılınca' }, { value: 'loop', label: 'Sürekli' }, { value: 'tap', label: 'Dokununca' }, { value: 'tilt', label: 'Eğince' },
        ]} />
        {a.trigger === 'open' && (
          <Slider label="Kitap şu kadar açılınca" value={a.openAt} min={10} max={180} step={5} format={u('°')}
            onChange={(v) => set({ openAt: v }, false)} />
        )}
        <div className="row" style={{ marginTop: 8, gap: 10, display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
          <Segmented<Anim3D['order']> value={a.order} onChange={(v) => set({ order: v })} options={[
            { value: 'together', label: 'Hepsi birlikte' }, { value: 'chain', label: 'Sırayla' },
          ]} />
          <label className="field check" style={{ margin: 0 }}>
            <input type="checkbox" checked={a.repeat} onChange={(e) => set({ repeat: e.target.checked })} />
            <span>Tekrarla</span>
          </label>
        </div>
      </Section>

      <Section title="Modelin kendi animasyonu">
        {clips.length ? (
          <>
            <div className="chip-row">
              <button className={`chip ${!a.clip ? 'on' : ''}`} onClick={() => set({ clip: undefined })}>Yok</button>
              {clips.map((c) => <button key={c} className={`chip ${a.clip === c ? 'on' : ''}`} onClick={() => set({ clip: c })}>{c}</button>)}
            </div>
            {a.clip && <Slider label="Hız" value={a.clipSpeed ?? 1} min={0.25} max={3} step={0.05} format={u('×')} onChange={(v) => set({ clipSpeed: v }, false)} />}
          </>
        ) : <p className="hint">Bu modelin dosyasında animasyon yok — aşağıdaki hareketleri kullan.</p>}
      </Section>

      <Section title="Hareketler">
        {a.moves.map((m, i) => (
          <div key={m.id} className="move-row">
            <header>
              <span>{a.order === 'chain' ? `${i + 1}. ` : ''}{ICONS[m.kind]} {MOVE_LABELS[m.kind]}</span>
              <span>
                {i > 0 && <button className="btn subtle" onClick={() => { const mv = [...a.moves]; [mv[i - 1], mv[i]] = [mv[i], mv[i - 1]]; set({ moves: mv }); }}>↑</button>}
                <button className="btn subtle" onClick={() => set({ moves: a.moves.filter((x) => x.id !== m.id) })}>Kaldır</button>
              </span>
            </header>
            <Slider label="Hız" value={m.speed} min={0.05} max={3} step={0.05} format={u(' /sn')} onChange={(v) => setMove(m.id, { speed: v })} />
            <Slider label={m.kind === 'spin' || m.kind === 'sway' ? 'Açı' : m.kind === 'pulse' || m.kind === 'spring' ? 'Miktar' : 'Mesafe'}
              value={m.amount} min={m.kind === 'spin' ? 10 : 1} max={m.kind === 'spin' ? 360 : m.kind === 'sway' ? 45 : m.kind === 'orbit' || m.kind === 'float' ? 200 : 60}
              step={1} format={u(m.kind === 'spin' || m.kind === 'sway' ? '°' : m.kind === 'pulse' || m.kind === 'spring' ? '%' : '')}
              onChange={(v) => setMove(m.id, { amount: v })} />
            <Slider label="Gecikme" value={m.delay} min={0} max={5} step={0.1} format={u(' sn')} onChange={(v) => setMove(m.id, { delay: v })} />
          </div>
        ))}
        <div className="chip-row">
          {KINDS.map((k) => (
            <button key={k} className="chip add" onClick={() => {
              set({ moves: [...a.moves, { id: uid(), kind: k, speed: MOVE_DEFAULTS[k].speed, amount: MOVE_DEFAULTS[k].amount, delay: 0 }] });
              play('click');
            }}>+ {ICONS[k]} {MOVE_LABELS[k]}</button>
          ))}
        </div>
      </Section>

      <Section title="Kalemle yol">
        {a.path ? (
          <>
            <Slider label="Yolu bitirme süresi" value={a.path.duration} min={0.5} max={20} step={0.5} format={u(' sn')}
              onChange={(v) => set({ path: { ...a.path!, duration: v } }, false)} />
            <label className="field check">
              <input type="checkbox" checked={a.path.face} onChange={(e) => set({ path: { ...a.path!, face: e.target.checked } })} />
              <span>Gittiği yöne dönsün</span>
            </label>
            <div className="row" style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => useStore.setState({ motionDraw: { layerId: layer.id, z: pathZ } })}>Yeniden çiz</button>
              <button className="btn subtle" onClick={() => set({ path: undefined })}>Yolu sil</button>
            </div>
          </>
        ) : (
          <>
            <Slider label="Sayfadan yükseklik" value={pathZ} min={0} max={300} step={5} onChange={setPathZ} />
            <button className={`btn ${motionDraw ? 'primary' : ''}`} onClick={() => useStore.setState({ motionDraw: motionDraw ? null : { layerId: layer.id, z: pathZ } })}>
              {motionDraw ? 'Çizimi bırak' : '✎ S Pen ile yol çiz'}
            </button>
            <p className="hint">Modelin uçacağı yolu sayfanın üzerine kalemle çiz; model o yoldan gider.</p>
          </>
        )}
      </Section>

      <Section title="Dene">
        <button className="btn primary" onClick={() => useStore.setState({ preview3d: 'view' })}>Canlı 3D önizlemede oynat</button>
        <p className="hint">Önizlemede kitabın açısını değiştirerek “açılınca” tetikleyicisini dene; dokununca modele dokun.</p>
      </Section>
      <ModelPerf l={layer} />
    </Sheet>
  );
}

/** A gentle note when a page has many moving models. */
function ModelPerf({ l }: { l: ModelLayer }) {
  const n = useStore((st) => st.page()?.layers.filter((x) => x.kind === 'model').length ?? 0);
  const moving = useStore((st) => st.page()?.layers.filter((x) => x.kind === 'model' && x.anim).length ?? 0);
  if (n <= 8 && moving <= 6) return null;
  return <p className="hint warn">Bu sayfada {n} model, {moving} animasyon var ({l.name}). 8 model / 6 animasyonu geçince eski tabletlerde yavaşlayabilir.</p>;
}
