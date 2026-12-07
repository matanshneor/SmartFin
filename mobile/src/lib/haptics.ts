import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** The small tick under a finger: a tab, an arrow, a choice. Never an error if the phone can't. */
export function tick() {
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}

/** Something was saved. */
export function done() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Something was deleted: heavier than a save, and not an error. */
export function removed() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Something was refused. */
export function refused() {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
