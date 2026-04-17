/**
 * Haptic vocabulary — small set of named gestures used consistently across the app.
 * Treat these like a musical scale: pick one per meaningful moment, never mix.
 * iOS only (expo-haptics is a no-op on web; Android has coarser support).
 */
import * as Haptics from 'expo-haptics';

type HapticKey =
  | 'tap'            // UI affordance press
  | 'select'         // selecting a pill/segment
  | 'start'          // starting a timer or session
  | 'stop'           // stopping/pausing
  | 'confirm'        // saving, submitting
  | 'success'        // session saved, topic advanced color
  | 'warning'        // nearing red, about-to-lose-streak
  | 'error'          // failed save, bad input
  | 'crown';         // earned a crown — the rarest, most rewarding

const isIOS = process.env.EXPO_OS === 'ios';

const map: Record<HapticKey, () => Promise<void>> = {
  tap:     () => Haptics.selectionAsync(),
  select:  () => Haptics.selectionAsync(),
  start:   () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  stop:    () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  confirm: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error:   () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  crown:   async () => {
    // Layered: rigid + success. Feels like seating a medallion into a socket.
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
    await new Promise((r) => setTimeout(r, 80));
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  },
};

export function haptic(key: HapticKey): void {
  if (!isIOS) return;
  void map[key]().catch(() => {}); // never throw from haptics
}
