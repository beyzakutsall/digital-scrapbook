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

const BLENDS: BlendMode[] = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-burn', 'color-dodge',
  'soft-light', 'hard-light', 'difference', 'luminosity', 'color', 'hue', 'saturation',
];
const MASKS: MaskShape[] = ['none', 'circle', 'rounded', 'heart', 'star', 'scallop', 'torn', 'stamp'];

const CATS: { cat: FontCat | 'yours'; label: string }[] = [
  { cat: 'hand', label: 'Handwriting' }, { cat: 'script', label: 'Script' }, { cat: 'display', label: 'Display' },
  { cat: 'serif', label: 'Serif' }, { cat: 'type', label: 'Typewriter' }, { cat: 'sans', label: 'Sans' }, { cat: 'yours', label: 'Yours' },
];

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
            <small>{f.label}{f.tr === false ? ' · no ğ/ş' : ''}</small>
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
    <Section title="Magic box">
      <label className="field"><span className="field-label">Name</span>
        <input value={String(l.config.title ?? '')} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <p className="hint">Ask Claude for any interaction: copy the prompt, add what you want at the end, then paste Claude’s code here. It runs sealed off from the rest of the app.</p>
      <button className="btn subtle" onClick={async () => {
        try { await navigator.clipboard.writeText(CLAUDE_PROMPT); s.notify('Prompt copied — paste it into a chat with Claude'); } catch { s.notify('Could not copy'); }
      }}>Copy a prompt for Claude</button>
      <textarea className="code-edit" rows={10} spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="<canvas>…</canvas><script>…</script>" />
      <div className="row gap">
        <button className="btn subtle" onClick={async () => { try { setCode(await navigator.clipboard.readText()); } catch { s.notify('Long-press the box → Paste'); } }}>Paste</button>
        <button className="btn primary" onClick={() => { set({ code, state: {} }); s.notify('Magic box updated ✦'); }}>Run this code</button>
      </div>
      <label className="check"><input type="checkbox" checked={l.config.light === true} onChange={(e) => set({ light: e.target.checked })} /> Glows in the dark (lights-off reading)</label>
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
    <Section title="Text">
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
      >+ Add my own font file</button>
      <ColorField label="Colour" value={l.color} onChange={(c) => useStore.getState().updateLayer(l.id, { color: c })} />
      <Slider label="Size" value={l.size} min={12} max={300} onChange={(v) => live({ size: v })} />
      <Slider label="Weight" value={l.weight} min={300} max={900} step={100} onChange={(v) => live({ weight: v })} />
      <Slider label="Curve" value={l.curve} min={-100} max={100} onChange={(v) => live({ curve: v })} />
      <Slider label="Letter spacing" value={l.letterSpacing} min={-5} max={40} onChange={(v) => live({ letterSpacing: v })} />
      <Slider label="Line height" value={l.lineHeight} min={0.7} max={2.5} step={0.05} onChange={(v) => live({ lineHeight: v })} />
      <Segmented
        value={l.align}
        options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]}
        onChange={(v) => useStore.getState().updateLayer(l.id, { align: v })}
      />
      <ColorField
        label="Label background" value={l.background ?? 'transparent'} allowTransparent
        onChange={(c) => useStore.getState().updateLayer(l.id, { background: c === 'transparent' ? undefined : c })}
      />
    </Section>
  );
}

