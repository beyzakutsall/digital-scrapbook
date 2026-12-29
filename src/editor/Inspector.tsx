import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { BlendMode, ImageLayer, Layer, MaskShape, ModuleLayer, PhotoFilter, PhotoFrame, ShapeLayer, TextLayer } from '../model/types';
import { CLAUDE_PROMPT } from '../magic/examples';
import { FONTS, dropPoint, type FontCat } from '../model/factory';
import { LOOKS } from '../render/textLooks';
import { newSeed } from '../lib/geometry';
import { importFont, pickFiles, registerAllCustomFonts } from '../lib/assets';
import { ColorField } from './ColorField';
import { InteractionsSection } from './InteractionsSection';
import { DEFAULT_STICKER, cutOutLayer, stickerizeLayer } from '../lib/assetOps';
import { Section, Segmented, Select, Sheet, Slider } from '../ui/controls';
import { CutSection, FastenerSection, MaterialSection, WindowsSection } from './PaperSections';
import { MechanismProps } from './MechanismProps';
import { ConvertTo3DSection, ModelProps } from './ModelProps';

const BLENDS: BlendMode[] = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-burn', 'color-dodge',
  'soft-light', 'hard-light', 'difference', 'luminosity', 'color', 'hue', 'saturation',
];
const MASKS: MaskShape[] = ['none', 'circle', 'rounded', 'heart', 'star', 'scallop', 'torn', 'stamp'];

const CATS: { cat: FontCat | 'yours'; label: string }[] = [
  { cat: 'hand', label: 'El yazısı' }, { cat: 'script', label: 'Kaligrafi' }, { cat: 'display', label: 'Başlık' },
  { cat: 'serif', label: 'Tırnaklı' }, { cat: 'type', label: 'Daktilo' }, { cat: 'sans', label: 'Yalın' }, { cat: 'yours', label: 'Benimkiler' },
];

const PHOTO_FILTER_TR: Record<PhotoFilter, string> = {
  none: 'Orijinal', vintage: 'Eskitme', faded: 'Solgun', bw: 'Siyah beyaz', warm: 'Sıcak', cool: 'Soğuk', film: 'Film', dreamy: 'Rüya',
};
const PHOTO_FRAME_TR: Record<PhotoFrame, string> = { none: 'Çerçevesiz', polaroid: 'Polaroid', instax: 'Instax', film: 'Film şeridi', border: 'Beyaz kenar' };
const MASK_TR: Record<MaskShape, string> = {
  none: 'Yok', circle: 'Daire', rounded: 'Yuvarlak köşe', heart: 'Kalp', star: 'Yıldız', scallop: 'Fistolu', torn: 'Yırtık', stamp: 'Pul',
};
const PATTERN_TR = { none: 'Yok', stripes: 'Çizgili', dots: 'Puantiyeli', grid: 'Kareli', gingham: 'Pötikare' } as const;
const BLEND_TR: Record<BlendMode, string> = {
  normal: 'Normal', multiply: 'Çoğalt', screen: 'Ekran', overlay: 'Bindirme', darken: 'Koyulaştır', lighten: 'Açıklaştır',
  'color-burn': 'Renk yanması', 'color-dodge': 'Renk soldurma', 'soft-light': 'Yumuşak ışık', 'hard-light': 'Sert ışık',
  difference: 'Fark', luminosity: 'Parlaklık', color: 'Renk', hue: 'Ton', saturation: 'Doygunluk',
};

