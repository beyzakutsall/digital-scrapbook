// Inspector sections for how a piece sits on the page: material, mount, height, a peeled
// corner, cutting and windows, and for clips which paper they hold.

import { useStore } from '../state/store';
import { uid } from '../model/factory';
import type { Corner, HoleShape, Layer, LayerHole, Material, MaterialKind, MountKind } from '../model/types';
import { tr } from '../i18n/tr';
import { Section, Slider } from '../ui/controls';
import { defaultThickness, liftOf } from '../render/paperFx';
import { flattenCut, uncut } from '../lib/scissors';
import { findHolder } from '../lib/attach';
import { flatten, pairs, simplify } from '../lib/cutpath';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

const MATERIALS = Object.keys(tr.materials) as MaterialKind[];
const MOUNTS = Object.keys(tr.mounts) as MountKind[];
const CORNERS = Object.keys(tr.corners) as Corner[];
const HOLES: Exclude<HoleShape, 'free'>[] = ['circle', 'heart', 'arch', 'rect', 'star'];

const st = () => useStore.getState();
const live = (id: string, p: Partial<Layer>) => st().updateLayer(id, p, false);
const up = (id: string, p: Partial<Layer>) => st().updateLayer(id, p);

export function MaterialSection({ l }: { l: Layer }) {
  const mat = l.material;
  const setMat = (p: Partial<Material> | null, snapshot = true) => {
    const next = p === null ? undefined : { kind: mat?.kind ?? 'paper', ...mat, ...p } as Material;
    if (snapshot) up(l.id, { material: next });
    else live(l.id, { material: next });
  };
  const curl = mat?.curl;
  return (
    <Section title="Malzeme ve montaj">
      <div className="look-grid">
        <button className={`look-chip ${!mat ? 'on' : ''}`} onClick={() => setMat(null)}>Yok</button>
        {MATERIALS.map((k) => (
          <button key={k} className={`look-chip ${mat?.kind === k ? 'on' : ''}`} onClick={() => setMat({ kind: k })}>{tr.materials[k]}</button>
        ))}
      </div>
      {mat && (
        <Slider label="Kalınlık" value={mat.thickness ?? defaultThickness(mat.kind)} min={0} max={8} step={0.1}
          onChange={(v) => setMat({ thickness: v }, false)} format={(v) => `${v.toFixed(1)} px`} />
      )}
      <div className="look-grid">
        {MOUNTS.map((m) => (
          <button key={m} className={`look-chip ${(l.mount ?? 'glued') === m ? 'on' : ''}`}
            onClick={() => { up(l.id, { mount: m === 'glued' ? undefined : m }); if (m === 'popDot') { play('pop', { volume: 0.4 }); haptic('light'); } }}>
            {tr.mounts[m]}
          </button>
        ))}
      </div>
      <Slider label="Yükseklik" value={liftOf(l)} min={0} max={60} step={0.5}
        onChange={(v) => live(l.id, { lift: v, shadow: undefined })} format={(v) => (v === 0 ? 'düz' : `${v} px`)} />
      {l.mount === 'popDot' && <p className="hint">Okurken tableti eğince parça kağıttan ayrı kayar, gölgesi de onunla oynar.</p>}
      <span className="field-label">Köşe kıvırma</span>
      <div className="look-grid">
        <button className={`look-chip ${!curl ? 'on' : ''}`} onClick={() => setMat({ curl: undefined })}>Düz</button>
        {CORNERS.map((c) => (
          <button key={c} className={`look-chip ${curl?.corner === c ? 'on' : ''}`}
            onClick={() => { setMat({ curl: { corner: c, size: curl?.size ?? Math.round(Math.min(l.w, l.h) * 0.18) } }); play('peel', { volume: 0.5 }); }}>
            {tr.corners[c]}
          </button>
        ))}
      </div>
      {curl && (
        <Slider label="Kıvrım boyu" value={curl.size} min={8} max={Math.round(Math.min(l.w, l.h) * 0.6)}
          onChange={(v) => setMat({ curl: { ...curl, size: v } }, false)} format={(v) => `${Math.round(v)} px`} />
      )}
      {(curl || l.cut?.tears?.length) && (
        <label className="field"><span className="field-label">Arka yüz rengi</span>
          <input type="color" value={mat?.back ?? '#f8f4ea'} onChange={(e) => setMat({ back: e.target.value }, false)} />
        </label>
      )}
    </Section>
  );
}

