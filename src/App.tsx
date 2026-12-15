import { useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { useStore } from './state/store';
import { Library } from './library/Library';
import { Editor } from './editor/Editor';
import { JournalOverview } from './overview/JournalOverview';
import { registerAllCustomFonts } from './lib/assets';

export default function App() {
  const screen = useStore((s) => s.screen);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    void useStore.getState().boot();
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
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  return (
    <>
      {screen === 'library' ? <Library /> : screen === 'overview' ? <JournalOverview /> : <Editor />}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
