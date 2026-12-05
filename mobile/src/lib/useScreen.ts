import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, MESSAGES } from './api';
import { useAuth } from './auth';

export type ScreenState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; data: T }
  | { kind: 'error'; message: string };

/**
 * One screen's data: one call to `/api/screens/…`.
 *
 * Asked again when the address changes, when the screen comes back into view
 * (quietly: what is shown stays until the new answer arrives), on pull to
 * refresh and on "try again". An answer to an address that is no longer the
 * one shown is dropped.
 */
export function useScreen<T>(path: string) {
  const { api } = useAuth();
  const [state, setState] = useState<ScreenState<T>>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const asked = useRef(0);
  const shown = useRef<string | null>(null);

  const load = useCallback(
    async (quiet: boolean) => {
      const mine = ++asked.current;
      if (!quiet) setState({ kind: 'loading' });
      try {
        const data = await api.get<T>(path);
        if (mine !== asked.current) return;
        shown.current = path;
        setState({ kind: 'ready', data });
      } catch (e) {
        if (mine !== asked.current) return;
        // A signed-out answer moves to the sign-in screen by itself
        if (e instanceof ApiError && e.kind === 'signed-out') return;
        // A quiet refresh that failed leaves what is on the screen alone
        if (quiet && shown.current === path) return;
        setState({ kind: 'error', message: e instanceof ApiError ? e.message : MESSAGES.server });
      }
    },
    [api, path],
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      // The first focus is the load above
      if (first.current) {
        first.current = false;
        return;
      }
      if (shown.current === path) load(true);
    }, [load, path]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  return { state, refreshing, refresh, retry: () => load(false) };
}
