/**
 * The one place the app talks to the server (see `docs/app-api.md`).
 *
 * Nothing here knows about React or about the phone: the session store and
 * `fetch` are handed in, so the rules can be tested as plain code.
 *
 * The rules:
 * - every request says who it is (`X-SF-Client`) and carries the session
 * - a response's `X-SF-Session` replaces the session; an empty one ends it
 * - a 401 ends the session; a 426 means this version is too old
 * - every failure becomes an `ApiError` with a sentence in Hebrew to show
 */

export type SessionStore = {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  clear(): Promise<void>;
};

export type ApiOptions = {
  baseUrl: string;
  /** `ios/1.0.0` */
  client: string;
  store: SessionStore;
  fetch?: typeof fetch;
  /** The session ended on the server: show the sign-in screen. */
  onSignedOut?: () => void;
  /** This version is too old to be served. */
  onUpdateRequired?: (info: { message: string; storeUrl: string | null }) => void;
};

export class ApiError extends Error {
  status: number;
  /** `network`: the request never got an answer. */
  kind: 'network' | 'signed-out' | 'update-required' | 'refused' | 'server';

  constructor(message: string, status: number, kind: ApiError['kind']) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
  }
}

export const MESSAGES = {
  network: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.',
  server: 'אירעה שגיאה בשרת. נסו שוב בעוד כמה רגעים.',
  signedOut: 'ההתחברות הסתיימה — יש להתחבר מחדש',
};

export type Api = ReturnType<typeof createApi>;

export function createApi(options: ApiOptions) {
  const { baseUrl, client, store } = options;
  const doFetch = options.fetch ?? fetch;

  // Requests run in parallel, and each answer may carry a renewed session.
  // Writes to the store go through one queue, in the order the answers came,
  // so an older answer can never overwrite a newer one's session.
  let writes: Promise<void> = Promise.resolve();
  const queue = (write: () => Promise<void>) => {
    writes = writes.then(write, write);
    return writes;
  };

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    await writes;
    const session = await store.get();
    const headers: Record<string, string> = { 'X-SF-Client': client, Accept: 'application/json' };
    if (session) headers.Authorization = `Bearer ${session}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await doFetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // The session lives in the Keychain, never in a cookie jar
        credentials: 'omit',
      });
    } catch {
      throw new ApiError(MESSAGES.network, 0, 'network');
    }

    const renewed = response.headers.get('X-SF-Session');
    if (renewed !== null) {
      await queue(() => (renewed ? store.set(renewed) : store.clear()));
    }

    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: a proxy's error page, or an empty body
    }

    if (response.ok) return data as T;

    const message = typeof data?.error === 'string' && data.error ? data.error : MESSAGES.server;
    if (response.status === 426) {
      options.onUpdateRequired?.({ message, storeUrl: data?.store_url ?? null });
      throw new ApiError(message, 426, 'update-required');
    }
    // A wrong password is also a 401, but there was no session to end
    if (response.status === 401 && session) {
      await queue(() => store.clear());
      options.onSignedOut?.();
      throw new ApiError(message || MESSAGES.signedOut, 401, 'signed-out');
    }
    throw new ApiError(message, response.status, response.status >= 500 ? 'server' : 'refused');
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
    delete: <T>(path: string) => request<T>('DELETE', path),

    signIn: (identifier: string, password: string) =>
      request<{ status: 'ok'; user: AppUser }>('POST', '/api/auth/login', { identifier, password }),

    /** Always ends the session on this phone, even when the server can't be reached. */
    async signOut() {
      try {
        await request('POST', '/api/auth/logout', {});
      } finally {
        await queue(() => store.clear());
      }
    },

    hasSession: async () => Boolean(await store.get()),
  };
}

export type AppUser = { name: string; avatar_initial: string };
