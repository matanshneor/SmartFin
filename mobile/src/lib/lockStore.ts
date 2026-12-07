/**
 * The lock's switch as this phone keeps it, and the asking itself. The rules
 * are in `lock.ts`. Forgotten when someone signs in or out, like `prefs.ts`:
 * the next person on this phone starts unlocked.
 */
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { LOCK_TEXT, lockKind, type LockKind } from './lock';

const KEY = 'sf_lock';
let on = false;
let reading: Promise<void> | null = null;
const listeners = new Set<() => void>();

async function read(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if ((await SecureStore.getItemAsync(KEY)) === '1') on = true;
  } catch {
    // Unreadable: the same as off
  }
}

/** Reads it, once: before the first screen, so a locked app never shows itself first. */
export function loadLock(): Promise<void> {
  reading ??= read();
  return reading;
}

export const lockOn = () => on;

export function subscribeLock(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function set(next: boolean) {
  on = next;
  listeners.forEach((listener) => listener());
  if (Platform.OS === 'web') return;
  (next ? SecureStore.setItemAsync(KEY, '1') : SecureStore.deleteItemAsync(KEY)).catch(() => {});
}

export function forgetLock(): void {
  if (on) set(false);
}

/** What this phone can recognise its owner by. */
export async function phoneLock(): Promise<LockKind> {
  if (Platform.OS === 'web') return 'none';
  try {
    const [types, level] = await Promise.all([
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    return lockKind(types, level !== LocalAuthentication.SecurityLevel.NONE);
  } catch {
    return 'none';
  }
}

/**
 * Asks the phone to recognise its owner: the face or the finger, and its own
 * code when that fails. A phone that has no lock of its own any more has
 * nothing to ask with, and opens.
 */
export async function recognise(): Promise<boolean> {
  if ((await phoneLock()) === 'none') return true;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: LOCK_TEXT.prompt, cancelLabel: LOCK_TEXT.cancel, disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/** The switch: either way, only for whoever the phone recognises. True when it changed. */
export async function switchLock(next: boolean): Promise<boolean> {
  if ((await phoneLock()) === 'none') {
    if (!next) set(false);
    return !next;
  }
  if (!(await recognise())) return false;
  set(next);
  return true;
}
