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
