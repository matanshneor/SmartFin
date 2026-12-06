/**
 * The look and the text size chosen on this phone (`lib/display.ts`): read once
 * when the app opens (the splash screen waits for it, so a dark choice does not
 * flash white first), applied, and remembered when changed.
 *
 * The look goes to the phone itself (`Appearance.setColorScheme`), so
 * `useColorScheme`, and with it every colour of `theme.ts`, the keyboard and
 * the system's own windows all follow it; "לפי הטלפון" hands it back.
 */
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

import { readSize, readTheme, schemeFor, SIZE_KEY, textScale, THEME_KEY, type TextSize, type ThemeChoice } from './display';

type State = { theme: ThemeChoice; size: TextSize; ready: boolean };

let state: State = { theme: 'light', size: 'normal', ready: false };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const store = Platform.OS === 'web'
  ? {
      get: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
      set: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
    }
  : {
      get: (key: string) => SecureStore.getItemAsync(key),
      set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    };

const apply = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Once, when the app opens. A phone that cannot read its storage stays light, at the regular size. */
export function loadDisplay(): Promise<void> {
  loading ??= Promise.all([store.get(THEME_KEY), store.get(SIZE_KEY)]).then(
    ([theme, size]) => {
      const choice = readTheme(theme);
      Appearance.setColorScheme(schemeFor(choice));
      apply({ theme: choice, size: readSize(size), ready: true });
    },
    () => {
      Appearance.setColorScheme('light');
      apply({ ready: true });
    },
  );
  return loading;
}

export function useDisplay(): State {
  return useSyncExternalStore(subscribe, () => state);
}

/** How much larger every text is: what `T` multiplies its size by. */
export function useTextScale(): number {
  return textScale(useDisplay().size);
}

export function chooseTheme(theme: ThemeChoice) {
  Appearance.setColorScheme(schemeFor(theme));
  apply({ theme });
  // Not remembered: for this opening only, as the site does without storage
  store.set(THEME_KEY, theme).catch(() => {});
}

export function chooseTextSize(size: TextSize) {
  apply({ size });
  store.set(SIZE_KEY, size).catch(() => {});
}
