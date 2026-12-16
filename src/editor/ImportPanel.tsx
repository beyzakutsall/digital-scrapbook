// Everything that brings pictures in: the tablet's gallery and camera, files,
// Pinterest, public-domain museum art, and Canva (only the designs you pick).

import { useEffect, useState } from 'react';
import { InAppBrowser } from '@capacitor/inappbrowser';
import { useStore } from '../state/store';
import { Section, Sheet } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { addImagesFromFiles, placeAsset } from './imageActions';
import { pickFromGallery, takePhoto } from '../lib/gallery';
import { pickFiles, importImage } from '../lib/assets';
import { importFromLink, getBlob } from '../lib/linkImport';
import { searchMet, type Artwork } from '../lib/met';
import { canvaSignIn, canvaSignOut, canvaSignedIn, exportDesign, listDesigns, type CanvaDesign } from '../lib/canva';
import { bumpAssets } from '../lib/assetOps';
import { isNative } from '../storage/backend';
import { play } from '../fx/sound';

async function busy<T>(msg: string, fn: () => Promise<T>): Promise<T | null> {
  useStore.setState({ busy: msg });
  try {
    return await fn();
  } catch (e) {
    const m = (e as Error).message;
    if (!/cancel/i.test(m)) useStore.getState().notify(m);
    return null;
  } finally {
    useStore.setState({ busy: null });
  }
}

