/**
 * Crash reports from the app to Sentry (Matan, 9.12.2026), like the server's.
 *
 * What goes: the error and where in the code, the app's version, the phone's
 * model and system. What never goes: who is signed in (no user, no IP), what
 * is on the screen (no screenshots, no view tree), the console, and what a
 * request asked for: an address keeps its path, its query (a search's words,
 * a month) is cut off.
 *
 * Off without a DSN (`EXPO_PUBLIC_SENTRY_DSN` in `eas.json`) and in
 * development. Nothing here knows about React Native, so the rules are tested
 * as plain code; `init` takes the SDK's.
 */
export type Crumb = { category?: string; type?: string; data?: Record<string, unknown>; message?: string };

/** A breadcrumb as it may leave the phone, or `null` for none. */
export function keepCrumb(crumb: Crumb): Crumb | null {
  if (crumb.category === 'console') return null;
  if (crumb.type === 'http' || crumb.category === 'fetch' || crumb.category === 'xhr') {
    const data = { ...(crumb.data ?? {}) };
    if (typeof data.url === 'string') data.url = data.url.split(/[?#]/)[0];
    delete data['http.query'];
    delete data['http.fragment'];
    return { ...crumb, data };
  }
  return crumb;
}

/** The SDK's options; `null` when reports are off. */
export function crashOptions(dsn: string | undefined, dev: boolean) {
  if (!dsn || dev) return null;
  return {
    dsn,
    environment: 'production',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0,
    beforeBreadcrumb: (crumb: Crumb) => keepCrumb(crumb),
    beforeSend: <E extends { user?: unknown; request?: { url?: string; query_string?: unknown } }>(event: E): E => {
      delete event.user;
      if (event.request) {
        if (typeof event.request.url === 'string') event.request.url = event.request.url.split(/[?#]/)[0];
        delete event.request.query_string;
      }
      return event;
    },
  };
}