function ShapeProps({ l, live }: { l: ShapeLayer; live: (p: Partial<ShapeLayer>) => void }) {
  const up = (p: Partial<ShapeLayer>) => useStore.getState().updateLayer(l.id, p);
  return (
    <Section title="Shape">
      <ColorField label="Fill" value={l.fill} onChange={(c) => up({ fill: c })} />
      <Select
        label="Pattern" value={l.pattern ?? 'none'}
        options={['none', 'stripes', 'dots', 'grid', 'gingham'].map((v) => ({ value: v as NonNullable<ShapeLayer['pattern']>, label: v }))}
        onChange={(v) => up({ pattern: v })}
      />
      {l.pattern && l.pattern !== 'none' && (
        <ColorField label="Pattern colour" value={l.patternColor ?? '#ffffff'} onChange={(c) => up({ patternColor: c })} />
      )}
      <ColorField label="Outline" value={l.stroke} allowTransparent onChange={(c) => up({ stroke: c, strokeWidth: l.strokeWidth || 4 })} />
      <Slider label="Outline width" value={l.strokeWidth} min={0} max={30} onChange={(v) => live({ strokeWidth: v })} />
      {l.shape === 'rect' && <Slider label="Corner radius" value={l.radius} min={0} max={200} onChange={(v) => live({ radius: v })} />}
      {(l.shape === 'tape' || l.shape === 'blob') && (
        <button className="btn subtle" onClick={() => up({ seed: newSeed() })}>Re-tear / reshape</button>
      )}
    </Section>
  );
}

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const journal = useStore((s) => s.journal);
  const l = journal ? useStore.getState().findLayer(selection[0] ?? '') : null;
  const close = () => useStore.getState().setPanel('inspector');
  if (!l) {
    return <Sheet title="Inspector" onClose={close}><p className="muted">Select something on the page to edit it.</p></Sheet>;
  }
  const live = (p: Partial<Layer>) => useStore.getState().updateLayer(l.id, p, false);
  const up = (p: Partial<Layer>) => useStore.getState().updateLayer(l.id, p);

  return (
    <Sheet title={l.name} onClose={close}>
      {l.kind === 'text' && <TextProps l={l} live={live as (p: Partial<TextLayer>) => void} />}
      {l.kind === 'shape' && <ShapeProps l={l} live={live as (p: Partial<ShapeLayer>) => void} />}
      {l.kind === 'image' && (
        <Section title="Photo look">
          <div className="look-grid">
            {(['none', 'vintage', 'faded', 'bw', 'warm', 'cool', 'film', 'dreamy'] as PhotoFilter[]).map((f) => (
              <button key={f} className={`look-chip ${(l.filter ?? 'none') === f ? 'on' : ''}`} onClick={() => up({ filter: f } as Partial<ImageLayer>)}>
                {f === 'none' ? 'Original' : f === 'bw' ? 'B & W' : f[0].toUpperCase() + f.slice(1)}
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
                {f === 'none' ? 'No frame' : f === 'border' ? 'White border' : f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </Section>
      )}
      {l.kind === 'image' && (
        <Section title="Sticker">
          <button className="btn primary" onClick={() => void cutOutLayer(l)}>✂︎ Remove background</button>
          <div className="row gap">
            <button className="btn" onClick={() => void cutOutLayer(l, DEFAULT_STICKER)}>Cut out + sticker border</button>
            <button className="btn subtle" onClick={() => void stickerizeLayer(l, DEFAULT_STICKER)}>Border only</button>
          </div>
          <p className="hint">Works offline on the tablet. The first cut-out of a session takes a few seconds to load the model.</p>
          <div className="row gap">
            <button className="btn" onClick={() => useStore.setState({ scissors: { layerId: l.id, mode: 'cut', blade: 'straight' }, panel: 'none' })}>✂︎ Scissors</button>
            <button className="btn" onClick={() => useStore.setState({ scissors: { layerId: l.id, mode: 'tear', blade: 'straight' }, panel: 'none' })}>Tear in two</button>
          </div>
          <Slider
            label="Quick outline (live)" value={l.outline?.width ?? 0} min={0} max={24}
            onChange={(v) => live({ outline: { width: v, color: l.outline?.color ?? '#ffffff' } } as Partial<Layer>)}
          />
          {(l.outline?.width ?? 0) > 0 && (
            <ColorField
              label="Border colour" value={l.outline?.color ?? '#ffffff'}
              onChange={(c) => up({ outline: { width: l.outline?.width ?? 6, color: c } } as Partial<Layer>)}
            />
          )}
        </Section>
      )}
      {l.kind === 'module' && l.moduleId === 'magicbox' && <MagicBoxProps l={l} />}
      <InteractionsSection layer={l} />
      <Section title="Look">
        <Slider label="Opacity" value={l.opacity} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => live({ opacity: v })} />
        <Select label="Blend" value={l.blend} options={BLENDS.map((b) => ({ value: b, label: b }))} onChange={(v) => up({ blend: v })} />
        <Select
          label="Cut-out shape" value={l.mask ?? 'none'} options={MASKS.map((m) => ({ value: m, label: m }))}
          onChange={(v) => up({ mask: v, maskSeed: l.maskSeed ?? newSeed() })}
        />
        {l.mask === 'torn' && <button className="btn subtle" onClick={() => up({ maskSeed: newSeed() })}>Tear differently</button>}
      </Section>
      <Section title="Shadow">
        <Slider
          label="Lift" value={l.shadow ? l.shadow.blur : 0} min={0} max={60}
          onChange={(v) => live({
            shadow: v === 0 ? undefined : { x: v * 0.25, y: v * 0.45, blur: v, color: l.shadow?.color ?? 'rgba(40,25,10,0.35)' },
          })}
        />
      </Section>
      <Section title="Position">
        <Slider label="Rotation" value={Math.round(l.t.rotation)} min={-180} max={180} onChange={(v) => live({ t: { ...l.t, rotation: v } })} format={(v) => `${v}°`} />
        <Slider label="Scale" value={l.t.scale} min={0.05} max={5} step={0.01} onChange={(v) => live({ t: { ...l.t, scale: v } })} format={(v) => `${Math.round(v * 100)}%`} />
        <div className="row gap">
          <button className="btn subtle" onClick={() => up({ t: { ...l.t, flipX: !l.t.flipX } })}>Flip</button>
          <button className="btn subtle" onClick={() => {
            const j = useStore.getState().journal!;
            const [cx, cy] = dropPoint(j);
            up({ t: { ...l.t, x: cx, y: cy } });
          }}>Centre on page</button>
        </div>
        <label className="field">
          <span className="field-label">Name</span>
          <input value={l.name} onFocus={() => useStore.getState().checkpoint()} onChange={(e) => live({ name: e.target.value })} />
        </label>
      </Section>
    </Sheet>
  );
}