function MetSearch() {
  const [q, setQ] = useState('botanical flowers');
  const [items, setItems] = useState<Artwork[] | null>(null);
  const [loading, setLoading] = useState(false);
  const search = async () => {
    setLoading(true);
    try {
      setItems((await searchMet(q)).items);
    } catch (e) {
      useStore.getState().notify(`Müze araması başarısız: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="roses, butterfly, botanical, vintage map… (İngilizce)" />
        <button className="btn" type="submit" disabled={loading}>{loading ? '…' : 'Ara'}</button>
      </form>
      {items && (
        items.length ? (
          <div className="pick-grid photos">
            {items.map((a) => (
              <button key={a.id} className="pick-tile" title={`${a.title} — ${a.artist || 'unknown'} ${a.date}`}
                onClick={() => void busy('Getiriliyor…', async () => {
                  const blob = await getBlob(a.full);
                  const meta = await importImage(blob, a.title.slice(0, 60), 'museum', 'Museum');
                  bumpAssets();
                  placeAsset(meta);
                  play('place');
                })}>
                <img src={a.thumb} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        ) : <p className="muted small">Kamu malı bir eser bulunamadı: başka sözcükler dene.</p>
      )}
      <p className="hint">The Met’in Açık Erişim eserleri (CC0, serbestçe kullanılabilir).</p>
    </>
  );
}

function CanvaPicker() {
  const proxy = useStore((s) => s.settings.canvaProxy);
  const [signed, setSigned] = useState(canvaSignedIn());
  const [q, setQ] = useState('');
  const [items, setItems] = useState<CanvaDesign[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const s = useStore.getState();
  const load = async (more = false) => {
    const r = await busy('Canva’na bakılıyor…', () => listDesigns(q, more ? next : undefined));
    if (r) {
      setItems((cur) => (more && cur ? [...cur, ...r.items] : r.items));
      setNext(r.next);
    }
  };
  useEffect(() => { if (signed && proxy) void load(); }, [signed, proxy]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!proxy) {
    return (
      <>
        <p className="muted small">Canva seçici bir kerelik kurulum ister (özel bir Canva entegrasyonu ve küçük bir yardımcı). O zamana kadar tasarımları Canva uygulamasından → Scrapbook ile paylaş.</p>
        <input placeholder="Canva yardımcı adresi (https://…)" defaultValue="" onBlur={(e) => e.target.value.trim() && s.updateSettings({ canvaProxy: e.target.value.trim() })} />
      </>
    );
  }
  if (!signed) {
    return <button className="btn" onClick={() => void busy('Canva bekleniyor…', async () => { await canvaSignIn(); setSigned(true); })}>Canva’ya giriş yap</button>;
  }
  return (
    <>
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); void load(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tasarımlarında ara" />
        <button className="btn" type="submit">Ara</button>
      </form>
      {items && (
        <div className="pick-grid photos">
          {items.map((d) => (
            <button key={d.id} className="pick-tile" title={d.title} onClick={() => void busy(`“${d.title}” dışa aktarılıyor…`, async () => {
              const urls = await exportDesign(d.id);
              let i = 0;
              for (const u of urls) {
                const blob = await getBlob(u);
                const meta = await importImage(blob, urls.length > 1 ? `${d.title} (${i + 1})` : d.title, 'canva', 'Canva');
                placeAsset(meta, i++ * 40);
              }
              bumpAssets();
              play('place');
            })}>
              {d.thumb ? <img src={d.thumb} alt="" loading="lazy" draggable={false} /> : <small>{d.title}</small>}
            </button>
          ))}
        </div>
      )}
      <div className="row gap">
        {next && <button className="btn subtle" onClick={() => void load(true)}>Daha fazla</button>}
        <button className="btn subtle" onClick={() => { canvaSignOut(); setSigned(false); setItems(null); }}>Çıkış yap</button>
      </div>
    </>
  );
}

export function ImportPanel() {
  const s = useStore.getState();
  const [pin, setPin] = useState('');
  const [pinQ, setPinQ] = useState('');
  const bring = (fn: () => Promise<File[]>, folder = 'Photos') => void busy('Fotoğrafların getiriliyor…', async () => {
    const files = await fn();
    if (files.length) {
      await addImagesFromFiles(files, 'local', folder);
      play('place');
    }
  });
  return (
    <Sheet title="Resim ekle" onClose={() => s.setPanel('import')}>
      <div className="import-big">
        <button onClick={() => bring(pickFromGallery)}><Icon name="image" size={30} /><span>Galeri</span><small>çoklu seç</small></button>
        <button onClick={() => bring(takePhoto)}><Icon name="camera" size={30} /><span>Kamera</span><small>fotoğraf çek</small></button>
        <button onClick={() => bring(() => pickFiles('image/*'))}><Icon name="upload" size={30} /><span>Dosyalar</span><small>PNG, JPG, SVG</small></button>
      </div>

      <Section title="Pinterest">
        <form className="row gap" onSubmit={(e) => {
          e.preventDefault();
          const url = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(pinQ || 'scrapbook ephemera')}`;
          if (isNative) void InAppBrowser.openInExternalBrowser({ url });
          else window.open(url, '_blank');
        }}>
          <input value={pinQ} onChange={(e) => setPinQ(e.target.value)} placeholder="Pinterest’te ara…" />
          <button className="btn" type="submit">Aç</button>
        </form>
        <p className="hint">Bir pinde: Paylaş → Scrapbook; envanterine (Pinterest klasörü) gelir. Ya da bağlantısını kopyala:</p>
        <form className="row gap" onSubmit={(e) => {
          e.preventDefault();
          if (!pin.trim()) return;
          void busy('Pin alınıyor…', async () => {
            const m = await importFromLink(pin.trim());
            placeAsset(m);
            setPin('');
          });
        }}>
          <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Pin bağlantısı yapıştır" />
          <button type="button" className="btn subtle" onClick={async () => {
            try { setPin(await navigator.clipboard.readText()); } catch { s.notify('Kutuya uzun bas → Yapıştır'); }
          }}>Yapıştır</button>
          <button className="btn" type="submit">Ekle</button>
        </form>
      </Section>

      <Section title="Canva: yalnızca seçtiğin">
        <CanvaPicker />
      </Section>

      <Section title="Müze eserleri (kamu malı)">
        <MetSearch />
      </Section>
    </Sheet>
  );
}
