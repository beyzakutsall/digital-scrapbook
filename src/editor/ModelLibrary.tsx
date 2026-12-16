// Ekle → 3D modeller: the 3D library. Four shelves — models already on the tablet, the
// app's own pack (packs/3d in the repo, appears without an update), Poly Pizza (needs a
// free key) and Icosa Gallery — with search, categories and a turning preview. Anything
// downloaded is kept on the tablet with its credit line, so it opens offline. Files
// (.glb / .gltf + side files / .obj + .mtl) and links can be brought in too.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { Section, Segmented, Sheet } from '../ui/controls';
import { dropPoint, modelLayer } from '../model/factory';
import { creditLine, modelsRepo, onModelsChanged, type ModelMeta } from '../models/store';
import { importFiles, importUrl, instance, modelTemplate } from '../models/loaders';
import { drawTurntable } from '../models/thumbnails';
import { getBinary, type RemoteModel } from '../models/sources/http';
import { downloadPolyPizza, PP_CATEGORIES, searchPolyPizza } from '../models/sources/polyPizza';
import { downloadIcosa, ICOSA_CATEGORIES, searchIcosa } from '../models/sources/icosa';
import { downloadPack, packCategories, searchPacks } from '../models/sources/packs3d';
import { pickFiles } from '../lib/assets';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';

type Shelf = 'mine' | 'pack' | 'polypizza' | 'icosa';

const toast = (m: string) => useStore.getState().notify(m);

/** Puts a library model on the page, sized to its shape. */
export async function addModelToPage(meta: ModelMeta) {
  const s = useStore.getState();
  const j = s.journal;
  if (!j) return;
  const t = await modelTemplate({ modelId: meta.id });
  const size = t?.box.getSize(new (await import('three')).Vector3());
  const ax = size?.x || 1, ay = size?.y || 1;
  const big = 460;
  const w = ax >= ay ? big : (big * ax) / ay, h = ay >= ax ? big : (big * ay) / ax;
  const [cx, cy] = dropPoint(j);
  const l = modelLayer({ modelId: meta.id }, meta.name, Math.round(w), Math.round(h), cx, cy);
  if (meta.clips.length) l.anim = { clip: meta.clips[0], moves: [], trigger: 'loop', openAt: 60, order: 'together', repeat: true };
  s.addLayer(l);
  play('pop', { volume: 0.5 });
  haptic('light');
}

