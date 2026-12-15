import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import type { AssetMeta, Palette } from '../model/types';
import { assetsRepo } from '../storage/repo';
import { assetUrl, importImage, pickFiles, useAssetUrl } from '../lib/assets';
import { DEFAULT_STICKER, FOLDERS, bumpAssets, cutOut, stickerize } from '../lib/assetOps';
import { extractPalette } from '../lib/imageOps';
import { uid } from '../model/factory';
import { placeAsset, pasteFromClipboard } from './imageActions';
import { importFromLink } from '../lib/linkImport';
import { Sheet, Slider } from '../ui/controls';
import { Icon } from '../ui/Icon';

function Tile({ a, onOpen }: { a: AssetMeta; onOpen: () => void }) {
  const url = useAssetUrl(a.id);
  return (
    <div className="asset-tile">
      <button className="asset-img" onClick={() => placeAsset(a)} title={`Add ${a.name} to the page`}>
        {url && <img src={url} alt={a.name} draggable={false} />}
      </button>
      <button className="asset-more" onClick={onOpen} aria-label="Options"><Icon name="menu" size={16} /></button>
    </div>
  );
}

function AssetDetail({ a, folders, onClose }: { a: AssetMeta; folders: string[]; onClose: () => void }) {
  const url = useAssetUrl(a.id);
  const [meta, setMeta] = useState(a);
  const [border, setBorder] = useState(DEFAULT_STICKER.border);
  const [shadow, setShadow] = useState(true);
  const [tagText, setTagText] = useState('');
  const s = useStore.getState();
  const save = async (m: AssetMeta) => {
    setMeta(m);
    await assetsRepo.updateMeta(m);
    bumpAssets();
  };
  return (
    <div className="asset-detail">
      <div className="row gap">
        <button className="icon-btn" onClick={onClose}><Icon name="back" /></button>
        <input value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} onBlur={() => void save(meta)} />
      </div>
      <div className="asset-preview">{url && <img src={url} alt="" />}</div>
      <button className="btn primary" onClick={() => { placeAsset(meta); onClose(); }}><Icon name="plus" size={18} /> Put on page</button>

      <div className="section">
        <h4>Magic</h4>
        <button className="btn" onClick={async () => { const r = await cutOut(meta); if (r) s.notify('Cut-out saved to Cutouts'); }}>
          ✂︎ Remove background
        </button>
        <Slider label="Sticker border" value={border} min={0} max={40} onChange={setBorder} />
        <label className="field check"><input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} /><span>Drop shadow</span></label>
        <button className="btn" onClick={async () => {
          const r = await stickerize(meta, { ...DEFAULT_STICKER, border, shadow });
          if (r) s.notify('Sticker saved to Stickers');
        }}>Make die-cut sticker</button>
        <button className="btn subtle" onClick={async () => {
          const u = await assetUrl(meta.id);
          if (!u) return;
          const colors = await extractPalette(u);
          const p: Palette = { id: uid(), name: `${meta.name} palette`, colors };
          s.savePalettes([p, ...useStore.getState().palettes]);
          s.notify('Palette saved — find it under Colours');
        }}><Icon name="palette" size={18} /> Palette from this image</button>
      </div>

      <div className="section">
        <h4>Organise</h4>
        <label className="field">
          <span className="field-label">Folder</span>
          <select value={meta.folder ?? ''} onChange={(e) => void save({ ...meta, folder: e.target.value || undefined })}>
            <option value="">(none)</option>
            {folders.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <div className="tags">
          {(meta.tags ?? []).map((t) => (
            <button key={t} className="tag" onClick={() => void save({ ...meta, tags: meta.tags!.filter((x) => x !== t) })}>#{t} ×</button>
          ))}
        </div>
        <form className="row gap" onSubmit={(e) => {
          e.preventDefault();
          const t = tagText.trim().replace(/^#/, '').toLowerCase();
          if (t) void save({ ...meta, tags: [...new Set([...(meta.tags ?? []), t])] });
          setTagText('');
        }}>
          <input placeholder="Add tag (e.g. christmas)" value={tagText} onChange={(e) => setTagText(e.target.value)} />
          <button className="btn subtle" type="submit">Add</button>
        </form>
      </div>
      <button className="btn subtle danger" onClick={async () => {
        if (!confirm(`Delete “${meta.name}” from the inventory? Pages already using it will show a placeholder.`)) return;
        await assetsRepo.remove(meta.id);
        bumpAssets();
        onClose();
      }}><Icon name="trash" size={18} /> Delete from inventory</button>
    </div>
  );
}

