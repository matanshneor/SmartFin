/**
 * What the screens last showed, kept in memory so a screen seen before is
 * drawn at once and brought up to date behind the scenes.
 *
 * Nothing here knows about React or the network: the fetch and the clock are
 * handed in. In memory only, never on disk: it holds a family's finances, and
 * it is forgotten on sign-out and when the app is closed.
 */

type Entry = { data: unknown; at: number; stale: boolean };

export type ScreenCache = ReturnType<typeof createScreenCache>;

export function createScreenCache({ freshMs = 15_000, now = Date.now }: { freshMs?: number; now?: () => number } = {}) {
  const entries = new Map<string, Entry>();
  const flights = new Map<string, Promise<unknown>>();
  const listeners = new Set<() => void>();
  let revision = 0;
  let saves = 0;
  // Raised by `clear`: an answer asked for before it belongs to whoever was
  // signed in then, and is dropped
  let epoch = 0;

  const changed = () => {
    revision++;
    listeners.forEach((listener) => listener());
  };

  const isFresh = (path: string) => {
    const entry = entries.get(path);
    return Boolean(entry && !entry.stale && now() - entry.at < freshMs);
  };

  return {
    peek<T>(path: string): T | undefined {
      return entries.get(path)?.data as T | undefined;
    },

    isFresh,

    /**
     * The screen's data: what is held when it is fresh, otherwise asked for.
     * Two callers asking for the same address share one request.
     */
    load<T>(path: string, fetch: () => Promise<T>, force = false): Promise<T> {
      if (!force && isFresh(path)) return Promise.resolve(entries.get(path)!.data as T);
      const flying = flights.get(path);
      if (flying) return flying as Promise<T>;
      const asked = epoch;
      const flight = fetch().then(
        (data) => {
          if (flights.get(path) === flight) flights.delete(path);
          if (asked === epoch) {
            entries.set(path, { data, at: now(), stale: false });
            changed();
          }
          return data;
        },
        (error) => {
          if (flights.get(path) === flight) flights.delete(path);
          throw error;
        },
      );
      flights.set(path, flight);
      return flight;
    },

    /** Something was saved: everything held may be out of date. Still shown, asked again. */
    invalidate() {
      saves++;
      entries.forEach((entry) => {
        entry.stale = true;
      });
      changed();
    },

    /**
     * How many times something was saved. For what is shown from outside this
     * cache (the results of a search): a new number means "ask again".
     */
    saves: () => saves,

    /** Another person, or nobody, is signed in now: forget everything. */
    clear() {
      epoch++;
      entries.clear();
      flights.clear();
      changed();
    },

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    revision: () => revision,
  };
}

/** The app's one cache. */
export const screens = createScreenCache();
