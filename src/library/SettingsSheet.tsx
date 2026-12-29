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
    <Section title="Güncellemeler">
      <p className="hint">
        Uygulama sürümü <b>#{currentBuild() || 'dev'}</b> · kurulu APK <b>{native}</b>. Yeni sürümler internetten gelir, APK gerekmez.
      </p>
      {st.kind === 'checking' && <p className="muted">Bakılıyor…</p>}
      {st.kind === 'current' && <p className="muted">En yeni sürüm sende.</p>}
      {st.kind === 'downloading' && <p className="muted">#{st.manifest.build} indiriliyor… %{st.pct}</p>}
      {st.kind === 'ready' && (
        <div className="update-ready">
          <div><b>#{st.manifest.build} sürümü hazır.</b><br /><small>{st.manifest.notes}</small></div>
          <button className="btn primary" onClick={() => void applyNow()}>Şimdi yeniden başlat</button>
        </div>
      )}
      {st.kind === 'needs-apk' && (
        <p className="warn">#{st.manifest.build} sürümü daha yeni bir APK istiyor. GitHub’daki “latest” sürümünden indirip bunun üstüne kur.</p>
      )}
      {st.kind === 'error' && <p className="warn">Bakılamadı: {st.message}</p>}
      <div className="row gap wrap">
        <button className="btn" onClick={() => void checkForUpdate(true)}>Şimdi bak</button>
        <button className="btn subtle" onClick={() => { if (confirm('APK içindeki sürüme dönülsün mü?')) void resetToApk(); }}>APK sürümünü kullan</button>
      </div>
      <label className="field check">
        <input type="checkbox" checked={autoUpdate} onChange={(e) => s.updateSettings({ autoUpdate: e.target.checked })} />
        <span>Güncellemeleri otomatik indir</span>
      </label>
    </Section>
  );
}

const SFX_TR = { snip: 'makas', tear: 'yırtık', tape: 'bant', page: 'sayfa', stamp: 'damga', sparkle: 'ışıltı' } as const;

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const s = useStore.getState();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <Sheet title="Ayarlar" onClose={onClose}>
          <Section title="Ses">
            <label className="field check">
              <input type="checkbox" checked={settings.sound} onChange={(e) => {
                s.updateSettings({ sound: e.target.checked });
                if (e.target.checked) setTimeout(() => play('snip'), 50);
              }} />
              <span>Ses efektleri (makas, kağıt, bant, sayfa çevirme)</span>
            </label>
            {settings.sound && (
              <>
                <Slider label="Ses düzeyi" value={settings.soundVolume} min={0} max={1} step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => s.updateSettings({ soundVolume: v })} />
                <div className="row gap wrap">
                  {(Object.keys(SFX_TR) as (keyof typeof SFX_TR)[]).map((x) => (
                    <button key={x} className="chip" onClick={() => play(x)}>{SFX_TR[x]}</button>
                  ))}
                </div>
              </>
            )}
          </Section>
          <Section title="Dokunma">
            <label className="field check">
              <input type="checkbox" checked={settings.haptics} onChange={(e) => {
                s.updateSettings({ haptics: e.target.checked });
                if (e.target.checked) haptic('medium');
              }} />
              <span>Titreşimli geri bildirim</span>
            </label>
            <label className="field check">
              <input type="checkbox" checked={settings.stylusOnly} onChange={(e) => s.updateSettings({ stylusOnly: e.target.checked })} />
              <span>Kalem modu: S Pen düzenler ve çizer, parmaklar yalnızca kaydırır ve yakınlaştırır</span>
            </label>
          </Section>
          <Section title="Performans">
            <Segmented
              value={settings.quality}
              options={[{ value: 'high', label: 'En güzel' }, { value: 'balanced', label: 'Dengeli' }, { value: 'battery', label: 'Pil tasarrufu' }]}
              onChange={(v) => s.updateSettings({ quality: v })}
            />
            <label className="field check">
              <input type="checkbox" checked={settings.devStats} onChange={(e) => s.updateSettings({ devStats: e.target.checked })} />
              <span>Geliştirici sayacı: okurken kare hızı ve doku belleği</span>
            </label>
          </Section>
          <Section title="Pinterest">
            <span className="field-label">Gelen pinler</span>
            <Segmented
              value={settings.pinStickers}
              options={[{ value: 'off', label: 'Olduğu gibi' }, { value: 'cut', label: 'Arka planı sil' }, { value: 'sticker', label: 'Sticker kenarı da' }]}
              onChange={(v) => s.updateSettings({ pinStickers: v })}
            />
            <label className="field check">
              <input type="checkbox" checked={settings.pinSplit} onChange={(e) => s.updateSettings({ pinSplit: e.target.checked })} />
              <span>Çok parçalı pinleri (eleman sayfaları) tek tek stickerlara ayır</span>
            </label>
            <p className="hint">Paylaş → Scrapbook ile ya da bağlantıyla gelen pin envantere olduğu gibi girer; stickerlar Stickerlar klasörüne eklenir. Her şey tablette kalır.</p>
          </Section>
          <Section title="3D modeller">
            <label className="field">
              <span>Poly Pizza API anahtarı</span>
              <input type="password" autoComplete="off" spellCheck={false} value={settings.polyPizzaKey}
                placeholder="poly.pizza → Settings → API'den ücretsiz alınır"
                onChange={(e) => s.updateSettings({ polyPizzaKey: e.target.value.trim() })} />
            </label>
            <p className="hint">Anahtar yalnızca bu tablette saklanır. Icosa Gallery ve uygulamanın kendi modelleri anahtarsız çalışır.</p>
          </Section>
          <UpdatesSection />
        </Sheet>
      </div>
    </div>
  );
}
