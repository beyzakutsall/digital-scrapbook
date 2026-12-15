import type { ReactNode } from 'react';
import { useStore } from '../state/store';

/** Range slider that records one undo step per drag, not per pixel. */
export function Slider(props: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; format?: (v: number) => string;
}) {
  const { label, value, min, max, step = 1, onChange, format } = props;
  return (
    <label className="field slider">
      <span className="field-label">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onPointerDown={() => useStore.getState().checkpoint()}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="field-value">{format ? format(value) : Math.round(value * 100) / 100}</span>
    </label>
  );
}

export function Select<T extends string>(props: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <label className="field">
      <span className="field-label">{props.label}</span>
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {props.options.map((o) => (
        <button key={o.value} className={o.value === props.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside className="sheet">
      <header>
        <h3>{title}</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>
      <div className="sheet-body">{children}</div>
    </aside>
  );
}
