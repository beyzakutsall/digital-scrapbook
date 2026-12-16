// Last frames of live magic boxes. A box runs in a sealed iframe, so it can't be
// photographed from outside; instead it is asked for a picture of itself, which stands in
// for it while its page turns.

type Requester = () => void;

const live = new Map<string, Requester>();
const frames = new Map<string, HTMLImageElement>();
const listeners = new Set<(id: string) => void>();

/** A box registers how to ask it for a frame (and unregisters when it goes away). */
export function registerFrameSource(layerId: string, ask: Requester) {
  live.set(layerId, ask);
  return () => {
    if (live.get(layerId) === ask) live.delete(layerId);
  };
}

/** A box answered with a picture of itself. */
export function storeFrame(layerId: string, dataUrl: string) {
  const img = new Image();
  img.onload = () => {
    frames.set(layerId, img);
    listeners.forEach((f) => f(layerId));
  };
  img.src = dataUrl;
}

/** Ask every live box for a fresh picture. */
export function requestFrames() {
  for (const ask of live.values()) ask();
}

export const lastFrame = (layerId: string) => frames.get(layerId) ?? null;

export function onFrame(fn: (id: string) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
