import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from '../storage/backend';
import { useStore } from '../state/store';

export type HapticKind = 'tick' | 'light' | 'medium' | 'heavy' | 'success' | 'warning';

let last = 0;

/** Short physical feedback. Silently does nothing on devices without a vibration motor. */
export function haptic(kind: HapticKind = 'light') {
  if (!useStore.getState().settings.haptics) return;
  const now = performance.now();
  if (now - last < 25) return; // don't buzz continuously
  last = now;
  if (!isNative) {
    navigator.vibrate?.(kind === 'tick' ? 5 : kind === 'heavy' ? 25 : 12);
    return;
  }
  void (async () => {
    try {
      if (kind === 'tick') await Haptics.selectionChanged();
      else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
      else if (kind === 'warning') await Haptics.notification({ type: NotificationType.Warning });
      else {
        const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
        await Haptics.impact({ style });
      }
    } catch { /* no motor */ }
  })();
}

export function hapticSelectionStart() {
  if (isNative && useStore.getState().settings.haptics) void Haptics.selectionStart().catch(() => undefined);
}

/** How far (screen px) a gesture travels between two ticks at a slow pace. Faster = finer ticks. */
export const TICK_TABLE = {
  curl: 26,      // peeling a corner
  lift: 14,      // raising a piece off the page
  knife: 60,     // craft knife through card
  handle: 40,    // dragging a cut handle
} as const;

/** Counts travel and gives a light tick every so often; speed is px per ms. */
export function tickMeter(kind: keyof typeof TICK_TABLE) {
  let acc = 0;
  return (dist: number, speed: number) => {
    acc += dist;
    const step = TICK_TABLE[kind] / (1 + Math.min(2, speed * 0.8));
    if (acc >= step) {
      acc = 0;
      haptic(speed > 1.2 ? 'light' : 'tick');
    }
  };
}
