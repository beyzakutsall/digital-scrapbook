import type { Corner, Layer } from '../model/types';

const CORNERS: [Corner, number, number][] = [['tl', 0, 0], ['tr', 1, 0], ['bl', 0, 1], ['br', 1, 1]];
const curlable = (l: Layer) => (l.kind === 'image' && !l.fastener) || l.kind === 'shape' || l.kind === 'group';

/** Draws selection boxes and, for a single unlocked layer, the scale/rotate/width handles.
 *  Lives inside the zoomed stage, so sizes are divided by zoom to stay finger-sized. */
export function SelectionOverlay({ layers, zoom }: { layers: Layer[]; zoom: number }) {
  if (!layers.length) return null;
  const single = layers.length === 1 ? layers[0] : null;
  const hs = 34 / zoom;   // handle hit size
  const bw = 2 / zoom;    // border width
  return (
    <>
      {layers.map((l) => {
        const w = l.w * l.t.scale, h = l.h * l.t.scale;
        const showHandles = single && !l.locked;
        const resizable = l.kind === 'text' || l.kind === 'shape' || l.kind === 'module';
        return (
          <div
            key={l.id}
            className={`sel-box ${l.locked ? 'locked' : ''}`}
            style={{
              left: 0, top: 0, width: w, height: h, borderWidth: bw,
              transform: `translate(${l.t.x - w / 2}px, ${l.t.y - h / 2}px) rotate(${l.t.rotation}deg)`,
            }}
          >
            {showHandles && (
              <>
                {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => (
                  <div
                    key={`${u}${v}`} data-handle="scale" className="handle handle-scale"
                    style={{ width: hs, height: hs, left: u * w - hs / 2, top: v * h - hs / 2, borderWidth: bw }}
                  />
                ))}
                <div className="rot-stem" style={{ left: w / 2 - bw / 2, top: -46 / zoom, width: bw, height: 46 / zoom }} />
                <div
                  data-handle="rotate" className="handle handle-rotate"
                  style={{ width: hs, height: hs, left: w / 2 - hs / 2, top: -46 / zoom - hs, borderWidth: bw }}
                >
                  <svg viewBox="0 0 24 24" width="60%" height="60%"><path d="M17.6 6.4A8 8 0 1 0 20 12h-2.2a5.8 5.8 0 1 1-1.7-4.1L13.5 10.5H20V4z" fill="currentColor" /></svg>
                </div>
                {curlable(l) && w * zoom > 140 && h * zoom > 140 && CORNERS.map(([c, u, v]) => {
                  const cur = l.material?.curl?.corner === c ? l.material.curl.size * l.t.scale : 0;
                  const off = Math.max(hs * 1.3, cur * 0.92);
                  return (
                    <div
                      key={c} data-handle="curl" data-corner={c} className={`handle handle-curl ${cur ? 'on' : ''}`} title="Köşeyi kıvır"
                      style={{ width: hs * 0.8, height: hs * 0.8, left: (u ? w - off : off) - hs * 0.4, top: (v ? h - off : off) - hs * 0.4, borderWidth: bw }}
                    >
                      <svg viewBox="0 0 10 10" width="70%" height="70%" style={{ transform: `scale(${u ? -1 : 1}, ${v ? -1 : 1})` }}><path d="M1 1 L9 1 L1 9 Z" fill="currentColor" opacity=".8" /></svg>
                    </div>
                  );
                })}
                {l.kind !== 'ink' && (
                  <div
                    data-handle="lift" className="handle handle-lift" title="Yükseklik: yukarı çek"
                    style={{ width: hs, height: hs, left: w / 2 - hs / 2, top: h + 20 / zoom, borderWidth: bw }}
                  >
                    <svg viewBox="0 0 24 24" width="62%" height="62%"><path d="M12 3l5 5h-3.2v8H17l-5 5-5-5h3.2V8H7z" fill="currentColor" /></svg>
                  </div>
                )}
                {resizable && [0, 1].map((u) => (
                  <div
                    key={`w${u}`} data-handle="width" className="handle handle-width"
                    style={{ width: hs * 0.55, height: hs * 1.2, left: u * w - (hs * 0.55) / 2, top: h / 2 - (hs * 1.2) / 2, borderWidth: bw }}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
