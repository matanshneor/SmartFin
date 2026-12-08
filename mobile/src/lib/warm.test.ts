/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tabsToWarm, warmInTurn } from './warm.ts';

test('the tabs to warm: this month first, then the other tabs', () => {
  assert.deepEqual(tabsToWarm({ year: 2026, month: 12 }), [
    '/api/screens/month?year=2026&month=12',
    '/api/screens/projects',
    '/api/screens/months',
    '/api/screens/settings',
  ]);
});

test('one at a time, in order, skipping what is held', async () => {
  const order: string[] = [];
  let flying = 0;
  let most = 0;
  const asked = await warmInTurn(
    ['a', 'b', 'c'],
    (path) => path === 'b',
    async (path) => {
      flying++;
      most = Math.max(most, flying);
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(path);
      flying--;
    },
  );
  assert.deepEqual(order, ['a', 'c']);
  assert.equal(asked, 2);
  assert.equal(most, 1, 'never two requests at once');
});

test('the first failure stops the rest', async () => {
  const order: string[] = [];
  const asked = await warmInTurn(['a', 'b', 'c'], () => false, async (path) => {
    order.push(path);
    if (path === 'a') throw new Error('no connection');
  });
  assert.deepEqual(order, ['a']);
  assert.equal(asked, 0);
});

test('signing out halfway stops it before the next request', async () => {
  let signedIn = true;
  const order: string[] = [];
  await warmInTurn(['a', 'b'], () => false, async (path) => {
    order.push(path);
    signedIn = false;
  }, () => signedIn);
  assert.deepEqual(order, ['a']);
});
