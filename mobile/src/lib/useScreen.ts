import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { ApiError, MESSAGES } from './api';
import { useAuth } from './auth';
import { screens } from './cache';

export type ScreenState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; data: T }
  /**
   * `status`: the server's answer, `0` when there was none. `redirect`: where a
   * 409 says to go instead (a family that has not finished onboarding).
   */
  | { kind: 'error'; message: string; status: number; redirect: string | null };

/**
 * One screen's data: one call to `/api/screens/…`, through the cache.
 *
 * A screen seen before is shown at once from what is held, and asked for
 * again behind it: when it comes into view, when something was saved, on pull
 * to refresh. A refresh that fails leaves the screen as it is; `offline` says
 * so when the reason is the connection.
 */
export function useScreen<T>(path: string) {
  const { api } = useAuth();
  const revision = useSyncExternalStore(screens.subscribe, screens.revision, screens.revision);
  const [failure, setFailure] = useState<{
    path: string; message: string; network: boolean; status: number; redirect: string | null;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const focused = useRef(false);

  const ask = useCallback(
    async (force: boolean) => {
      try {
        await screens.load(path, () => api.get<T>(path), force);
        setFailure((held) => (held?.path === path ? null : held));
      } catch (e) {
        // A signed-out answer moves to the sign-in screen by itself
        if (e instanceof ApiError && e.kind === 'signed-out') return;
        setFailure({
          path,
          message: e instanceof ApiError ? e.message : MESSAGES.server,
          network: e instanceof ApiError && e.kind === 'network',
          status: e instanceof ApiError ? e.status : 0,
          redirect: e instanceof ApiError ? redirectOf(e) : null,
        });
      }
    },
    [api, path],
  );

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      ask(false);
      return () => {
        focused.current = false;
      };
    }, [ask]),
  );

  // Something was saved while this screen is the one in view
  useEffect(() => {
    if (focused.current && screens.peek(path) !== undefined && !screens.isFresh(path)) ask(false);
    // `revision` is the trigger; `ask` changes only with the address, which the focus effect covers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await ask(true);
    setRefreshing(false);
  }, [ask]);

  const data = screens.peek<T>(path);
  const failed = failure?.path === path ? failure : null;
  const state: ScreenState<T> =
    data !== undefined ? { kind: 'ready', data }
      : failed ? { kind: 'error', message: failed.message, status: failed.status, redirect: failed.redirect }
        : { kind: 'loading' };

  return {
    state,
    refreshing,
    refresh,
    retry: () => {
      setFailure(null);
      ask(true);
    },
    /** What is shown may be old: the last attempt to refresh it found no connection. */
    offline: data !== undefined && Boolean(failed?.network),
  };
}

/** Where a 409 sends the screen instead, when it says. */
export function redirectOf(e: ApiError): string | null {
  return e.status === 409 && typeof e.data?.redirect === 'string' ? e.data.redirect : null;
}

/** Asks for a screen before it is opened, so opening it is immediate. Failures are silent. */
export function usePrefetch() {
  const { api } = useAuth();
  return useCallback(
    (path: string) => {
      screens.load(path, () => api.get(path)).catch(() => {});
    },
    [api],
  );
}
