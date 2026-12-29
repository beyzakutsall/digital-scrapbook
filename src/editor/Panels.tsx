import { useState } from 'react';
import { useStore } from '../state/store';
import type { Binding, CoverSpec, Palette, PaperSpec, ShapeType } from '../model/types';

const COVER_TR = { linen: 'Keten', leather: 'Deri', kraft: 'Kraft', velvet: 'Kadife', paper: 'Kağıt' } as const;
import { BUILTIN_PALETTES, FONTS, shapeLayer, textLayer, uid, canvasW, dropPoint, isSpread } from '../model/factory';
import { PAPER_PRESETS } from '../lib/paper';
import { importImage, pickFiles } from '../lib/assets';
import { newSeed } from '../lib/geometry';
import { ColorField } from './ColorField';
import { Section, Segmented, Select, Sheet } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { PageThumb } from '../render/PageThumb';
import { usePaperUrl } from '../render/PageView';
import { CoverView } from '../render/CoverView';
import { ShapeView } from '../render/ShapeView';
import { listModules } from '../engine';
import type { AssetMeta, ModuleLayer } from '../model/types';
import { FASTENERS } from '../showcase/fasteners';
import { findHolder } from '../lib/attach';
import { MAGIC_EXAMPLES, type MagicDef } from '../magic/examples';
import { packCode, packMagic } from '../lib/packs';
import { useEffect } from 'react';
import { imageLayer } from '../model/factory';
import { assetsRepo } from '../storage/repo';
import { bumpAssets } from '../lib/assetOps';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

function addMagic(m: Pick<MagicDef, 'title' | 'w' | 'h' | 'light' | 'code'>, x: number, y: number) {
  const l: ModuleLayer = {
    id: uid(), name: m.title, kind: 'module', moduleId: 'magicbox', config: { title: m.title, code: m.code, state: {}, light: !!m.light },
    w: m.w, h: m.h, t: { x, y, rotation: 0, scale: 1 }, opacity: 1, blend: 'normal',
  };
  useStore.getState().addLayer(l);
  play('sparkle');
}

function MagicBoxes({ x, y }: { x: number; y: number }) {
  const [remote, setRemote] = useState<Awaited<ReturnType<typeof packMagic>>>([]);
  useEffect(() => { void packMagic().then(setRemote); }, []);
  return (
    <div className="module-grid">
      {MAGIC_EXAMPLES.map((m) => (
        <button key={m.id} className="module-chip" onClick={() => addMagic(m, x, y)}>
          <span className="module-icon">{m.icon}</span><strong>{m.title}</strong><small>sihirli kutu</small>
        </button>
      ))}
      {remote.map((m) => (
        <button key={m.id} className="module-chip" onClick={async () => {
          try { addMagic({ ...m, code: await packCode(m) }, x, y); } catch (e) { useStore.getState().notify((e as Error).message); }
        }}>
          <span className="module-icon">{m.icon}</span><strong>{m.title}</strong><small>paketten ✦ yeni</small>
        </button>
      ))}
      <button className="module-chip" onClick={() => {
        addMagic({ title: 'Sihirli kutu', w: 600, h: 500, code: '<div style="display:grid;place-items:center;height:100%;font:600 26px system-ui;color:#7c2d12;text-align:center">🪄<br>bu kutunun ayarlarını aç<br>ve Claude’un kodunu yapıştır</div>' }, x, y);
        useStore.setState({ panel: 'inspector' });
      }}>
        <span className="module-icon">🪄</span><strong>Boş sihirli kutu</strong><small>Claude’un kodunu yapıştır</small>
      </button>
    </div>
  );
}

async function addFastener(key: string, x: number, y: number) {
  const f = FASTENERS[key];
  const id = `fx-${key}`;
  if (!(await assetsRepo.get(id))) {
    const meta: AssetMeta = { id, name: f.name, mime: 'image/svg+xml', kind: 'image', w: f.w, h: f.h, folder: 'Stickers', tags: ['fastener'], source: 'generated', createdAt: Date.now() };
    await assetsRepo.put(meta, new Blob([f.svg], { type: 'image/svg+xml' }));
    bumpAssets();
  }
  const l = imageLayer(id, f.name, f.w, f.h, x, y);
  l.t.rotation = (Math.random() - 0.5) * 30;
  l.fastener = key;
  const st = useStore.getState();
  st.addLayer(l);
  // landing on a paper: grip it straight away
  const page = useStore.getState().page();
  const holder = page ? findHolder(page.layers, l.id) : null;
  if (holder) st.updateLayer(l.id, { attachTo: holder.id }, false);
  play(f.sound);
  haptic(f.sound === 'staple' ? 'heavy' : 'medium');
}