/** A slowly turning picture of a model (from the library). */
function Turntable({ id }: { id: string }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0, dead = false;
    void modelTemplate({ modelId: id }).then((t) => {
      if (!t || dead || !c.current) return;
      const obj = instance(t);
      const t0 = performance.now();
      const loop = (now: number) => {
        if (dead || !c.current) return;
        drawTurntable(c.current, obj, ((now - t0) / 1000) * 0.6 + 0.5);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [id]);
  return <canvas ref={c} width={300} height={300} className="model-turntable" />;
}

function Thumb({ src, libId }: { src?: string; libId?: string }) {
  const [u, setU] = useState<string | undefined>(src);
  useEffect(() => {
    if (src) { setU(src); return; }
    if (libId) void modelsRepo.thumbUrl(libId).then((x) => setU(x ?? undefined));
  }, [src, libId]);
  return u ? <img src={u} alt="" draggable={false} loading="lazy" /> : <span className="model-thumb-none">🧊</span>;
}

export function ModelLibrary() {
  const s = useStore.getState();
  const key = useStore((st) => st.settings.polyPizzaKey);
  const [shelf, setShelf] = useState<Shelf>('pack');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('');
  const [mine, setMine] = useState<ModelMeta[]>([]);
  const [remote, setRemote] = useState<RemoteModel[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<{ meta?: ModelMeta; remote?: RemoteModel } | null>(null);
  const [packCats, setPackCats] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const [getting, setGetting] = useState('');

  useEffect(() => {
    const load = () => void modelsRepo.list().then((l) => setMine([...l]));
    load();
    void packCategories().then(setPackCats).catch(() => undefined);
    return onModelsChanged(load);
  }, []);

  const cats: [string, string][] = shelf === 'polypizza' ? PP_CATEGORIES.map(([i, n]) => [String(i), n])
    : shelf === 'icosa' ? ICOSA_CATEGORIES
      : shelf === 'pack' ? packCats.map((c) => [c, c]) : [];

  const run = async () => {
    if (shelf === 'mine') return;
    setBusy(true);
    setErr('');
    try {
      if (shelf === 'pack') setRemote(await searchPacks(q, cat || undefined));
      else if (shelf === 'polypizza') setRemote(await searchPolyPizza(key, q, { category: cat ? Number(cat) : undefined }));
      else setRemote((await searchIcosa(q, { category: cat || undefined })).items);
    } catch (e) {
      setRemote([]);
      const offline = e instanceof TypeError || (e instanceof Error && /fetch|network/i.test(e.message));
      setErr(offline ? 'Bağlantı kurulamadı — internet var mı?' : e instanceof Error ? e.message : 'Arama olmadı');
    } finally {
      setBusy(false);
    }
  };
  // search again when the shelf or the category changes (typing searches on Enter)
  useEffect(() => { void run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [shelf, cat]);

  const shownMine = useMemo(() => {
    const n = q.trim().toLocaleLowerCase('tr');
    return mine.filter((m) => !n || [m.name, m.author ?? '', m.category ?? '', ...(m.tags ?? [])].join(' ').toLocaleLowerCase('tr').includes(n));
  }, [mine, q]);

  const download = async (r: RemoteModel): Promise<ModelMeta | null> => {
    setGetting(r.libId);
    try {
      const m = r.source === 'polypizza' ? await downloadPolyPizza(r) : r.source === 'icosa' ? await downloadIcosa(r) : await downloadPack(r);
      play('place', { volume: 0.4 });
      return m;
    } catch (e) {
      toast(e instanceof Error ? `İndirilemedi: ${e.message}` : 'İndirilemedi');
      return null;
    } finally {
      setGetting('');
    }
  };

  const fromFiles = async () => {
    const files = await pickFiles('.glb,.gltf,.obj,.mtl,.bin,.png,.jpg,.jpeg,.webp', true);
    if (!files.length) return;
    setBusy(true);
    try {
      const m = await importFiles(files);
      toast(`“${m.name}” kitaplığa eklendi`);
      setShelf('mine');
      setPick({ meta: m });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Açılamadı');
    } finally {
      setBusy(false);
    }
  };

  const fromUrl = async () => {
    if (!/^https?:\/\//.test(url.trim())) { toast('Bağlantı https:// ile başlamalı'); return; }
    setBusy(true);
    try {
      const m = await importUrl(url.trim(), (u) => getBinary(u));
      toast(`“${m.name}” kitaplığa eklendi`);
      setUrl('');
      setShelf('mine');
      setPick({ meta: m });
    } catch (e) {
      toast(e instanceof Error ? `Olmadı: ${e.message}` : 'Olmadı');
    } finally {
      setBusy(false);
    }
  };

  const pickedMeta = pick?.meta ?? (pick?.remote ? mine.find((m) => m.id === pick.remote!.libId) : undefined);
  const credit = pickedMeta ? creditLine(pickedMeta) : pick?.remote?.attribution;

  return (
    <Sheet title="3D modeller" onClose={() => s.setPanel('none')}>
      <Segmented<Shelf> value={shelf} onChange={(v) => { setShelf(v); setCat(''); setRemote([]); setPick(null); }} options={[
        { value: 'mine', label: 'Kitaplığım' }, { value: 'pack', label: 'Uygulama' },
        { value: 'polypizza', label: 'Poly Pizza' }, { value: 'icosa', label: 'Icosa' },
      ]} />
      <form className="model-search" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ara: kelebek, butterfly, çiçek…" enterKeyHint="search" />
        {shelf !== 'mine' && <button className="btn" type="submit" disabled={busy}>{busy ? '…' : 'Ara'}</button>}
      </form>
      {cats.length > 0 && (
        <div className="chip-row">
          <button className={`chip ${cat === '' ? 'on' : ''}`} onClick={() => setCat('')}>Hepsi</button>
          {cats.map(([v, n]) => <button key={v} className={`chip ${cat === v ? 'on' : ''}`} onClick={() => setCat(v)}>{n}</button>)}
        </div>
      )}
      {shelf === 'polypizza' && !key && (
        <p className="hint">Poly Pizza için ücretsiz bir API anahtarı gerekir: poly.pizza’da hesap aç → Settings → API, sonra Ayarlar → 3D modeller’e yapıştır.</p>
      )}
      {err && <p className="hint warn">{err}</p>}

      {pick && (
        <div className="model-pick">
          {pickedMeta ? <Turntable id={pickedMeta.id} /> : <div className="model-turntable"><Thumb src={pick.remote?.thumb} /></div>}
          <div className="model-pick-info">
            <b>{pickedMeta?.name ?? pick.remote?.name}</b>
            {credit && <small>{credit}</small>}
            {(pickedMeta?.clips.length ?? 0) > 0 && <small>Animasyon: {pickedMeta!.clips.join(', ')}</small>}
            {(pickedMeta?.tris ?? pick.remote?.tris ?? 0) > 60000 && <small className="warn">Çok ayrıntılı model: sayfayı yavaşlatabilir</small>}
            <div className="row">
              <button className="btn primary" disabled={!!getting} onClick={async () => {
                const m = pickedMeta ?? (pick.remote ? await download(pick.remote) : null);
                if (m) { await addModelToPage(m); s.setPanel('none'); }
              }}>{getting ? 'İndiriliyor…' : 'Sayfaya ekle'}</button>
              {!pickedMeta && pick.remote && (
                <button className="btn" disabled={!!getting} onClick={async () => { const m = await download(pick.remote!); if (m) setPick({ meta: m }); }}>
                  Kitaplığa indir
                </button>
              )}
              {pickedMeta && shelf === 'mine' && (
                <button className="btn subtle" onClick={async () => { await modelsRepo.remove(pickedMeta.id); setPick(null); }}>Sil</button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="model-grid">
        {shelf === 'mine'
          ? shownMine.map((m) => (
            <button key={m.id} className={`model-card ${pickedMeta?.id === m.id ? 'on' : ''}`} onClick={() => setPick({ meta: m })}>
              <Thumb libId={m.id} />
              <span>{m.name}</span>
              {m.clips.length > 0 && <i className="badge">anim</i>}
            </button>
          ))
          : remote.map((r) => (
            <button key={r.libId} className={`model-card ${pick?.remote?.libId === r.libId ? 'on' : ''}`} onClick={() => setPick({ remote: r })}>
              <Thumb src={r.thumb} />
              <span>{r.name}</span>
              <small>{[r.author, r.license].filter(Boolean).join(' · ')}</small>
              {r.animated && <i className="badge">anim</i>}
              {mine.some((m) => m.id === r.libId) && <i className="badge ok">✓</i>}
            </button>
          ))}
        {shelf === 'mine' && !shownMine.length && <p className="hint">Henüz model yok — diğer raflardan indir ya da dosya getir.</p>}
        {shelf !== 'mine' && !busy && !remote.length && !err && <p className="hint">Sonuç yok.</p>}
      </div>

      <Section title="Kendi modelin">
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => void fromFiles()}>Dosyadan (.glb, .gltf, .obj)</button>
        </div>
        <form className="model-search" onSubmit={(e) => { e.preventDefault(); void fromUrl(); }}>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/model.glb" />
          <button className="btn" type="submit" disabled={busy || !url}>Getir</button>
        </form>
        <p className="hint">.gltf için yanındaki .bin ve resim dosyalarını da seç; .obj için .mtl ve dokuları.</p>
      </Section>
    </Sheet>
  );
}
