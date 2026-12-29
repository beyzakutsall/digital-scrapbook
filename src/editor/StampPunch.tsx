// The stamp punch: a chunky craft punch on the desk. Your photo slides into its slot and
// shows in the window, already cut to a perforated stamp; drag it about and zoom until
// the bit you want is inside, pick the shape and the trimmings, then press. The punch
// comes down with a thunk, the stamp drops out, and it lands on the page with a shadow.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { useAssetUrl, importImage, pickFiles } from '../lib/assets';
import { assetsRepo } from '../storage/repo';
import { bumpAssets } from '../lib/assetOps';
import { dropPoint, imageLayer } from '../model/factory';
import { play } from '../fx/sound';
import { haptic } from '../fx/haptics';
import { Segmented, Slider } from '../ui/controls';
import { AssetPick } from './PopupPanel';
import {
  clampCrop, cropRect, drawStamp, photoRect, stampPng, stampSize, today,
  type Crop, type StampOpts, type StampShape,
} from '../lib/stampCut';

const SHAPES: { value: StampShape; label: string }[] = [
  { value: 'square', label: 'Kare' }, { value: 'portrait', label: 'Dikey' }, { value: 'landscape', label: 'Yatay' }, { value: 'round', label: 'Yuvarlak' },
];
const INKS = ['#2b3a67', '#a3312a', '#262626', '#5b3a7a'];
const BODIES: { c: string; label: string }[] = [{ c: '#efb7c6', label: 'pembe' }, { c: '#a9d8c4', label: 'nane' }, { c: '#c4b6ea', label: 'lila' }];
const SIZES = { s: 220, m: 320, l: 460 } as const;
type Size = keyof typeof SIZES;

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export function StampPunch() {
  const punch = useStore((s) => s.punch);
  const [assetId, setAssetId] = useState(punch?.assetId);
  const url = useAssetUrl(assetId);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [opts, setOpts] = useState<StampOpts>(() => ({
    shape: 'square', margin: true, frame: false, value: '', postmark: '', ink: INKS[0], paper: '#fffdf7', seed: Math.floor(Math.random() * 1e6),
  }));
  const [crop, setCrop] = useState<Crop>({ cx: 0.5, cy: 0.5, zoom: 1 });
  const [size, setSize] = useState<Size>('m');
  const [body, setBody] = useState(BODIES[0].c);
  const [phase, setPhase] = useState<'idle' | 'press' | 'out' | 'done'>('idle');
  const [picking, setPicking] = useState(!punch?.assetId);
  const win = useRef<HTMLCanvasElement>(null);
  const out = useRef<HTMLCanvasElement>(null);
  const geo = useRef({ scale: 1 });   // image pixels per window pixel

  useEffect(() => {
    if (!url) { setImg(null); return; }
    let live = true;
    const i = new Image();
    i.onload = () => { if (live) { setImg(i); setCrop({ cx: 0.5, cy: 0.5, zoom: 1 }); } };
    i.src = url;
    return () => { live = false; };
  }, [url]);

  const close = () => useStore.setState({ punch: null });

  // the window: the photo dimmed around the stamp, the stamp cut out on top
  const WIN = 300;
  const stampPx = useMemo(() => {
    const s = stampSize(opts.shape, Math.round(WIN * 0.78));
    return s;
  }, [opts.shape]);
  useEffect(() => {
    const c = win.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = WIN * dpr;
    c.height = WIN * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, WIN, WIN);
    g.fillStyle = '#1f1a17';
    g.fillRect(0, 0, WIN, WIN);
    const sx = (WIN - stampPx.w) / 2, sy = (WIN - stampPx.h) / 2;
    const pr = photoRect(stampPx.w, stampPx.h, opts);
    if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const cr = cropRect(iw, ih, pr.w / pr.h, crop);
      const k = pr.w / cr.w;                     // window px per image px
      geo.current.scale = 1 / k;
      g.save();
      g.globalAlpha = 0.42;
      g.drawImage(img, sx + pr.x - cr.x * k, sy + pr.y - cr.y * k, iw * k, ih * k);
      g.restore();
    }
    const st = document.createElement('canvas');
    st.width = stampPx.w * dpr;
    st.height = stampPx.h * dpr;
    const sg = st.getContext('2d')!;
    drawStamp(sg, img, crop, opts, st.width, st.height);
    g.save();
    g.shadowColor = 'rgba(0,0,0,.45)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 3;
    g.drawImage(st, sx, sy, stampPx.w, stampPx.h);
    g.restore();
    // the stamp that drops out is the same picture
    const o = out.current;
    if (o) {
      o.width = st.width;
      o.height = st.height;
      o.getContext('2d')!.drawImage(st, 0, 0);
    }
  }, [img, crop, opts, stampPx]);

  // drag to move the photo in the window, wheel or two fingers to zoom
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const aspect = () => { const pr = photoRect(stampPx.w, stampPx.h, opts); return pr.w / pr.h; };
  const onDown = (e: React.PointerEvent) => {
    if (!img || phase !== 'idle') return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: crop.zoom };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = pts.current.get(e.pointerId);
    if (!p || !img) return;
    const r = (e.currentTarget as Element).getBoundingClientRect();
    const k = WIN / r.width;
    if (pts.current.size === 2 && pinch.current) {
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.current.values()];
      const z = Math.min(5, Math.max(1, pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
      setCrop((c) => clampCrop(img.naturalWidth, img.naturalHeight, aspect(), { ...c, zoom: z }));
      return;
    }
    const dx = (e.clientX - p.x) * k * geo.current.scale, dy = (e.clientY - p.y) * k * geo.current.scale;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setCrop((c) => clampCrop(img.naturalWidth, img.naturalHeight, aspect(), { ...c, cx: c.cx - dx / img.naturalWidth, cy: c.cy - dy / img.naturalHeight }));
  };
  const onUp = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!img) return;
    const z = Math.min(5, Math.max(1, crop.zoom * Math.exp(-e.deltaY * 0.0015)));
    setCrop((c) => clampCrop(img.naturalWidth, img.naturalHeight, aspect(), { ...c, zoom: z }));
  };

  const set = (p: Partial<StampOpts>) => setOpts((o) => ({ ...o, ...p }));

  const fromDevice = async () => {
    const [f] = await pickFiles('image/*', false);
    if (!f) return;
    const meta = await importImage(f, f.name, 'local', 'Photos');
    bumpAssets();
    setAssetId(meta.id);
    setPicking(false);
  };

  const press = async () => {
    if (!img || phase !== 'idle') return;
    setPhase('press');
    play('stamp', { volume: 0.9, pitch: 0.8 });
    haptic('heavy');
    const made = stampPng(img, crop, opts, 900);
    await wait(240);
    setPhase('out');
    play('snip', { volume: 0.5, pitch: 1.3 });
    const { blob, w, h } = await made;
    const id = `pul-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    await assetsRepo.put({ id, name: 'Pul', mime: 'image/png', kind: 'image', w, h, folder: 'Stickers', tags: ['pul'], source: 'generated', createdAt: Date.now() }, blob);
    bumpAssets();
    await wait(560);
    const s = useStore.getState();
    const j = s.journal!;
    const long = SIZES[size];
    const k = long / Math.max(w, h);
    const old = punch?.replace ? s.page()?.layers.find((l) => l.id === punch.replace) : undefined;
    const [dx, dy] = dropPoint(j);
    const x = old ? old.t.x : dx + (Math.random() - 0.5) * 160, y = old ? old.t.y : dy + (Math.random() - 0.5) * 160;
    const l = imageLayer(id, 'Pul', Math.round(w * k), Math.round(h * k), x, y);
    l.t.rotation = (Math.random() - 0.5) * 8;
    l.shadow = { x: 2, y: 5, blur: 9, color: 'rgba(45,30,20,0.3)' };
    l.material = { kind: 'paper', thickness: 1 };
    if (old) {
      s.mutate((jj) => {
        const page = jj.pages[s.pageIndex];
        const i = page.layers.findIndex((q) => q.id === old.id);
        if (i >= 0) page.layers.splice(i, 1, l); else page.layers.push(l);
      });
      useStore.setState({ selection: [l.id] });
    } else s.addLayer(l);
    play('place', { volume: 0.6 });
    haptic('light');
    setPhase('done');
    await wait(320);
    close();
  };

  if (!punch) return null;
  return (
    <div className={`punch-overlay ${phase === 'done' ? 'leaving' : ''}`} onPointerDown={(e) => { if (e.target === e.currentTarget && phase === 'idle') close(); }}>
      <div className="punch-desk">
        <div className={`punch ${phase}`} style={{ '--punch': body } as React.CSSProperties}>
          {url && <div key={url} className="punch-photo" style={{ backgroundImage: `url("${url}")` }} />}
          <div className="punch-body">
            <div className="punch-slot" />
            <div className="punch-plate">
              <div className="punch-window"
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
                <canvas ref={win} style={{ width: '100%', height: '100%' }} />
                <div className="punch-glare" />
                {!img && <button className="punch-empty" onClick={() => setPicking(true)}>fotoğraf koy</button>}
              </div>
              <div className="punch-badge">PUL</div>
            </div>
            <div className="punch-ribs" />
            <button className="punch-press" disabled={!img || phase !== 'idle'} onClick={() => void press()} aria-label="Zımbaya bas"><span>BAS</span></button>
            <i className="punch-screw l" /><i className="punch-screw r" />
          </div>
          <canvas ref={out} className="punch-out" style={{ width: stampPx.w, height: stampPx.h }} />
        </div>
        <div className="punch-opts">
          <h3>Pul zımbası</h3>
          <p className="hint">Fotoğrafı pencerede parmağınla kaydır, iki parmakla yakınlaştır; sonra BAS’a dokun.</p>
          <div className="row gap">
            <button className="btn" onClick={() => setPicking(!picking)}>{img ? 'Fotoğrafı değiştir' : 'Envanterden seç'}</button>
            <button className="btn subtle" onClick={() => void fromDevice()}>Cihazdan</button>
          </div>
          {picking && <div className="punch-pick"><AssetPick onPick={(a) => { setAssetId(a.id); setPicking(false); }} /></div>}
          <label className="field-label">Şekil</label>
          <Segmented<StampShape> value={opts.shape} onChange={(v) => set({ shape: v })} options={SHAPES} />
          <Slider label="Yakınlaştır" value={crop.zoom} min={1} max={5} step={0.05} format={(v) => `${v.toFixed(1)}×`}
            onChange={(z) => img && setCrop((c) => clampCrop(img.naturalWidth, img.naturalHeight, aspect(), { ...c, zoom: z }))} />
          <label className="field check"><input type="checkbox" checked={opts.margin} onChange={(e) => set({ margin: e.target.checked })} /><span>Beyaz pay</span></label>
          <label className="field check"><input type="checkbox" checked={opts.frame} onChange={(e) => set({ frame: e.target.checked })} /><span>İnce çerçeve</span></label>
          <label className="field"><span className="field-label">Değer (boş = yok)</span>
            <input value={opts.value} placeholder="25 kr" maxLength={8} onChange={(e) => set({ value: e.target.value })} />
          </label>
          <label className="field check">
            <input type="checkbox" checked={!!opts.postmark} onChange={(e) => set({ postmark: e.target.checked ? today() : '' })} /><span>Posta damgası</span>
          </label>
          {!!opts.postmark && (
            <>
              <label className="field"><span className="field-label">Damgadaki yazı</span>
                <input value={opts.postmark} maxLength={12} onChange={(e) => set({ postmark: e.target.value || ' ' })} />
              </label>
              <div className="punch-inks">
                {INKS.map((c) => <button key={c} className={opts.ink === c ? 'on' : ''} style={{ background: c }} onClick={() => set({ ink: c })} aria-label="Mürekkep rengi" />)}
              </div>
            </>
          )}
          <label className="field-label">Sayfadaki boyu</label>
          <Segmented<Size> value={size} onChange={setSize} options={[{ value: 's', label: 'Küçük' }, { value: 'm', label: 'Orta' }, { value: 'l', label: 'Büyük' }]} />
          <label className="field-label">Zımbanın rengi</label>
          <div className="punch-inks">
            {BODIES.map((b) => <button key={b.c} className={body === b.c ? 'on' : ''} style={{ background: b.c }} onClick={() => setBody(b.c)} aria-label={b.label} />)}
          </div>
          <div className="row gap punch-actions">
            <button className="btn subtle" onClick={close}>Vazgeç</button>
            <button className="btn primary" disabled={!img || phase !== 'idle'} onClick={() => void press()}>Bas ve yapıştır</button>
          </div>
        </div>
      </div>
    </div>
  );
}
