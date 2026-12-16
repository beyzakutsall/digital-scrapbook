import { useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { useStore } from './state/store';
import { Library } from './library/Library';
import { Editor } from './editor/Editor';
import { JournalOverview } from './overview/JournalOverview';
import { registerAllCustomFonts } from './lib/assets';
import { collectInbox, syncCanvaPack } from './lib/inbox';
import { checkForUpdate, markReady } from './update/ota';
import { UpdateBanner } from './update/UpdateBanner';
import { prefetchBgModel } from './lib/bgModel';
import { SnapshotHost } from './render/snapshot';
import { RasterHost } from './book/LayerRasterizer';

export default function App() {
  const screen = useStore((s) => s.screen);
  const toast = useStore((s) => s.toast);
  const busy = useStore((s) => s.busy);

  useEffect(() => {
    void useStore.getState().boot().then(async () => {
      // The UI is up: confirm this web bundle works so it isn't rolled back.
      await markReady();
      if (useStore.getState().settings.autoUpdate) void checkForUpdate();
      prefetchBgModel();
      await syncCanvaPack();
      await collectInbox();
    });
    const onInbox = () => {
      void collectInbox();
      if (useStore.getState().settings.autoUpdate) void checkForUpdate();
    };
    window.addEventListener('scrapbookInbox', onInbox);
    const resume = CapApp.addListener('resume', onInbox);
    void registerAllCustomFonts();
    // Android back button: close panel → leave read mode → back to library.
    const sub = CapApp.addListener('backButton', () => {
      const s = useStore.getState();
      if (s.panel !== 'none') s.setPanel(s.panel);
      else if (s.mode === 'play') s.setMode('edit');
      else if (s.selection.length) s.select([]);
      else if (s.screen === 'editor') { void s.flushSave(); useStore.setState({ screen: 'overview' }); }
      else if (s.screen === 'overview') s.closeJournal();
      else void CapApp.minimizeApp();
    });
    const pause = CapApp.addListener('pause', () => void useStore.getState().flushSave());
    const hide = () => document.visibilityState === 'hidden' && void useStore.getState().flushSave();
    document.addEventListener('visibilitychange', hide);
    return () => {
      void sub.then((h) => h.remove());
      void pause.then((h) => h.remove());
      void resume.then((h) => h.remove());
      window.removeEventListener('scrapbookInbox', onInbox);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  return (
    <>
      {screen === 'library' ? <Library /> : screen === 'overview' ? <JournalOverview /> : <Editor />}
      <UpdateBanner />
      <SnapshotHost />
      <RasterHost />
      {toast && <div className="toast">{toast}</div>}
      {busy && <div className="busy"><div className="busy-card"><span className="spinner" />{busy}</div></div>}
    </>
  );
}