/** Every font shown in itself, grouped; fonts without Turkish letters are marked. */
function FontPicker({ value, custom, sample, onPick }: { value: string; custom: string[]; sample: string; onPick: (f: string) => void }) {
  const cur = FONTS.find((f) => f.family === value);
  const [cat, setCat] = useState<FontCat | 'yours'>(cur?.cat ?? (custom.includes(value) ? 'yours' : 'hand'));
  const text = (sample.split('\n')[0] || 'Ağaç şişe İyi').slice(0, 18);
  const list = cat === 'yours' ? custom.map((f) => ({ family: f, label: f, tr: undefined })) : FONTS.filter((f) => f.cat === cat);
  return (
    <div className="font-picker">
      <div className="font-cats">
        {CATS.filter((c) => c.cat !== 'yours' || custom.length).map((c) => (
          <button key={c.cat} className={c.cat === cat ? 'on' : ''} onClick={() => setCat(c.cat)}>{c.label}</button>
        ))}
      </div>
      <div className="font-list">
        {list.map((f) => (
          <button key={f.family} className={`font-item ${f.family === value ? 'on' : ''}`} onClick={() => onPick(f.family)}>
            <span className="font-sample" style={{ fontFamily: `'${f.family}'` }}>{text}</span>
            <small>{f.label}{f.tr === false ? ' · ğ/ş yok' : ''}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function MagicBoxProps({ l }: { l: ModuleLayer }) {
  const [code, setCode] = useState(String(l.config.code ?? ''));
  const s = useStore.getState();
  const set = (patch: Record<string, unknown>) => s.updateLayer(l.id, (x) => { if (x.kind === 'module') x.config = { ...x.config, ...patch }; });
  return (
    <Section title="Sihirli kutu">
      <label className="field"><span className="field-label">Ad</span>
        <input value={String(l.config.title ?? '')} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <p className="hint">Claude'dan istediğin etkileşimi iste: istemi kopyala, sonuna ne istediğini ekle, Claude'un kodunu buraya yapıştır. Uygulamanın geri kalanından yalıtılmış çalışır.</p>
      <button className="btn subtle" onClick={async () => {
        try { await navigator.clipboard.writeText(CLAUDE_PROMPT); s.notify('İstem kopyalandı: Claude ile bir sohbete yapıştır'); } catch { s.notify('Kopyalanamadı'); }
      }}>Claude için istem kopyala</button>
      <textarea className="code-edit" rows={10} spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="<canvas>…</canvas><script>…</script>" />
      <div className="row gap">
        <button className="btn subtle" onClick={async () => { try { setCode(await navigator.clipboard.readText()); } catch { s.notify('Kutuya uzun bas → Yapıştır'); } }}>Yapıştır</button>
        <button className="btn primary" onClick={() => { set({ code, state: {} }); s.notify('Sihirli kutu güncellendi ✦'); }}>Bu kodu çalıştır</button>
      </div>
      <label className="check"><input type="checkbox" checked={l.config.light === true} onChange={(e) => set({ light: e.target.checked })} /> Karanlıkta parlar (ışıklar kapalı okuma)</label>
    </Section>
  );
}

function TextProps({ l, live }: { l: TextLayer; live: (p: Partial<TextLayer>) => void }) {
  const [customFonts, setCustomFonts] = useState<string[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    void registerAllCustomFonts().then(setCustomFonts);
    area.current?.focus();
    area.current?.select();
  }, []);
  return (
    <Section title="Yazı">
      <textarea
        ref={area} className="text-edit" value={l.text} rows={3} style={{ fontFamily: `'${l.font}'` }}
        onFocus={() => useStore.getState().checkpoint()}
        onChange={(e) => live({ text: e.target.value })}
      />
      <div className="look-grid">
        {LOOKS.map((lk) => (
          <button key={lk.look} className={`look-chip ${(l.look ?? 'plain') === lk.look ? 'on' : ''}`}
            onClick={() => useStore.getState().updateLayer(l.id, lk.preset)}>{lk.label}</button>
        ))}
      </div>
      <FontPicker value={l.font} custom={customFonts} sample={l.text} onPick={(f) => {
        useStore.getState().updateLayer(l.id, { font: f });
        useStore.getState().updateSettings({ lastFont: f });
      }} />
      <button
        className="btn subtle"
        onClick={async () => {
          const [file] = await pickFiles('.ttf,.otf,.woff,.woff2,font/*', false);
          if (!file) return;
          const meta = await importFont(file);
          setCustomFonts((f) => [...f, meta.name]);
          useStore.getState().updateLayer(l.id, { font: meta.name });
        }}
      >+ Kendi yazı tipi dosyamı ekle</button>
      <ColorField label="Renk" value={l.color} onChange={(c) => useStore.getState().updateLayer(l.id, { color: c })} />
      <Slider label="Boyut" value={l.size} min={12} max={300} onChange={(v) => live({ size: v })} />
      <Slider label="Kalınlık" value={l.weight} min={300} max={900} step={100} onChange={(v) => live({ weight: v })} />
      <Slider label="Kavis" value={l.curve} min={-100} max={100} onChange={(v) => live({ curve: v })} />
      <Slider label="Harf aralığı" value={l.letterSpacing} min={-5} max={40} onChange={(v) => live({ letterSpacing: v })} />
      <Slider label="Satır aralığı" value={l.lineHeight} min={0.7} max={2.5} step={0.05} onChange={(v) => live({ lineHeight: v })} />
      <Segmented
        value={l.align}
        options={[{ value: 'left', label: 'Sola' }, { value: 'center', label: 'Ortaya' }, { value: 'right', label: 'Sağa' }]}
        onChange={(v) => useStore.getState().updateLayer(l.id, { align: v })}
      />
      <ColorField
        label="Etiket zemini" value={l.background ?? 'transparent'} allowTransparent
        onChange={(c) => useStore.getState().updateLayer(l.id, { background: c === 'transparent' ? undefined : c })}
      />
    </Section>
  );
}

function ShapeProps({ l, live }: { l: ShapeLayer; live: (p: Partial<ShapeLayer>) => void }) {
  const up = (p: Partial<ShapeLayer>) => useStore.getState().updateLayer(l.id, p);
  return (
    <Section title="Şekil">
      <ColorField label="Dolgu" value={l.fill} onChange={(c) => up({ fill: c })} />
      <Select
        label="Desen" value={l.pattern ?? 'none'}
        options={(['none', 'stripes', 'dots', 'grid', 'gingham'] as const).map((v) => ({ value: v, label: PATTERN_TR[v] }))}
        onChange={(v) => up({ pattern: v })}
      />
      {l.pattern && l.pattern !== 'none' && (
        <ColorField label="Desen rengi" value={l.patternColor ?? '#ffffff'} onChange={(c) => up({ patternColor: c })} />
      )}
      <ColorField label="Çerçeve" value={l.stroke} allowTransparent onChange={(c) => up({ stroke: c, strokeWidth: l.strokeWidth || 4 })} />
      <Slider label="Çerçeve kalınlığı" value={l.strokeWidth} min={0} max={30} onChange={(v) => live({ strokeWidth: v })} />
      {l.shape === 'rect' && <Slider label="Köşe yuvarlaklığı" value={l.radius} min={0} max={200} onChange={(v) => live({ radius: v })} />}
      {(l.shape === 'tape' || l.shape === 'blob') && (
        <button className="btn subtle" onClick={() => up({ seed: newSeed() })}>Yeniden yırt / şekillendir</button>
      )}
    </Section>
  );
}

type InspectorTab = 'style' | 'paper' | 'play';
/** The tab stays where you left it when you pick something else. */
let lastTab: InspectorTab = 'style';

export function Inspector() {
  const [tab, setTabState] = useState<InspectorTab>(lastTab);
  const setTab = (t: InspectorTab) => { lastTab = t; setTabState(t); };
  const selection = useStore((s) => s.selection);
  const journal = useStore((s) => s.journal);
  const l = journal ? useStore.getState().findLayer(selection[0] ?? '') : null;
  const close = () => useStore.getState().setPanel('inspector');
  if (!l) {
    return <Sheet title="Düzenle" onClose={close}><p className="muted">Düzenlemek için sayfada bir şey seç.</p></Sheet>;
  }
  const live = (p: Partial<Layer>) => useStore.getState().updateLayer(l.id, p, false);
  const up = (p: Partial<Layer>) => useStore.getState().updateLayer(l.id, p);
  const fastener = l.kind === 'image' && !!l.fastener;

  return (
    <Sheet title={l.name} onClose={close}>
      <Segmented<InspectorTab> value={tab} onChange={setTab}
        options={[{ value: 'style', label: 'Stil' }, { value: 'paper', label: fastener ? 'Tutturucu' : 'Kağıt' }, { value: 'play', label: 'Etkileşim' }]} />
      {tab === 'style' && (
        <>
          {l.kind === 'text' && <TextProps l={l} live={live as (p: Partial<TextLayer>) => void} />}
          {l.kind === 'shape' && <ShapeProps l={l} live={live as (p: Partial<ShapeLayer>) => void} />}
          {l.kind === 'image' && !fastener && (
            <Section title="Fotoğraf görünümü">
              <div className="look-grid">
                {(['none', 'vintage', 'faded', 'bw', 'warm', 'cool', 'film', 'dreamy'] as PhotoFilter[]).map((f) => (
                  <button key={f} className={`look-chip ${(l.filter ?? 'none') === f ? 'on' : ''}`} onClick={() => up({ filter: f } as Partial<ImageLayer>)}>
                    {PHOTO_FILTER_TR[f]}
                  </button>
                ))}
              </div>
              <div className="look-grid">
                {(['none', 'polaroid', 'instax', 'film', 'border'] as PhotoFrame[]).map((f) => (
                  <button key={f} className={`look-chip ${(l.frame ?? 'none') === f ? 'on' : ''}`} onClick={() => {
                    const cur = l.frame ?? 'none';
                    // a polaroid is taller than the photo: grow the box once when framing
                    const grow = cur === 'none' && (f === 'polaroid' || f === 'instax') ? 1.16 : cur !== 'none' && f === 'none' && (cur === 'polaroid' || cur === 'instax') ? 1 / 1.16 : 1;
                    up({ frame: f, h: l.h * grow } as Partial<ImageLayer>);
                  }}>
                    {PHOTO_FRAME_TR[f]}
                  </button>
                ))}
              </div>
            </Section>
          )}
          {l.kind === 'image' && !fastener && (
            <Section title="Pul">
              <button className="btn" onClick={() => useStore.setState({ punch: { assetId: l.assetId, replace: l.id } })}>📮 Pul zımbasına koy</button>
            </Section>
          )}
          {l.kind === 'image' && !fastener && (
            <Section title="Sticker">
              <button className="btn primary" onClick={() => void cutOutLayer(l)}>✂︎ Arka planı sil</button>
              <div className="row gap">
                <button className="btn" onClick={() => void cutOutLayer(l, DEFAULT_STICKER)}>Kes + sticker kenarı</button>
                <button className="btn subtle" onClick={() => void stickerizeLayer(l, DEFAULT_STICKER)}>Yalnızca kenar</button>
              </div>
              <p className="hint">Tablette internetsiz çalışır. Oturumun ilk kesimi modeli yüklerken birkaç saniye sürer.</p>
              <Slider
                label="Hızlı kenar (canlı)" value={l.outline?.width ?? 0} min={0} max={24}
                onChange={(v) => live({ outline: { width: v, color: l.outline?.color ?? '#ffffff' } } as Partial<Layer>)}
              />
              {(l.outline?.width ?? 0) > 0 && (
                <ColorField
                  label="Kenar rengi" value={l.outline?.color ?? '#ffffff'}
                  onChange={(c) => up({ outline: { width: l.outline?.width ?? 6, color: c } } as Partial<Layer>)}
                />
              )}
            </Section>
          )}
          {l.kind === 'module' && l.moduleId === 'magicbox' && <MagicBoxProps l={l} />}
          {l.kind === 'module' && <MechanismProps l={l} />}
          {l.kind === 'model' && <ModelProps l={l} />}
          <ConvertTo3DSection l={l} />
          <Section title="Görünüm">
            <Slider label="Saydamlık" value={l.opacity} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => live({ opacity: v })} />
            <Select label="Karışım" value={l.blend} options={BLENDS.map((b) => ({ value: b, label: BLEND_TR[b] }))} onChange={(v) => up({ blend: v })} />
            <Select
              label="Kesim şekli" value={l.mask ?? 'none'} options={MASKS.map((m) => ({ value: m, label: MASK_TR[m] }))}
              onChange={(v) => up({ mask: v, maskSeed: l.maskSeed ?? newSeed() })}
            />
            {l.mask === 'torn' && <button className="btn subtle" onClick={() => up({ maskSeed: newSeed() })}>Başka türlü yırt</button>}
          </Section>
          <Section title="Konum">
            <Slider label="Döndür" value={Math.round(l.t.rotation)} min={-180} max={180} onChange={(v) => live({ t: { ...l.t, rotation: v } })} format={(v) => `${v}°`} />
            <Slider label="Boyut" value={l.t.scale} min={0.05} max={5} step={0.01} onChange={(v) => live({ t: { ...l.t, scale: v } })} format={(v) => `${Math.round(v * 100)}%`} />
            <div className="row gap">
              <button className="btn subtle" onClick={() => up({ t: { ...l.t, flipX: !l.t.flipX } })}>Aynala</button>
              <button className="btn subtle" onClick={() => {
                const j = useStore.getState().journal!;
                const [cx, cy] = dropPoint(j);
                up({ t: { ...l.t, x: cx, y: cy } });
              }}>Sayfada ortala</button>
            </div>
            <label className="field">
              <span className="field-label">Ad</span>
              <input value={l.name} onFocus={() => useStore.getState().checkpoint()} onChange={(e) => live({ name: e.target.value })} />
            </label>
          </Section>
        </>
      )}
      {tab === 'paper' && (
        <>
          {fastener ? <FastenerSection l={l} /> : (
            <>
              <MaterialSection l={l} />
              <CutSection l={l} />
              {l.kind !== 'ink' && <WindowsSection l={l} />}
            </>
          )}
        </>
      )}
      {tab === 'play' && <InteractionsSection layer={l} />}
    </Sheet>
  );
}
