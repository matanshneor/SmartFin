/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createScreenCache } from './cache.ts';

function setup() {
  let time = 1_000;
  let asked = 0;
  const cache = createScreenCache({ freshMs: 100, now: () => time });
  const fetch = (value: string) => async () => {
    asked++;
    return value;
  };
  return { cache, fetch, asked: () => asked, pass: (ms: number) => (time += ms) };
}

test('a screen seen a moment ago is not asked for again', async () => {
  const { cache, fetch, asked } = setup();
  assert.equal(await cache.load('/home', fetch('first')), 'first');
  assert.equal(await cache.load('/home', fetch('second')), 'first');
  assert.equal(asked(), 1);
});

test('after a while it is asked for again, and what was held is shown meanwhile', async () => {
  const { cache, fetch, asked, pass } = setup();
  await cache.load('/home', fetch('first'));
  pass(101);
  assert.equal(cache.isFresh('/home'), false);
  assert.equal(cache.peek('/home'), 'first');
  assert.equal(await cache.load('/home', fetch('second')), 'second');
  assert.equal(asked(), 2);
});

test('two askers of one address share one request', async () => {
  const { cache, fetch, asked } = setup();
  const [a, b] = await Promise.all([cache.load('/month', fetch('x')), cache.load('/month', fetch('y'))]);
  assert.deepEqual([a, b], ['x', 'x']);
  assert.equal(asked(), 1);
});

test('pull to refresh asks even when what is held is fresh', async () => {
  const { cache, fetch } = setup();
  await cache.load('/home', fetch('first'));
  assert.equal(await cache.load('/home', fetch('second'), true), 'second');
});

test('a save makes everything stale but keeps it on the screen', async () => {
  const { cache, fetch } = setup();
  await cache.load('/home', fetch('first'));
  cache.invalidate();
  assert.equal(cache.isFresh('/home'), false);
  assert.equal(cache.peek('/home'), 'first');
});

test('a failed refresh leaves what was held', async () => {
  const { cache, fetch } = setup();
  await cache.load('/home', fetch('first'));
  await assert.rejects(cache.load('/home', async () => { throw new Error('offline'); }, true));
  assert.equal(cache.peek('/home'), 'first');
  // And the next attempt is a new request, not the failed one again
  assert.equal(await cache.load('/home', fetch('second'), true), 'second');
});

test('signing out forgets everything, including an answer still on its way', async () => {
  const { cache } = setup();
  await cache.load('/home', async () => 'mine');
  let release = (_v: string) => {};
  const late = cache.load('/month', () => new Promise<string>((resolve) => (release = resolve)));
  cache.clear();
  release('the previous person\'s month');
  await late;
  assert.equal(cache.peek('/home'), undefined);
  assert.equal(cache.peek('/month'), undefined, 'the next person must never see it');
});

test('listeners hear about every change', async () => {
  const { cache, fetch } = setup();
  let heard = 0;
  const stop = cache.subscribe(() => heard++);
  await cache.load('/home', fetch('x'));
  cache.invalidate();
  cache.clear();
  stop();
  cache.invalidate();
  assert.equal(heard, 3);
});

test('a save is counted, and nothing else is', async () => {
  const { cache, fetch } = setup();
  assert.equal(cache.saves(), 0);
  await cache.load('/home', fetch('first'));
  await cache.load('/home', fetch('second'), true);
  cache.clear();
  assert.equal(cache.saves(), 0, 'a load, a refresh and a sign-out are not a save');
  cache.invalidate();
  cache.invalidate();
  assert.equal(cache.saves(), 2);
});
