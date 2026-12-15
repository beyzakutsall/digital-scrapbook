import type { Layer } from '../model/types';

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
