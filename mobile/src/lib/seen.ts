/**
 * Whether someone has ever signed in on this phone. Kept apart from
 * `prefs.ts`, which is forgotten at every sign-out: this one stays, so the
 * welcome screen is shown once, to a new phone.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'sf_seen';
let seen = false;
let reading: Promise<void> | null = null;

async function read(): Promise<void> {
  try {
    const value = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    if (value === '1') seen = true;
  } catch {
    // Unreadable: the same as a new phone
  }
}

/** Reads it, once. */
export function loadSeen(): Promise<void> {
  reading ??= read();
  return reading;
}

export const hasSeen = () => seen;

export function markSeen(): void {
  if (seen) return;
  seen = true;
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, '1');
  else SecureStore.setItemAsync(KEY, '1').catch(() => {});
}