function PaperSwatch({ p, on, onClick, label }: { p: PaperSpec; on: boolean; onClick: () => void; label: string }) {
  const url = usePaperUrl(p);
  return (
    <button className={`paper-swatch ${on ? 'on' : ''}`} onClick={onClick}>
      <span style={{ backgroundColor: p.color, backgroundImage: url ? `url(${url})` : undefined }} />
      <small>{label}</small>
    </button>
  );
}

export function PaperPanel() {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const spread = isSpread(journal);
  const [side, setSide] = useState<'left' | 'right' | 'both'>('both');
  const pg0 = journal.pages[pageIndex];
  const paper = side === 'right' && pg0.paperRight ? pg0.paperRight : pg0.paper;
  const s = useStore.getState();
  const set = (p: Partial<PaperSpec>, all = false) =>
    s.mutate((j) => {
      const targets = all ? j.pages : [j.pages[pageIndex]];
      for (const pg of targets) {
        if (!spread || side !== 'right') pg.paper = { ...pg.paper, ...p };
        if (spread && side !== 'left') pg.paperRight = { ...(pg.paperRight ?? pg.paper), ...p, ...(p.seed ? {} : { seed: (pg.paperRight ?? pg.paper).seed }) };
      }
    });
  return (
    <Sheet title="Kağıt" onClose={() => s.setPanel('paper')}>
      {spread && (
        <Segmented value={side} onChange={setSide}
          options={[{ value: 'left', label: 'Sol sayfa' }, { value: 'both', label: 'İkisi' }, { value: 'right', label: 'Sağ sayfa' }]} />
      )}
      <div className="paper-grid">
        {PAPER_PRESETS.map((pr) => (
          <PaperSwatch
            key={pr.label} label={pr.label} p={{ ...paper, texture: pr.texture, color: pr.color }}
            on={paper.texture === pr.texture && paper.color === pr.color}
            onClick={() => set({ texture: pr.texture, color: pr.color })}
          />
        ))}
      </div>
      <ColorField label="Kağıt rengi" value={paper.color} onChange={(c) => set({ color: c })} />
      <Section title="Kenarlar">
        <Segmented
          value={paper.edge}
          options={[{ value: 'clean', label: 'Düz' }, { value: 'deckle', label: 'Tırtıklı' }, { value: 'torn', label: 'Yırtık' }]}
          onChange={(v) => set({ edge: v })}
        />
        <button className="btn subtle" onClick={() => set({ seed: newSeed() })}>Yeniden yırt / yeni lifler</button>
      </Section>
      <button className="btn" onClick={() => { set({ ...paper }, true); s.notify('Kağıt bütün sayfalara uygulandı'); }}>
        Bu kağıdı bütün sayfalarda kullan
      </button>
    </Sheet>
  );
}

const SHAPES: { shape: ShapeType; label: string }[] = [
  { shape: 'tape', label: 'Washi bant' }, { shape: 'rect', label: 'Dikdörtgen' }, { shape: 'circle', label: 'Daire' },
  { shape: 'heart', label: 'Kalp' }, { shape: 'star', label: 'Yıldız' }, { shape: 'scallop', label: 'Fistolu' },
  { shape: 'blob', label: 'Damla' }, { shape: 'ticket', label: 'Bilet' },
];

