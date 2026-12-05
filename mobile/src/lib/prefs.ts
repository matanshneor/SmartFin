/**
 * The small things this phone remembers between openings of the app. Today
 * one: the category used last for each type, which a new transaction opens on
 * (the site keeps the same in `localStorage`, `sf_last_cat_<type>`).
 *
 * Forgotten when someone signs in or out: the next person on this phone
 * starts with nothing of the one before.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'sf_last_cat';

let held: Record<string, string> = {};

const store = Platform.OS === 'web'
  ? {
      get: async () => globalThis.localStorage?.getItem(KEY) ?? null,
      set: async (value: string) => globalThis.localStorage?.setItem(KEY, value),
      clear: async () => globalThis.localStorage?.removeItem(KEY),
    }
  : {
      get: () => SecureStore.getItemAsync(KEY),
      set: (value: string) => SecureStore.setItemAsync(KEY, value),
      clear: () => SecureStore.deleteItemAsync(KEY),
    };

/** Reads what was kept. Until it has, nothing is remembered; a failure is the same as nothing. */
export async function loadPrefs(): Promise<void> {
  try {
    const raw = await store.get();
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') held = { ...parsed, ...held };
  } catch {
    // Nothing kept, or unreadable: a new transaction opens with no category
  }
}

export function lastCategory(type: string): string | null {
  return held[type] ?? null;
}

export function rememberCategory(type: string, id: string): void {
  if (held[type] === id) return;
  held = { ...held, [type]: id };
  store.set(JSON.stringify(held)).catch(() => {});
}

export async function forgetPrefs(): Promise<void> {
  held = {};
  try {
    await store.clear();
  } catch {
    // Already gone
  }
}
