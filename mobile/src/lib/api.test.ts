/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, createApi, failureText, MESSAGES, type SessionStore } from './api.ts';

function memoryStore(initial: string | null = null) {
  let value = initial;
  const store: SessionStore & { value: () => string | null } = {
    get: async () => value,
    set: async (next) => {
      value = next;
    },
    clear: async () => {
      value = null;
    },
    value: () => value,
  };
  return store;
}

type Call = { url: string; init: RequestInit };

function server(answer: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fake = (async (url: any, init: any) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { fake, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

function api(store: SessionStore, fake: typeof fetch, extra = {}) {
  return createApi({ baseUrl: 'https://example.test', client: 'ios/1.2.0', store, fetch: fake, ...extra });
}

const header = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name];

test('every request says who it is and carries the session', async () => {
  const { fake, calls } = server(() => json({ ok: true }));
  await api(memoryStore('abc'), fake).get('/api/frame');

  assert.equal(calls[0].url, 'https://example.test/api/frame');
  assert.equal(header(calls[0], 'X-SF-Client'), 'ios/1.2.0');
  assert.equal(header(calls[0], 'Authorization'), 'Bearer abc');
  assert.equal(calls[0].init.credentials, 'omit', 'the session must never ride on a cookie jar');
});

test('a guest sends no Authorization at all', async () => {
  const { fake, calls } = server(() => json({}));
  await api(memoryStore(), fake).get('/api/app/config');
  assert.equal(header(calls[0], 'Authorization'), undefined);
});

test('signing in keeps the session the server handed back', async () => {
  const store = memoryStore();
  const { fake, calls } = server(() =>
    json({ status: 'ok', user: { name: 'דנה', avatar_initial: 'ד' } }, 200, { 'X-SF-Session': 'fresh' }),
  );

  const answer = await api(store, fake).signIn('dana@example.com', 'right');

  assert.equal(answer.user.name, 'דנה');
  assert.equal(store.value(), 'fresh');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { identifier: 'dana@example.com', password: 'right' });
});

test('a renewed session replaces the old one', async () => {
  const store = memoryStore('old');
  const { fake } = server(() => json({}, 200, { 'X-SF-Session': 'new' }));
  await api(store, fake).get('/api/screens/home');
  assert.equal(store.value(), 'new');
});

test('an answer without the header leaves the session alone', async () => {
  const store = memoryStore('kept');
  const { fake } = server(() => json({}));
  await api(store, fake).get('/api/screens/home');
  assert.equal(store.value(), 'kept');
});

test('an empty session header signs the phone out', async () => {
  const store = memoryStore('abc');
  const { fake } = server(() => json({ status: 'ok' }, 200, { 'X-SF-Session': '' }));
  await api(store, fake).post('/api/auth/logout');
  assert.equal(store.value(), null);
});

test('a wrong password is shown as the server worded it, and is not a sign-out', async () => {
  let signedOut = 0;
  const { fake } = server(() => json({ error: 'מייל/טלפון או סיסמה שגויים' }, 401));

  await assert.rejects(
    api(memoryStore(), fake, { onSignedOut: () => signedOut++ }).signIn('a@b.co', 'no'),
    (error: ApiError) => error.kind === 'refused' && error.message === 'מייל/טלפון או סיסמה שגויים',
  );
  assert.equal(signedOut, 0);
});

test('a 401 with a session ends it and says so', async () => {
  const store = memoryStore('dead');
  let signedOut = 0;
  const { fake } = server(() => json({ error: MESSAGES.signedOut }, 401));

  await assert.rejects(
    api(store, fake, { onSignedOut: () => signedOut++ }).get('/api/screens/home'),
    (error: ApiError) => error.kind === 'signed-out',
  );
  assert.equal(store.value(), null);
  assert.equal(signedOut, 1);
});

test('a 426 reports that an update is needed, with the store link', async () => {
  let told: unknown = null;
  const { fake } = server(() =>
    json({ error: 'צריך לעדכן את האפליקציה כדי להמשיך', update_required: true, store_url: 'https://apps.example/1' }, 426),
  );

  await assert.rejects(
    api(memoryStore('abc'), fake, { onUpdateRequired: (info: unknown) => (told = info) }).get('/api/frame'),
    (error: ApiError) => error.kind === 'update-required',
  );
  assert.deepEqual(told, { message: 'צריך לעדכן את האפליקציה כדי להמשיך', storeUrl: 'https://apps.example/1' });
});

test('no network is a sentence a person can read, not an exception', async () => {
  const fake = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;

  await assert.rejects(
    api(memoryStore('abc'), fake).get('/api/frame'),
    (error: ApiError) => error.kind === 'network' && error.message === MESSAGES.network,
  );
});

test('an error page that is not JSON still gives a readable message', async () => {
  const { fake } = server(() => new Response('<html>Bad gateway</html>', { status: 502 }));
  await assert.rejects(
    api(memoryStore('abc'), fake).get('/api/frame'),
    (error: ApiError) => error.kind === 'server' && error.message === MESSAGES.server && error.status === 502,
  );
});

test('signing out forgets the session even when the server cannot be reached', async () => {
  const store = memoryStore('abc');
  const fake = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;

  await assert.rejects(api(store, fake).signOut());
  assert.equal(store.value(), null);
});

test('parallel answers: the later renewal wins, in the order the answers came', async () => {
  const store = memoryStore('start');
  const release: Record<string, () => void> = {};
  const { fake } = server(
    ({ url }) =>
      new Promise<Response>((resolve) => {
        const name = url.endsWith('/a') ? 'a' : 'b';
        release[name] = () => resolve(json({}, 200, { 'X-SF-Session': `from-${name}` }));
      }),
  );
  const client = api(store, fake);

  const first = client.get('/a');
  const second = client.get('/b');
  await new Promise((r) => setTimeout(r, 5));
  release.b();
  await second;
  release.a();
  await first;

  assert.equal(store.value(), 'from-a');
});

test('an answer that arrives after signing out does not sign the phone back in', async () => {
  const store = memoryStore('abc');
  let releaseSlow = () => {};
  const { fake } = server(({ url }) =>
    url.endsWith('/api/auth/logout')
      ? json({ status: 'ok' }, 200, { 'X-SF-Session': '' })
      : new Promise<Response>((resolve) => {
          releaseSlow = () => resolve(json({}, 200, { 'X-SF-Session': 'renewed-too-late' }));
        }),
  );
  const client = api(store, fake);

  const slow = client.get('/api/screens/home');
  await new Promise((r) => setTimeout(r, 5));
  await client.signOut();
  releaseSlow();
  await slow;

  assert.equal(store.value(), null);
});

test('a late 401 for the previous session does not end the new one', async () => {
  const store = memoryStore('old');
  let signedOut = 0;
  let releaseSlow = () => {};
  const { fake } = server(({ url }) => {
    if (url.endsWith('/api/auth/logout')) return json({ status: 'ok' }, 200, { 'X-SF-Session': '' });
    if (url.endsWith('/api/auth/login')) return json({ status: 'ok', user: {} }, 200, { 'X-SF-Session': 'new' });
    return new Promise<Response>((resolve) => {
      releaseSlow = () => resolve(json({ error: MESSAGES.signedOut }, 401));
    });
  });
  const client = api(store, fake, { onSignedOut: () => signedOut++ });

  const slow = client.get('/api/screens/home');
  await new Promise((r) => setTimeout(r, 5));
  await client.signOut();
  await client.signIn('dana@example.com', 'right');
  releaseSlow();
  await assert.rejects(slow);

  assert.equal(store.value(), 'new');
  assert.equal(signedOut, 0);
});

test('a refusal carries what the server sent, so a 409 can be asked as a question', async () => {
  const { fake } = server(() => json({ needs_choice: true, later: 3 }, 409));
  await assert.rejects(api(memoryStore('abc'), fake).delete('/api/transactions/t1'), (e: ApiError) => {
    assert.equal(e.status, 409);
    assert.deepEqual(e.data, { needs_choice: true, later: 3 });
    return true;
  });
});

test('an answer that is not JSON says nothing about what happened: no data', async () => {
  const { fake } = server(() => new Response('<html>502</html>', { status: 502 }));
  await assert.rejects(api(memoryStore('abc'), fake).post('/api/transactions', {}), (e: ApiError) => {
    assert.equal(e.data, null);
    return true;
  });
});

test('a file goes as a form: its own content type, the session with it, the same refusals', async () => {
  const { fake, calls } = server((call) => (
    calls.length === 1 ? json({ amount: 12 }, 200, { 'X-SF-Session': 'renewed' }) : json({ error: 'גדול מדי' }, 413)
  ));
  const store = memoryStore('abc');
  const client = api(store, fake);
  const form = new FormData();
  form.append('image', new Blob(['x'], { type: 'image/jpeg' }), 'receipt.jpg');

  assert.deepEqual(await client.upload('/api/receipts/scan', form), { amount: 12 });

  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, form, 'the form itself is sent, not a text made of it');
  // Written by hand, it would lack the line between the parts and the server could not read the file
  assert.equal(header(calls[0], 'Content-Type'), undefined);
  assert.equal(header(calls[0], 'Authorization'), 'Bearer abc');
  assert.equal(header(calls[0], 'X-SF-Client'), 'ios/1.2.0');
  assert.equal(store.value(), 'renewed');

  await assert.rejects(client.upload('/api/receipts/scan', form), (e: ApiError) => e.status === 413 && e.message === 'גדול מדי');
});