export function AddPanel() {
  const journal = useStore((s) => s.journal)!;
  const active = useStore((s) => s.activeColor);
  const s = useStore.getState();
  const [cx, cy] = dropPoint(journal);
  const jitter = () => (Math.random() - 0.5) * 120;
  return (
    <Sheet title="Ekle" onClose={() => s.setPanel('shapes')}>
      <Section title="Pul zımbası">
        <button className="btn big-3d big-punch" onClick={() => useStore.setState({ punch: {} })}>
          <span>📮</span><b>Fotoğrafını pul yap</b><small>zımbaya koy, bas: tırtıklı kenarlı bir pul sayfaya düşsün</small>
        </button>
      </Section>
      <Section title="3D modeller">
        <button className="btn big-3d" onClick={() => s.setPanel('models')}>
          <span>🧊</span><b>3D model kitaplığı</b><small>kelebek, çiçek, balon… ya da kendi .glb dosyan</small>
        </button>
      </Section>
      <Section title="Yazı">
        <div className="font-grid">
          {FONTS.slice(0, 6).map((f) => (
            <button key={f.family} className="font-chip" style={{ fontFamily: `'${f.family}'` }}
              onClick={() => s.addLayer(textLayer(cx + jitter(), cy + jitter(), 'Sevgili günlük…', f.family))}>
              Merhaba
            </button>
          ))}
        </div>
      </Section>
      <Section title="Tutturucular">
        <div className="fastener-grid">
          {Object.entries(FASTENERS).map(([k, f]) => (
            <button key={k} className="fastener-chip" title={f.name} onClick={() => void addFastener(k, cx + jitter(), cy + jitter())}>
              <img src={`data:image/svg+xml;utf8,${encodeURIComponent(f.svg)}`} alt={f.name} draggable={false} />
            </button>
          ))}
        </div>
      </Section>
      <Section title="Sihirli kutular">
        <MagicBoxes x={cx} y={cy} />
      </Section>
      <Section title="Canlı modüller">
        <div className="module-grid">
          {listModules().map((m) => (
            <button key={m.id} className="module-chip" onClick={() => {
              const l: ModuleLayer = {
                id: uid(), name: m.name, kind: 'module', moduleId: m.id, config: structuredClone(m.defaultConfig),
                w: m.defaultSize[0], h: m.defaultSize[1], t: { x: cx, y: cy, rotation: 0, scale: 1 }, opacity: 1, blend: 'normal',
              };
              if (m.id === 'aquarium') l.mask = 'rounded';
              s.addLayer(l);
            }}>
              <span className="module-icon">{m.icon}</span>
              <strong>{m.name}</strong>
              <small>{m.description}</small>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Şekiller ve bant">
        <div className="shape-grid">
          {SHAPES.map((sh) => (
            <button key={sh.shape} className="shape-chip"
              onClick={() => {
                const l = shapeLayer(sh.shape, cx + jitter(), cy + jitter(), sh.shape === 'tape' ? '#e9a6a6' : active);
                if (sh.shape === 'tape') l.t.rotation = (Math.random() - 0.5) * 20;
                s.addLayer(l);
              }}>
              <ShapePreview shape={sh.shape} color={sh.shape === 'tape' ? '#e9a6a6' : active} />
              <small>{sh.label}</small>
            </button>
          ))}
        </div>
      </Section>
    </Sheet>
  );
}

function ShapePreview({ shape, color }: { shape: ShapeType; color: string }) {
  const l = shapeLayer(shape, 0, 0, color);
  l.seed = 7;
  return <span className="shape-prev" style={{ aspectRatio: `${l.w}/${l.h}` }}><ShapeView l={l} /></span>;
}

export function PalettesPanel() {
  const palettes = useStore((s) => s.palettes);
  const recent = useStore((s) => s.settings.recentColors);
  const active = useStore((s) => s.activeColor);
  const s = useStore.getState();
  const [editing, setEditing] = useState<string | null>(null);
  const save = (p: Palette[]) => s.savePalettes(p);

  return (
    <Sheet title="Renk paletleri" onClose={() => s.setPanel('palettes')}>
      <div className="row gap">
        <span className="swatch big" style={{ background: active }} />
        <span className="muted">Etkin renk: yeni şekillerde kullanılır</span>
        <button className="icon-btn" title="Renk damlalığı" onClick={() => { s.startEyedrop(null); s.notify('Renk almak için sayfaya dokun'); }}>
          <Icon name="dropper" />
        </button>
      </div>
      <button className="btn" onClick={() => {
        const p: Palette = { id: uid(), name: 'Paletim', colors: recent.length ? recent.slice(0, 6) : [active] };
        save([p, ...palettes]);
        setEditing(p.id);
      }}>+ Son renklerden yeni palet</button>

      {palettes.map((p) => (
        <div key={p.id} className="palette-card">
          <div className="row gap">
            {editing === p.id ? (
              <input value={p.name} autoFocus onChange={(e) => save(palettes.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} />
            ) : <strong>{p.name}</strong>}
            <span className="spacer" />
            <button className="icon-btn tiny" onClick={() => setEditing(editing === p.id ? null : p.id)}><Icon name={editing === p.id ? 'check' : 'edit'} size={18} /></button>
            <button className="icon-btn tiny" onClick={() => save(palettes.filter((x) => x.id !== p.id))}><Icon name="trash" size={18} /></button>
          </div>
          <div className="swatches">
            {p.colors.map((c, i) => (
              <button key={i} className="swatch" style={{ background: c }}
                onClick={() => editing === p.id
                  ? save(palettes.map((x) => (x.id === p.id ? { ...x, colors: x.colors.filter((_, k) => k !== i) } : x)))
                  : s.setActiveColor(c)} />
            ))}
            {editing === p.id && (
              <button className="swatch add" onClick={() => save(palettes.map((x) => (x.id === p.id ? { ...x, colors: [...x.colors, active] } : x)))}>
                <Icon name="plus" size={16} />
              </button>
            )}
          </div>
          {editing === p.id && <p className="hint">Kaldırmak için bir renge dokun; + etkin rengi ekler.</p>}
        </div>
      ))}

      <Section title="Hazır paletler">
        {BUILTIN_PALETTES.map((p) => (
          <div key={p.id} className="palette-card">
            <strong>{p.name}</strong>
            <div className="swatches">
              {p.colors.map((c) => <button key={c} className="swatch" style={{ background: c }} onClick={() => s.setActiveColor(c)} />)}
            </div>
          </div>
        ))}
      </Section>
    </Sheet>
  );
}

export function PagesPanel() {
  const journal = useStore((s) => s.journal)!;
  const pageIndex = useStore((s) => s.pageIndex);
  const s = useStore.getState();
  return (
    <Sheet title={`Sayfalar (${journal.pages.length})`} onClose={() => s.setPanel('pages')}>
      <div className="row gap wrap">
        <button className="btn" onClick={() => s.addPage()}><Icon name="plus" size={18} /> Yeni sayfa</button>
        <button className="btn subtle" onClick={() => s.duplicatePage(pageIndex)}><Icon name="copy" size={18} /> Çoğalt</button>
        <button className="btn subtle danger" disabled={journal.pages.length < 2}
          onClick={() => { if (confirm('Bu sayfa silinsin mi?')) s.deletePage(pageIndex); }}>
          <Icon name="trash" size={18} /> Sil
        </button>
      </div>
      <div className="page-grid">
        {journal.pages.map((p, i) => (
          <div key={p.id} className={`page-cell ${i === pageIndex ? 'on' : ''}`}>
            <button onClick={() => s.setPage(i)}>
              <PageThumb page={p} w={canvasW(journal)} h={journal.pageH} width={isSpread(journal) ? 240 : 130} />
            </button>
            <div className="row center">
              <button className="icon-btn tiny" disabled={i === 0} onClick={() => s.movePage(i, i - 1)}><Icon name="back" size={16} /></button>
              <small>{i + 1}</small>
              <button className="icon-btn tiny" disabled={i === journal.pages.length - 1} onClick={() => s.movePage(i, i + 1)}>
                <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="back" size={16} /></span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export function CoverPanel() {
  const journal = useStore((s) => s.journal)!;
  const s = useStore.getState();
  const c = journal.cover;
  const set = (p: Partial<CoverSpec>, snapshot = true) =>
    s.mutate((j) => {
      j.cover = { ...j.cover, ...p };
      if (p.title !== undefined) j.title = p.title;
    }, snapshot);
  return (
    <Sheet title="Kapak" onClose={() => s.setPanel('cover')}>
      <div className="cover-preview"><CoverView cover={c} w={journal.pageW} h={journal.pageH} width={200} /></div>
      <label className="field">
        <span className="field-label">Başlık</span>
        <input value={c.title} onFocus={() => s.checkpoint()} onChange={(e) => set({ title: e.target.value }, false)} />
      </label>
      <Select
        label="Malzeme" value={c.material}
        options={(['linen', 'leather', 'kraft', 'velvet', 'paper'] as const).map((m) => ({ value: m, label: COVER_TR[m] }))}
        onChange={(v) => set({ material: v })}
      />
      <ColorField label="Kapak rengi" value={c.color} onChange={(v) => set({ color: v })} />
      <Select label="Başlık yazı tipi" value={c.titleFont} options={FONTS.map((f) => ({ value: f.family, label: f.label }))} onChange={(v) => set({ titleFont: v })} />
      <ColorField label="Başlık rengi" value={c.titleColor} onChange={(v) => set({ titleColor: v })} />
      <div className="row gap">
        <button className="btn subtle" onClick={async () => {
          const [f] = await pickFiles('image/*', false);
          if (!f) return;
          const meta = await importImage(f, f.name, 'local', 'Photos');
          set({ imageAssetId: meta.id });
        }}>Kapak fotoğrafı…</button>
        {c.imageAssetId && <button className="btn subtle" onClick={() => set({ imageAssetId: undefined })}>Fotoğrafı kaldır</button>}
      </div>
      <label className="field check">
        <input type="checkbox" checked={!!c.strap} onChange={(e) => set({ strap: e.target.checked })} />
        <span>Lastik bant</span>
      </label>
      {isSpread(journal) && (
        <Section title="Cilt">
          <Segmented<Binding> value={journal.binding === 'rings' ? 'rings' : 'stitched'}
            options={[{ value: 'stitched', label: 'Dikişli' }, { value: 'rings', label: 'Halkalı' }]}
            onChange={(v) => { s.mutate((j) => { j.binding = v; }); play(v === 'rings' ? 'ring' : 'page'); }} />
          <p className="hint">{journal.binding === 'rings'
            ? 'Sayfaların iç kenarında delikler ve metal halkalar; kurdele ayraç gizlenir.'
            : 'Ortadan dikişli cilt ve kurdele ayraç.'}</p>
        </Section>
      )}
    </Sheet>
  );
}
