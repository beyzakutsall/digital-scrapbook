import { useState } from 'react';
import { useStore } from '../state/store';
import type { BehaviorSpec, Layer } from '../model/types';
import { listBehaviors, getBehavior, type ParamSpec } from '../engine';
import { uid } from '../model/factory';
import { assetsRepo } from '../storage/repo';
import { pickFiles } from '../lib/assets';
import { bumpAssets } from '../lib/assetOps';
import { Section } from '../ui/controls';
import { Icon } from '../ui/Icon';

function channelsOnPage(): string[] {
  const p = useStore.getState().page();
  const out = new Set<string>(['pull']);
  const walk = (ls: Layer[]) => ls.forEach((l) => {
    l.behaviors?.forEach((b) => typeof b.params.channel === 'string' && b.params.channel && out.add(b.params.channel));
    if (l.kind === 'group') walk(l.children);
  });
  if (p) walk(p.layers);
  return [...out];
}

function Recorder({ onDone }: { onDone: (assetId: string) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const id = uid();
        await assetsRepo.put({ id, name: `Voice memo ${new Date().toLocaleString()}`, mime: blob.type, kind: 'audio', createdAt: Date.now() }, blob);
        bumpAssets();
        onDone(id);
      };
      mr.start();
      setRec(mr);
    } catch {
      useStore.getState().notify('Microphone not available — allow it in Android settings');
    }
  };
  return rec ? (
    <button className="btn primary" onClick={() => { rec.stop(); setRec(null); }}>■ Stop recording</button>
  ) : (
    <button className="btn" onClick={() => void start()}>● Record voice memo</button>
  );
}

function ParamField({ layer, spec, p }: { layer: Layer; spec: BehaviorSpec; p: ParamSpec }) {
  const def = getBehavior(spec.type)!;
  const value = spec.params[p.key] ?? def.defaults[p.key];
  const set = (v: unknown, snapshot = true) =>
    useStore.getState().updateLayer(layer.id, (l) => {
      const b = l.behaviors?.find((x) => x.id === spec.id);
      if (b) b.params = { ...b.params, [p.key]: v };
    }, snapshot);

  switch (p.kind) {
    case 'number':
      return (
        <label className="field slider">
          <span className="field-label">{p.label}</span>
          <input type="range" min={p.min ?? 0} max={p.max ?? 100} step={p.step ?? 1} value={Number(value)}
            onPointerDown={() => useStore.getState().checkpoint()} onChange={(e) => set(Number(e.target.value), false)} />
          <span className="field-value">{Math.round(Number(value) * 100) / 100}</span>
        </label>
      );
    case 'bool':
      return (
        <label className="field check">
          <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} />
          <span>{p.label}</span>
        </label>
      );
    case 'select':
      return (
        <label className="field">
          <span className="field-label">{p.label}</span>
          <select value={String(value)} onChange={(e) => set(e.target.value)}>
            {p.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      );
    case 'channel': {
      const listId = `ch-${spec.id}`;
      return (
        <label className="field">
          <span className="field-label">{p.label}</span>
          <input list={listId} value={String(value ?? '')} placeholder="e.g. tree" onChange={(e) => set(e.target.value.trim(), false)}
            onFocus={() => useStore.getState().checkpoint()} />
          <datalist id={listId}>{channelsOnPage().map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      );
    }
    case 'color':
      return (
        <label className="field">
          <span className="field-label">{p.label}</span>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : '#f3e9d7'} onChange={(e) => set(e.target.value)} />
        </label>
      );
    case 'path': {
      const pts = (value as [number, number][]) ?? [];
      return (
        <div className="field">
          <span className="field-label">{p.label}: {pts.length ? `${pts.length} points` : 'not drawn yet'}</span>
          <div className="row gap">
            <button className="btn" onClick={() => {
              useStore.setState({
                pathEdit: { layerId: layer.id, behaviorId: spec.id, points: [[layer.t.x, layer.t.y]] },
                panel: 'none',
              });
              useStore.getState().notify('Tap points along the route, then Done');
            }}>✎ Draw path</button>
            {pts.length > 0 && <button className="btn subtle" onClick={() => set([])}>Clear</button>}
          </div>
        </div>
      );
    }
    case 'audio':
      return (
        <div className="field">
          <span className="field-label">{p.label}: {value ? 'attached ✓' : 'none yet'}</span>
          <div className="row gap wrap">
            <Recorder onDone={(id) => set(id)} />
            <button className="btn subtle" onClick={async () => {
              const [f] = await pickFiles('audio/*', false);
              if (!f) return;
              const id = uid();
              await assetsRepo.put({ id, name: f.name, mime: f.type || 'audio/mpeg', kind: 'audio', createdAt: Date.now() }, f);
              set(id);
            }}>Import music</button>
          </div>
        </div>
      );
    default:
      return null;
  }
}

/** "Interactive" part of the inspector: attach / tune / remove behaviours. */
export function InteractionsSection({ layer }: { layer: Layer }) {
  const [adding, setAdding] = useState('');
  const list = layer.behaviors ?? [];
  const s = useStore.getState();
  return (
    <Section title="Interactive">
      {list.length === 0 && <p className="hint">Make this layer do something in reading mode.</p>}
      {list.map((b) => {
        const def = getBehavior(b.type);
        if (!def) return null;
        return (
          <div key={b.id} className="behavior-card">
            <div className="row gap">
              <span className="beh-icon">{def.icon}</span>
              <strong>{def.label}</strong>
              <span className="spacer" />
              <button className="icon-btn tiny" title="Remove" onClick={() => s.updateLayer(layer.id, (l) => {
                l.behaviors = (l.behaviors ?? []).filter((x) => x.id !== b.id);
              })}><Icon name="trash" size={16} /></button>
            </div>
            <p className="hint">{def.description}</p>
            {def.params.map((p) => <ParamField key={p.key} layer={layer} spec={b} p={p} />)}
          </div>
        );
      })}
      <div className="row gap">
        <select value={adding} onChange={(e) => setAdding(e.target.value)}>
          <option value="">+ Add interaction…</option>
          {listBehaviors().map((d) => <option key={d.type} value={d.type}>{d.icon} {d.label}</option>)}
        </select>
        <button className="btn" disabled={!adding} onClick={() => {
          const def = getBehavior(adding)!;
          s.updateLayer(layer.id, (l) => {
            l.behaviors = [...(l.behaviors ?? []), { id: uid(), type: adding, params: structuredClone(def.defaults) }];
          });
          setAdding('');
        }}>Add</button>
      </div>
      {list.length > 0 && (
        <button className="btn subtle" onClick={() => s.setMode('play')}><Icon name="play" size={16} /> Try it in reading mode</button>
      )}
    </Section>
  );
}
