/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crashOptions, keepCrumb } from './crashes.ts';

test('reports are off without a DSN and in development', () => {
  assert.equal(crashOptions(undefined, false), null);
  assert.equal(crashOptions('', false), null);
  assert.equal(crashOptions('https://k@o1.ingest.sentry.io/1', true), null);
  assert.ok(crashOptions('https://k@o1.ingest.sentry.io/1', false));
});

test('nothing about the person or the screen goes', () => {
  const o = crashOptions('https://k@o1.ingest.sentry.io/1', false)!;
  assert.equal(o.sendDefaultPii, false);
  assert.equal(o.attachScreenshot, false);
  assert.equal(o.attachViewHierarchy, false);
  assert.equal(o.tracesSampleRate, 0);
  const event = o.beforeSend({ user: { id: 'u1', ip_address: '1.2.3.4' }, request: { url: 'https://smartfinplus.com/api/search?q=rent', query_string: 'q=rent' } });
  assert.equal(event.user, undefined);
  assert.equal(event.request?.url, 'https://smartfinplus.com/api/search');
  assert.equal(event.request?.query_string, undefined);
});

test('the console is dropped; a request keeps its path and loses its query', () => {
  assert.equal(keepCrumb({ category: 'console', message: 'family Cohen 4,200' }), null);
  const http = keepCrumb({ type: 'http', category: 'fetch', data: { url: 'https://smartfinplus.com/api/search?q=%D7%A9%D7%9B%D7%99%D7%A8%D7%95%D7%AA', 'http.query': 'q=x', status_code: 200 } });
  assert.deepEqual(http?.data, { url: 'https://smartfinplus.com/api/search', status_code: 200 });
  const nav = { category: 'navigation', data: { from: 'index', to: 'month' } };
  assert.deepEqual(keepCrumb(nav), nav);
});
