import { useState } from 'react';
import { useStore } from '../state/store';
import { PAGE_SIZES } from '../model/factory';
import { CoverView } from '../render/CoverView';
import { exportBackup, importBackup } from '../storage/backup';
import { pickFiles } from '../lib/assets';
import { palettesRepo } from '../storage/repo';
import { SettingsSheet } from './SettingsSheet';
import { Icon } from '../ui/Icon';

function NewJournalDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [size, setSize] = useState(0);
  const [custom, setCustom] = useState({ w: 1400, h: 1400 });
  const [layout, setLayout] = useState<'spread' | 'single'>('spread');
  const isCustom = size === PAGE_SIZES.length;
  const create = () => {
    const { w, h } = isCustom ? custom : PAGE_SIZES[size];
    void useStore.getState().createJournal(title.trim() || 'My journal', Math.max(300, w), Math.max(300, h), layout);
    onClose();
  };
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>New journal</h3>
        <label className="field">
          <span className="field-label">Name</span>
          <input autoFocus placeholder="Winter 2026" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
        </label>
        <div className="layout-pick">
          <button className={`layout-chip ${layout === 'spread' ? 'on' : ''}`} onClick={() => setLayout('spread')}>
            <span className="lp-book"><i /><i /></span>
            <b>Two-page book</b><small>Pages side by side, turn like a real book, pop-ups between pages</small>
          </button>
          <button className={`layout-chip ${layout === 'single' ? 'on' : ''}`} onClick={() => setLayout('single')}>
            <span className="lp-book single"><i /></span>
            <b>Single pages</b><small>One page at a time</small>
          </button>
        </div>
        <div className="mini-label">Page size {layout === 'spread' ? '(each page)' : ''}</div>
        <div className="size-grid">
          {PAGE_SIZES.map((p, i) => (
            <button key={p.label} className={`size-chip ${size === i ? 'on' : ''}`} onClick={() => setSize(i)}>
              <span className="size-shape" style={{ aspectRatio: `${p.w}/${p.h}` }} />
              <small>{p.label}</small>
            </button>
          ))}
          <button className={`size-chip ${isCustom ? 'on' : ''}`} onClick={() => setSize(PAGE_SIZES.length)}>
            <span className="size-shape" style={{ aspectRatio: `${custom.w}/${custom.h}` }} />
            <small>Custom</small>
          </button>
        </div>
        {isCustom && (
          <div className="row gap">
            <label className="field"><span className="field-label">Width</span>
              <input type="number" value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} /></label>
            <label className="field"><span className="field-label">Height</span>
              <input type="number" value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} /></label>
          </div>
        )}
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={create}>Create</button>
        </div>
      </div>
    </div>
  );
}

export function Library() {
  const library = useStore((s) => s.library);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const s = useStore.getState();

  const doExport = async () => {
    try {
      setBusy('Preparing backup…');
      s.notify(await exportBackup(setBusy));
    } catch (e) {
      s.notify(`Backup failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };
  const doImport = async () => {
    const [file] = await pickFiles('.zip,application/zip', false);
    if (!file) return;
    try {
      setBusy('Restoring…');
      s.notify(await importBackup(file, setBusy));
      await s.refreshLibrary();
      s.savePalettes(await palettesRepo.list());
    } catch (e) {
      s.notify(`Restore failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="library">
      <header className="lib-head">
        <div>
          <h1>My journals</h1>
          <p className="muted">Everything stays on this tablet. Back up whenever you like.</p>
        </div>
        <span className="spacer" />
        <button className="btn subtle" onClick={async () => {
          const { createShowcaseBook } = await import('../showcase/showcase');
          setBusy('Building the showcase…');
          await createShowcaseBook();
          await s.refreshLibrary();
          setBusy(null);
        }}>✦ Showcase</button>
        <button className="btn subtle" onClick={doImport}><Icon name="upload" size={18} /> Restore backup</button>
        <button className="btn subtle" onClick={doExport}><Icon name="download" size={18} /> Back up (.zip)</button>
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Settings"><Icon name="gear" /></button>
      </header>

      <div className="shelf">
        <button className="new-book" onClick={() => setCreating(true)}>
          <Icon name="plus" size={36} />
          <span>New journal</span>
        </button>
        {library.map((j) => (
          <div key={j.id} className="book-card">
            <button className="book-open" onClick={() => void s.openJournal(j.id)}>
              <CoverView cover={j.cover} w={j.pageW} h={j.pageH} width={180} />
            </button>
            <div className="book-meta">
              <div>
                <strong>{j.title}</strong>
                <small>{j.pageCount} pages · {new Date(j.updatedAt).toLocaleDateString()}</small>
              </div>
              <button className="icon-btn tiny" onClick={() => setMenu(menu === j.id ? null : j.id)}><Icon name="menu" size={18} /></button>
            </div>
            {menu === j.id && (
              <div className="book-menu">
                <button onClick={() => { setMenu(null); void s.duplicateJournal(j.id); }}><Icon name="copy" size={18} /> Duplicate</button>
                {j.layout !== 'spread' && (
                  <button onClick={() => { setMenu(null); void s.makeSpreadCopy(j.id); s.notify('Made a two-page copy'); }}>
                    <Icon name="book" size={18} /> Two-page copy
                  </button>
                )}
                <button className="danger" onClick={() => {
                  setMenu(null);
                  if (confirm(`Delete “${j.title}”? This cannot be undone (unless you have a backup).`)) void s.deleteJournal(j.id);
                }}><Icon name="trash" size={18} /> Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
      {creating && <NewJournalDialog onClose={() => setCreating(false)} />}
      {busy && <div className="busy">{busy}</div>}
    </div>
  );
}
