import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { Section, Segmented, Sheet, Slider } from '../ui/controls';
import { applyNow, checkForUpdate, currentBuild, getUpdateState, nativeInfo, onUpdateState, resetToApk, type UpdateState } from '../update/ota';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

function UpdatesSection() {
  const [st, setSt] = useState<UpdateState>(getUpdateState());
  const [native, setNative] = useState('…');
  const autoUpdate = useStore((s) => s.settings.autoUpdate);
  useEffect(() => {
    void nativeInfo().then((n) => setNative(n.version));
    return onUpdateState(setSt);
  }, []);
  const s = useStore.getState();
  return (
    <Section title="Updates">
      <p className="hint">
        App build <b>#{currentBuild() || 'dev'}</b> · installed APK <b>{native}</b>. New versions arrive over the internet — no APK needed.
      </p>
      {st.kind === 'checking' && <p className="muted">Checking…</p>}
      {st.kind === 'current' && <p className="muted">You have the newest version.</p>}
      {st.kind === 'downloading' && <p className="muted">Downloading #{st.manifest.build}… {st.pct}%</p>}
      {st.kind === 'ready' && (
        <div className="update-ready">
          <div><b>Version #{st.manifest.build} is ready.</b><br /><small>{st.manifest.notes}</small></div>
          <button className="btn primary" onClick={() => void applyNow()}>Restart now</button>
        </div>
      )}
      {st.kind === 'needs-apk' && (
        <p className="warn">Version #{st.manifest.build} needs a newer APK. Download it from the GitHub “latest” release and install it over this one.</p>
      )}
      {st.kind === 'error' && <p className="warn">Couldn’t check: {st.message}</p>}
      <div className="row gap wrap">
        <button className="btn" onClick={() => void checkForUpdate(true)}>Check now</button>
        <button className="btn subtle" onClick={() => { if (confirm('Go back to the version inside the APK?')) void resetToApk(); }}>Use APK version</button>
      </div>
      <label className="field check">
        <input type="checkbox" checked={autoUpdate} onChange={(e) => s.updateSettings({ autoUpdate: e.target.checked })} />
        <span>Download updates automatically</span>
      </label>
    </Section>
  );
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const s = useStore.getState();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <Sheet title="Settings" onClose={onClose}>
          <Section title="Sound">
            <label className="field check">
              <input type="checkbox" checked={settings.sound} onChange={(e) => {
                s.updateSettings({ sound: e.target.checked });
                if (e.target.checked) setTimeout(() => play('snip'), 50);
              }} />
              <span>Sound effects (scissors, paper, tape, page turns)</span>
            </label>
            {settings.sound && (
              <>
                <Slider label="Volume" value={settings.soundVolume} min={0} max={1} step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => s.updateSettings({ soundVolume: v })} />
                <div className="row gap wrap">
                  {(['snip', 'tear', 'tape', 'page', 'stamp', 'sparkle'] as const).map((x) => (
                    <button key={x} className="chip" onClick={() => play(x)}>{x}</button>
                  ))}
                </div>
              </>
            )}
          </Section>
          <Section title="Touch">
            <label className="field check">
              <input type="checkbox" checked={settings.haptics} onChange={(e) => {
                s.updateSettings({ haptics: e.target.checked });
                if (e.target.checked) haptic('medium');
              }} />
              <span>Vibration feedback</span>
            </label>
            <label className="field check">
              <input type="checkbox" checked={settings.stylusOnly} onChange={(e) => s.updateSettings({ stylusOnly: e.target.checked })} />
              <span>Pen mode: S Pen edits and draws, fingers only move and zoom</span>
            </label>
          </Section>
          <Section title="Performance">
            <Segmented
              value={settings.quality}
              options={[{ value: 'high', label: 'Best looking' }, { value: 'balanced', label: 'Balanced' }, { value: 'battery', label: 'Save battery' }]}
              onChange={(v) => s.updateSettings({ quality: v })}
            />
          </Section>
          <UpdatesSection />
        </Sheet>
      </div>
    </div>
  );
}
