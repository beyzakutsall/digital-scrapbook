import { useState } from 'react';
import { useStore } from '../state/store';
import { BUILTIN_PALETTES } from '../model/factory';
import { Icon } from '../ui/Icon';

interface Props {
  label: string;
  value: string;
  onChange: (c: string) => void;
  allowTransparent?: boolean;
}

/** Colour control: palette swatches, recents, full picker and the eyedropper. */
export function ColorField({ label, value, onChange, allowTransparent }: Props) {
  const palettes = useStore((s) => s.palettes);
  const recent = useStore((s) => s.settings.recentColors);
  const [open, setOpen] = useState(false);
  const [paletteId, setPaletteId] = useState<string>(() => palettes[0]?.id ?? BUILTIN_PALETTES[0].id);
  const all = [...palettes, ...BUILTIN_PALETTES];
  const pal = all.find((p) => p.id === paletteId) ?? all[0];

  const pick = (c: string) => {
    onChange(c);
    if (c !== 'transparent') useStore.getState().setActiveColor(c);
  };

  const hexValue = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';

  return (
    <div className="field color-field">
      <button className="color-row" onClick={() => setOpen((o) => !o)}>
        <span className="field-label">{label}</span>
        <span className="swatch big" style={{ background: value }} data-transparent={value === 'transparent' || undefined} />
      </button>
      {open && (
        <div className="color-pop">
          <div className="row gap">
            <select value={pal.id} onChange={(e) => setPaletteId(e.target.value)}>
              {all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button
              className="icon-btn" title="Renk damlalığı"
              onClick={() => {
                useStore.getState().startEyedrop((c) => pick(c));
                useStore.getState().notify('Renk almak için sayfada bir yere dokun');
              }}
            ><Icon name="dropper" /></button>
            <label className="icon-btn native-color" title="Herhangi bir renk">
              <Icon name="palette" />
              <input type="color" value={hexValue} onChange={(e) => pick(e.target.value)} />
            </label>
          </div>
          <div className="swatches">
            {allowTransparent && (
              <button className="swatch" data-transparent onClick={() => pick('transparent')} title="Yok" />
            )}
            {pal.colors.map((c) => (
              <button key={c} className={`swatch ${c === value ? 'on' : ''}`} style={{ background: c }} onClick={() => pick(c)} />
            ))}
          </div>
          {recent.length > 0 && (
            <>
              <div className="mini-label">Son kullanılanlar</div>
              <div className="swatches">
                {recent.map((c) => (
                  <button key={c} className={`swatch ${c === value ? 'on' : ''}`} style={{ background: c }} onClick={() => pick(c)} />
                ))}
              </div>
            </>
          )}
          <input className="hex-input" value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
        </div>
      )}
    </div>
  );
}