test('a body that is not a file still goes as JSON', async () => {
  const { fake, calls } = server(() => json({}));
  await api(memoryStore('abc'), fake).post('/api/receipts/discard', { path: 'fam/a.jpg' });

  assert.equal(header(calls[0], 'Content-Type'), 'application/json');
  assert.equal(calls[0].init.body, '{"path":"fam/a.jpg"}');
});

test('a failure is told in the server\'s words, the connection\'s, or as what failed', async () => {
  const fallback = 'לא הצלחנו לייצא את החודש — נסו שוב';
  const failed = async (answer: () => Response | Promise<Response>) => {
    try {
      await api(memoryStore('abc'), server(answer).fake).get('/api/month-csv');
    } catch (e) {
      return e as ApiError;
    }
    throw new Error('the request was answered');
  };

  // A refusal with its reason: the reason is what the person can act on
  const limited = await failed(() => json({ error: 'יותר מדי ניסיונות בזמן קצר — נסו שוב בעוד דקה' }, 429));
  assert.equal(failureText(limited, fallback), 'יותר מדי ניסיונות בזמן קצר — נסו שוב בעוד דקה');
  // No connection: the app's own sentence about the connection
  const offline = await failed(() => Promise.reject(new TypeError('Network request failed')));
  assert.equal(failureText(offline, fallback), MESSAGES.network);
  // An answer with no sentence in it: "אירעה שגיאה בשרת" says less than what failed
  const page = await failed(() => new Response('<html>Bad Gateway</html>', { status: 502 }));
  assert.equal(page.message, MESSAGES.server);
  assert.equal(failureText(page, fallback), fallback);
  assert.equal(failureText(await failed(() => json({ error: '' }, 500)), fallback), fallback);
  assert.equal(failureText(await failed(() => json({ error: 500 }, 500)), fallback), fallback);
  assert.equal(failureText(null, fallback), fallback, 'something that was not an answer at all');
});

