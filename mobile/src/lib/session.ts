/**
 * Where the session is kept on the phone: the Keychain (iOS) or the Keystore
 * (Android), through `expo-secure-store`. In a browser, where the app runs
 * only for development, it is `localStorage`.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { SessionStore } from './api';

const KEY = 'sf_session';

const web: SessionStore = {
  get: async () => globalThis.localStorage?.getItem(KEY) ?? null,
  set: async (value) => globalThis.localStorage?.setItem(KEY, value),
  clear: async () => globalThis.localStorage?.removeItem(KEY),
};

const native: SessionStore = {
  get: () => SecureStore.getItemAsync(KEY),
  // Readable after the first unlock, so a notification can refresh data in
  // the background; never copied to another device with a backup
  set: (value) =>
    SecureStore.setItemAsync(KEY, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

export const sessionStore: SessionStore = Platform.OS === 'web' ? web : native;