export function AssetsPanel() {
  const version = useStore((s) => s.assetsVersion);
  const custom = useStore((s) => s.settings.folders);
  const [assets, setAssets] = useState<AssetMeta[]>([]);
  const [folder, setFolder] = useState<string>('All');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<AssetMeta | null>(null);
  const [link, setLink] = useState('');
  const s = useStore.getState();

  useEffect(() => {
    void assetsRepo.list().then((l) => setAssets(l.filter((a) => a.kind === 'image')));
  }, [version]);

  const folders = useMemo(() => [...new Set([...FOLDERS, ...custom])], [custom]);
  const shown = assets.filter((a) => {
    if (folder !== 'All' && (a.folder ?? '') !== folder) return false;
    if (!q) return true;
    const n = q.toLowerCase();
    return a.name.toLowerCase().includes(n) || (a.tags ?? []).some((t) => t.includes(n.replace(/^#/, '')));
  });

  const importInto = async () => {
    const files = await pickFiles('image/*');
    const target = folder === 'All' ? 'Photos' : folder;
    for (const f of files) await importImage(f, f.name, 'local', target);
    bumpAssets();
    if (files.length) s.notify(`${files.length} added to ${target}`);
  };

  if (open) {
    return (
      <Sheet title="Asset" onClose={() => s.setPanel('assets')}>
        <AssetDetail a={open} folders={folders} onClose={() => setOpen(null)} />
      </Sheet>
    );
  }

  return (
    <Sheet title="Inventory" onClose={() => s.setPanel('assets')}>
      <div className="row gap">
        <input placeholder="Search names or #tags" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="folder-chips">
        {['All', ...folders].map((f) => (
          <button key={f} className={`chip ${folder === f ? 'on' : ''}`} onClick={() => setFolder(f)}>
            {f} <small>{f === 'All' ? assets.length : assets.filter((a) => a.folder === f).length || ''}</small>
          </button>
        ))}
        <button className="chip add" onClick={() => {
          const name = prompt('New folder name')?.trim();
          if (name) { s.updateSettings({ folders: [...custom, name] }); setFolder(name); }
        }}>+ Folder</button>
      </div>
      <div className="row gap">
        <button className="btn" onClick={() => void importInto()}><Icon name="upload" size={18} /> Import images</button>
        <button className="btn subtle" onClick={() => void pasteFromClipboard()}>Paste</button>
      </div>
      <form className="row gap" onSubmit={async (e) => {
        e.preventDefault();
        if (!link.trim()) return;
        useStore.setState({ busy: 'Fetching image…' });
        try {
          const m = await importFromLink(link.trim());
          setLink('');
          setFolder('Pinterest');
          s.notify(`Added “${m.name}”`);
        } catch (err) {
          s.notify((err as Error).message);
        } finally {
          useStore.setState({ busy: null });
        }
      }}>
        <input placeholder="Paste a Pinterest pin or image link" value={link} onChange={(e) => setLink(e.target.value)} />
        <button className="btn" type="submit">Add</button>
      </form>
      {shown.length === 0 ? (
        <p className="muted">Nothing here yet. Import PNG stickers, photos or Canva exports — or share images to the app from Canva or your gallery.</p>
      ) : (
        <div className="asset-grid">
          {shown.map((a) => <Tile key={a.id} a={a} onOpen={() => setOpen(a)} />)}
        </div>
      )}
      <p className="hint">Tap to place on the page · ☰ for cut-out, sticker border, tags and folders.</p>
    </Sheet>
  );
}
