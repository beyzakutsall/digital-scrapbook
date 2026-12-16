// The pen tray: pick a pen (each button shows a real sample of its ink), a colour or a
// rainbow, the width and the opacity. The S Pen's side button erases while held.

import { useEffect, useRef } from 'react';
import { useStore } from '../state/store';
import type { PenType, RainbowMode, Stroke } from '../model/types';
import { INK_COLOURS, PENS, penDef } from '../ink/pens';
import { drawStroke } from '../ink/draw';
import { Icon } from '../ui/Icon';
import { haptic } from '../fx/haptics';

const RAINBOWS: { mode: RainbowMode; label: string }[] = [
  { mode: 'length', label: 'Gökkuşağı' },
  { mode: 'bands', label: 'Şerit' },
  { mode: 'palette', label: 'Palet' },
  { mode: 'live', label: 'Işıltı' },
];

function samplePts(w: number, h: number) {
  const pts: number[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    pts.push(6 + t * (w - 12), h / 2 + Math.sin(t * Math.PI * 2.2) * h * 0.22, 0.35 + 0.6 * Math.sin(t * Math.PI));
  }
  return pts;
}

function PenSample({ pen, color, rainbow, palette }: { pen: PenType; color: string; rainbow: RainbowMode | null; palette: string[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!;
    const dpr = window.devicePixelRatio || 1;
    const W = 76, H = 34;
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const d = penDef(pen);
    const s: Stroke = {
      id: `sample-${pen}-${color}-${rainbow}`, pen, color: pen === 'metallic' && color === '#2b2b2b' ? '#c9a24a' : color,
      size: Math.min(d.size, 12) * (pen === 'highlighter' || pen === 'spray' || pen === 'watercolor' ? 0.8 : 1),
      opacity: d.opacity, pts: samplePts(W, H), seed: 7, rainbow: rainbow ?? undefined, palette, hue: 0,
    };
    drawStroke(g, s, 0, true);
  }, [pen, color, rainbow, palette]);
  return <canvas ref={cv} style={{ width: 76, height: 34 }} />;
}

export function PenTray() {
  const pen = useStore((s) => s.settings.pen);
  const tool = useStore((s) => s.tool);
  const palettes = useStore((s) => s.palettes);
  const s = useStore.getState();
  const palette = palettes[0]?.colors.slice(0, 6) ?? INK_COLOURS.slice(3, 9);
  const set = (p: Partial<typeof pen>) => s.updateSettings({ pen: { ...s.settings.pen, ...p } });

  const choosePen = (id: PenType) => {
    const d = penDef(id);
    const sizes = { ...pen.sizes, [pen.type]: pen.size };
    set({ type: id, size: sizes[id] ?? d.size, opacity: d.opacity, sizes });
    if (tool !== 'draw') s.setTool('draw');
    haptic('tick');
  };
  const d = penDef(pen.type);
  const nextRainbow = () => {
    const i = RAINBOWS.findIndex((r) => r.mode === pen.rainbow);
    set({ rainbow: RAINBOWS[(i + 1) % RAINBOWS.length].mode });
  };

  return (
    <div className="pen-tray" onPointerDown={(e) => e.stopPropagation()}>
      <div className="pen-row">
        {PENS.map((p) => (
          <button key={p.id} className={`pen-btn ${pen.type === p.id && tool === 'draw' ? 'on' : ''}`} onClick={() => choosePen(p.id)}>
            <PenSample pen={p.id} color={pen.color} rainbow={pen.rainbow} palette={palette} />
            <small>{p.label}</small>
          </button>
        ))}
      </div>
      <div className="pen-row2">
        <div className="ink-colours">
          <button
            className={`ink-swatch rainbow ${pen.rainbow ? 'on' : ''}`}
            title="Gökkuşağı: yazdıkça renk değişir (diğer türler için yine dokun)"
            onClick={() => (pen.rainbow ? nextRainbow() : set({ rainbow: 'length' }))}
          />
          {pen.rainbow && <span className="rainbow-kind">{RAINBOWS.find((r) => r.mode === pen.rainbow)?.label}</span>}
          {INK_COLOURS.map((c) => (
            <button key={c} className={`ink-swatch ${!pen.rainbow && pen.color === c ? 'on' : ''}`} style={{ background: c }}
              onClick={() => set({ color: c, rainbow: null })} aria-label={c} />
          ))}
          <label className="ink-swatch custom" title="Herhangi bir renk">
            <input type="color" value={pen.color} onChange={(e) => set({ color: e.target.value, rainbow: null })} />
          </label>
        </div>
        <label className="pen-slider">
          <span>Kalınlık</span>
          <input type="range" min={d.min} max={d.max} step={0.5} value={pen.size} onChange={(e) => set({ size: Number(e.target.value) })} />
        </label>
        <label className="pen-slider">
          <span>Mürekkep</span>
          <input type="range" min={0.1} max={1} step={0.01} value={pen.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} />
        </label>
        <button className={`icon-btn ${tool === 'erase' ? 'on' : ''}`} title="Silgi (ya da S Pen düğmesini basılı tut)"
          onClick={() => s.setTool(tool === 'erase' ? 'draw' : 'erase')}><Icon name="eraser" /></button>
        <button className="btn primary" onClick={() => s.setTool('select')}>Bitti</button>
      </div>
    </div>
  );
}
