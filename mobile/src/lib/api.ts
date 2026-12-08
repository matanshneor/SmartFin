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
  /**
   * How long a read (`GET`) may wait for its answer, in milliseconds, before
   * it counts as "no connection". Default `READ_TIMEOUT_MS`.
   */
  readTimeoutMs?: number;
};

/**
 * A read that has had no answer by now is treated as no connection (8.12.2026).
 * Without it the phone waited as long as iOS lets a request hang (about a
 * minute) on a network that is there but carries nothing: a lift, a car park,
 * a weak signal. The screen sat on its skeleton instead of saying "no
 * connection" with a retry button. Pages answer in well under a second.
 *
 * Only reads. A write that runs out of time may still have been carried out
 * on the server, and "no connection" would invite saving it a second time: a
 * transaction recorded twice. Writes keep the system's own limit.
 */
export const READ_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  status: number;
  /** `network`: the request never got an answer. */
  kind: 'network' | 'signed-out' | 'update-required' | 'refused' | 'server';
  /**
   * What the server sent with the refusal. A 409 is often a question to ask
   * (`needs_confirm`, `needs_choice`), not a failure. `null` when the answer
   * was not JSON at all: a proxy's error page, so nothing is known about
   * whether the request was carried out.
   */
  data: Record<string, unknown> | null;

  constructor(message: string, status: number, kind: ApiError['kind'], data: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.data = data;
  }
}

export const MESSAGES = {
  network: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.',
  server: 'אירעה שגיאה בשרת. נסו שוב בעוד כמה רגעים.',
  signedOut: 'ההתחברות הסתיימה — יש להתחבר מחדש',
};

/**
 * What to say when something asked of the server failed: the server's own
 * sentence when it sent one (a refusal, with its reason), the app's when
 * there was no connection, and otherwise `fallback`, which names what failed.
 * The general "אירעה שגיאה בשרת" says less than the fallback does.
 */
export function failureText(e: Pick<ApiError, 'kind' | 'message' | 'data'> | null, fallback: string): string {
  if (e?.kind === 'network') return e.message;
  const said = e?.data?.error;
  return typeof said === 'string' && said ? said : fallback;
}

export type Api = ReturnType<typeof createApi>;

export function createApi(options: ApiOptions) {
  const { baseUrl, client, store } = options;
  const doFetch = options.fetch ?? fetch;
  const readTimeoutMs = options.readTimeoutMs ?? READ_TIMEOUT_MS;

  // Requests run in parallel, and each answer may carry a renewed session.
  // Writes to the store go through one queue, in the order the answers came,
  // so an older answer can never overwrite a newer one's session.
  let writes: Promise<void> = Promise.resolve();
  const queue = (write: () => Promise<void>) => {
    writes = writes.then(write, write);
    return writes;
  };

  // Counts the times this phone's session ended. An answer to a request sent
  // before the last of them may still carry a renewed session; keeping it
  // would sign the phone back in after its owner signed out.
  let ended = 0;
  const end = () => {
    ended++;
    return queue(() => store.clear());
  };

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    await writes;
    const session = await store.get();
    const sentIn = ended;
    const headers: Record<string, string> = { 'X-SF-Client': client, Accept: 'application/json' };
    if (session) headers.Authorization = `Bearer ${session}`;
    // A file goes as a form, and the form writes its own content type: the
    // line between its parts is in it
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && !form) headers['Content-Type'] = 'application/json';

    // A read gives up after `readTimeoutMs`; the body counts too, so the
    // clock stops only once the answer has been read (`finally` below)
    const abort = method === 'GET' && typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    const timer = abort
      ? setTimeout(() => {
          timedOut = true;
          abort.abort();
        }, readTimeoutMs)
      : null;
    try {
      let response: Response;
      try {
        response = await doFetch(baseUrl + path, {
          method,
          headers,
          body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
          // The session lives in the Keychain, never in a cookie jar
          credentials: 'omit',
          ...(abort ? { signal: abort.signal } : {}),
        });
      } catch {
        throw new ApiError(MESSAGES.network, 0, 'network');
      }

      const renewed = response.headers.get('X-SF-Session');
      if (renewed === '') {
        await end();
      } else if (renewed !== null && sentIn === ended) {
        await queue(() => store.set(renewed));
      }

      let data: any = null;
      try {
        data = await response.json();
      } catch {
        // Not JSON: a proxy's error page, or an empty body. Or the read ran out
        // of time halfway through the body: that is no answer at all
        if (timedOut) throw new ApiError(MESSAGES.network, 0, 'network');
      }

      if (response.ok) return data as T;

      const sent: Record<string, unknown> | null = data !== null && typeof data === 'object' && !Array.isArray(data) ? data : null;
      const message = typeof data?.error === 'string' && data.error ? data.error : MESSAGES.server;
      if (response.status === 426) {
        options.onUpdateRequired?.({ message, storeUrl: data?.store_url ?? null });
        throw new ApiError(message, 426, 'update-required', sent);
      }
      // A wrong password is also a 401, but there was no session to end
      if (response.status === 401 && session) {
        // Only the session that was refused is ended: after a new sign-in, a
        // late 401 for the old one says nothing about the new one
        if (sentIn === ended) {
          await end();
          options.onSignedOut?.();
        }
        throw new ApiError(message || MESSAGES.signedOut, 401, 'signed-out', sent);
      }
      throw new ApiError(message, response.status, response.status >= 500 ? 'server' : 'refused', sent);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
    /** `body`: only where the server asks for one (deleting the account sends the password). */
    delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),
    /** A file, sent as a form (`multipart/form-data`). */
    upload: <T>(path: string, form: FormData) => request<T>('POST', path, form),

    signIn: (identifier: string, password: string) =>
      request<{ status: 'ok'; user: AppUser }>('POST', '/api/auth/login', { identifier, password }),

    /** Opens an account; `signed_in: false` when the account exists but no session opened. `needs_code`: the email holds a code to type. */
    signUp: (body: Record<string, string>) =>
      request<{ status: 'ok'; signed_in: boolean; user?: AppUser; message?: string; needs_code?: boolean; email?: string | null }>(
        'POST', '/api/auth/signup', body),

    /** The code from the sign-up email: confirms the account and signs in. */
    verifyCode: (email: string, code: string) =>
      request<{ status: 'ok'; user: AppUser }>('POST', '/api/auth/verify', { email, code }),

    /** Sign in with Apple / Google: an ID token from the system's sheet. `needs_profile`: a first sign-in, which answers one short screen. */
    oauth: (provider: 'apple' | 'google', idToken: string, nonce: string, name: string) =>
      request<{ status: 'ok'; user: AppUser; needs_profile: boolean }>('POST', '/api/auth/oauth', {
        provider, id_token: idToken, nonce, name,
      }),

    /** The short screen after a first Apple / Google sign-in: name, phone, optional family code. */
    completeProfile: (body: { first_name: string; last_name: string; phone: string; invite_code: string }) =>
      request<{ status: 'ok'; user: AppUser }>('POST', '/api/auth/complete-profile', body),

    /** Sends the sign-up code again. Always answers "ok". */
    resendCode: (email: string) => request<{ status: 'ok' }>('POST', '/api/auth/resend', { email }),

    /** Always ends the session on this phone, even when the server can't be reached. */
    async signOut() {
      try {
        await request('POST', '/api/auth/logout', {});
      } finally {
        await end();
      }
    },

    hasSession: async () => Boolean(await store.get()),
  };
}

export type AppUser = { name: string; avatar_initial: string };
