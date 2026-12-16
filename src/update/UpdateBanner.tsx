import { useEffect, useState } from 'react';
import { applyNow, getUpdateState, onUpdateState, type UpdateState } from './ota';

/** A small pill that appears when a downloaded update is waiting. */
export function UpdateBanner() {
  const [st, setSt] = useState<UpdateState>(getUpdateState());
  const [hidden, setHidden] = useState(false);
  useEffect(() => onUpdateState((s) => { setSt(s); setHidden(false); }), []);
  if (hidden) return null;
  if (st.kind === 'downloading') {
    return <div className="update-pill quiet">Updating… {st.pct}%</div>;
  }
  if (st.kind !== 'ready') return null;
  return (
    <div className="update-pill">
      <span>✨ Yeni sürüm hazır</span>
      <button onClick={() => void applyNow()}>Yeniden başlat</button>
      <button className="x" onClick={() => setHidden(true)} aria-label="Sonra">×</button>
    </div>
  );
}