test('a delete sends a body only when given one (the account\'s password)', async () => {
  const { fake, calls } = server(() => json({ status: 'ok' }));
  const client = api(memoryStore('abc'), fake);
  await client.delete('/api/transactions/t1');
  await client.delete('/api/account', { password: 'pw' });
  assert.equal(calls[0].init.body, undefined);
  assert.equal(calls[1].init.method, 'DELETE');
  assert.equal(calls[1].init.body, JSON.stringify({ password: 'pw' }));
  assert.equal(header(calls[1], 'Content-Type'), 'application/json');
});

// A fetch that never answers on its own, and gives up when its signal fires,
// as the phone's does
function hanging() {
  const calls: Call[] = [];
  const fake = ((url: any, init: any) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Promise<Response>((_, reject) => {
      const signal: AbortSignal | undefined = init?.signal;
      signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
  }) as typeof fetch;
  return { fake, calls };
}

test('a read with no answer gives up and says there is no connection', async () => {
  const { fake } = hanging();
  const started = Date.now();
  await assert.rejects(
    api(memoryStore('abc'), fake, { readTimeoutMs: 30 }).get('/api/screens/home'),
    (e: any) => e instanceof ApiError && e.kind === 'network' && e.message === MESSAGES.network,
  );
  assert.ok(Date.now() - started < 2000, 'it must not wait for the system limit');
});

test('a write is never cut short: it may still be carried out on the server', async () => {
  const { fake, calls } = server(() => new Promise((resolve) => setTimeout(() => resolve(json({ ok: true })), 60)));
  const answer = await api(memoryStore('abc'), fake, { readTimeoutMs: 10 }).post<{ ok: boolean }>('/api/transactions', { a: 1 });
  assert.deepEqual(answer, { ok: true });
  assert.equal(calls[0].init.signal, undefined, 'a write carries no timer');
});

test('a read that answers in time is not affected by its timer', async () => {
  const { fake, calls } = server(() => json({ fine: true }));
  const answer = await api(memoryStore('abc'), fake, { readTimeoutMs: 1000 }).get<{ fine: boolean }>('/api/frame');
  assert.deepEqual(answer, { fine: true });
  assert.ok(calls[0].init.signal, 'a read carries the signal');
});

test('a read whose body stops halfway is no answer, not an empty one', async () => {
  const fake = ((url: any, init: any) => {
    const signal: AbortSignal = init.signal;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"half":'));
        signal.addEventListener('abort', () => controller.error(new Error('aborted')));
      },
    });
    return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } }));
  }) as typeof fetch;
  await assert.rejects(
    api(memoryStore('abc'), fake, { readTimeoutMs: 30 }).get('/api/screens/month'),
    (e: any) => e instanceof ApiError && e.kind === 'network',
  );
});