export function CutSection({ l }: { l: Layer }) {
  const keep = l.cut?.keep ?? [];
  const begin = (mode: 'cut' | 'knife' | 'tear') => useStore.setState({ scissors: { layerId: l.id, mode, blade: 'straight' }, panel: 'none', cutEdit: null });
  return (
    <Section title="Kesme">
      <div className="row gap">
        <button className="btn" onClick={() => begin('cut')}>✂︎ Makas</button>
        <button className="btn" onClick={() => begin('knife')}>🔪 Maket bıçağı</button>
        <button className="btn" onClick={() => begin('tear')}>✋ Yırt</button>
      </div>
      {(keep.length > 0 || (l.cut?.tears?.length ?? 0) > 0) && (
        <>
          <p className="hint">Kesimler resmi bozmaz: yolu tutamaçlarla düzeltebilir ya da kaldırabilirsin.</p>
          <div className="row gap">
            {keep.length > 0 && (
              <button className="btn subtle" onClick={() => {
                // a drawn loop has hundreds of points: keep a hand-sized set of handles
                const i = keep.length - 1;
                const pts = simplify(pairs(keep[i].pts), 0.006, 28);
                const next = keep.slice();
                next[i] = { ...keep[i], pts: flatten(pts) };
                up(l.id, { cut: { ...l.cut!, keep: next } });
                useStore.setState({ cutEdit: { layerId: l.id, index: i }, panel: 'none', selection: [l.id] });
              }}>Kesim yolunu düzenle</button>
            )}
            <button className="btn subtle" onClick={() => uncut(l)}>Son kesimi geri al</button>
            <button className="btn subtle" onClick={() => uncut(l, true)}>Hepsini geri al</button>
          </div>
          {l.kind === 'image' && (
            <button className="btn subtle" onClick={() => void flattenCut(l).catch((e) => st().notify(`${tr.cut.couldNot}: ${(e as Error).message}`))}>
              Kesimi resme işle (düzleştir)
            </button>
          )}
        </>
      )}
    </Section>
  );
}

export function WindowsSection({ l }: { l: Layer }) {
  const holes = l.holes ?? [];
  const add = (shape: Exclude<HoleShape, 'free'>) => {
    const k = Math.min(l.w, l.h) * 0.4;
    const w = k / l.w, h = (shape === 'arch' ? k * 1.2 : k) / l.h;
    const hole: LayerHole = { id: uid(), shape, x: 0.5 - w / 2, y: 0.5 - h / 2, w, h };
    up(l.id, { holes: [...holes, hole] });
    play('snip', { pitch: 1.2 });
    haptic('light');
  };
  const set = (id: string, p: Partial<LayerHole>) => live(l.id, { holes: holes.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  return (
    <Section title="Pencere">
      <p className="hint">Kağıda delik aç: altındaki her şey içinden görünür. Serbest pencere için maket bıçağını kullan.</p>
      <div className="look-grid">
        {HOLES.map((s) => <button key={s} className="look-chip" onClick={() => add(s)}>+ {tr.holes[s]}</button>)}
      </div>
      {holes.map((h, i) => (
        <div key={h.id} className="hole-row">
          <div className="row gap">
            <b>{i + 1}. {tr.holes[h.shape]}</b>
            <button className="btn subtle" onClick={() => up(l.id, { holes: holes.filter((x) => x.id !== h.id) })}>{tr.common.remove}</button>
          </div>
          {h.shape !== 'free' && (
            <>
              <Slider label="Boyut" value={Math.round(h.w * l.w)} min={20} max={Math.round(l.w)}
                onChange={(v) => { const k = v / (h.w * l.w); const cx = h.x + h.w / 2, cy = h.y + h.h / 2; set(h.id, { w: h.w * k, h: h.h * k, x: cx - (h.w * k) / 2, y: cy - (h.h * k) / 2 }); }} />
              <Slider label="Yatay" value={Math.round((h.x + h.w / 2) * 100)} min={0} max={100} onChange={(v) => set(h.id, { x: v / 100 - h.w / 2 })} format={(v) => `${v}%`} />
              <Slider label="Dikey" value={Math.round((h.y + h.h / 2) * 100)} min={0} max={100} onChange={(v) => set(h.id, { y: v / 100 - h.h / 2 })} format={(v) => `${v}%`} />
            </>
          )}
        </div>
      ))}
    </Section>
  );
}

export function FastenerSection({ l }: { l: Layer }) {
  const page = st().page();
  const holder = l.attachTo ? page?.layers.find((x) => x.id === l.attachTo) : null;
  return (
    <Section title="Tutturucu">
      <p className="hint">{holder ? `“${holder.name}” kağıdını tutuyor: kağıt taşınınca o da gelir, arka bacağı kağıdın altında kalır.` : 'Bir kağıdın kenarına sürükleyip bırakınca ona takılır.'}</p>
      <div className="row gap">
        {holder ? (
          <button className="btn subtle" onClick={() => { up(l.id, { attachTo: undefined }); st().notify(tr.attach.released); }}>Kağıttan çıkar</button>
        ) : (
          <button className="btn subtle" onClick={() => {
            const h = page ? findHolder(page.layers, l.id) : null;
            if (!h) { st().notify('Altında tutacak kağıt yok'); return; }
            up(l.id, { attachTo: h.id });
            play('clip');
            haptic('medium');
            st().notify(tr.attach.clipped);
          }}>Alttaki kağıda tak</button>
        )}
      </div>
    </Section>
  );
}
