import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { ApiError, MESSAGES } from './api';
import { useAuth } from './auth';
import { screens } from './cache';
import { tabsToWarm, warmInTurn } from './warm';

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
    const started = Date.now();
    await ask(true);
    // The answer often comes in a fifth of a second: the wheel would only
    // flicker, and a refresh nobody sees looks like none (Matan, 9.12)
    const left = REFRESH_SHOWN_MS - (Date.now() - started);
    if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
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

/**
 * Once `ready` (the home screen is up), asks for the other tabs ahead, one at
 * a time, so the first visit to each is immediate (`warm.ts`). Once per time
 * the screen is mounted: after a sign-in the screen mounts again.
 */
export function useWarmTabs(ready: boolean) {
  const { api, status } = useAuth();
  const done = useRef(false);
  const signedIn = useRef(status === 'signed-in');
  signedIn.current = status === 'signed-in';
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    let alive = true;
    // A moment after the home screen is drawn, so it has the connection to itself
    const timer = setTimeout(() => {
      warmInTurn(
        tabsToWarm(),
        (path) => screens.peek(path) !== undefined,
        (path) => screens.load(path, () => api.get(path)),
        () => alive && signedIn.current,
      ).catch(() => {});
    }, WARM_AFTER_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ready, api]);
}

const WARM_AFTER_MS = 400;

/** The least time the pull-to-refresh wheel is shown. */
const REFRESH_SHOWN_MS = 700;
