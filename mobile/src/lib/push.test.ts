import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkTarget } from './links.ts';
import { isPushToken, notificationAddress } from './push.ts';

test('only a token of the service is a device token', () => {
  assert.equal(isPushToken('ExponentPushToken[abcDEF123_-xyz]'), true);
  assert.equal(isPushToken('ExponentPushToken[]'), false);
  assert.equal(isPushToken('ExponentPushToken[abc def 1234]'), false);
  assert.equal(isPushToken('x ExponentPushToken[abcDEF123456]'), false);
  assert.equal(isPushToken('ExponentPushToken[abcDEF123456] x'), false);
  assert.equal(isPushToken(null), false);
});

test('a notification leads only to one of the site\'s own paths', () => {
  assert.equal(notificationAddress({ url: '/settings' }), '/settings');
  assert.equal(notificationAddress({ url: '/?month_recap=2026-11' }), '/?month_recap=2026-11');
  assert.equal(notificationAddress({ url: 'https://evil.example.com/' }), null);
  assert.equal(notificationAddress({ url: '//evil.example.com/' }), null);
  assert.equal(notificationAddress({ url: 7 }), null);
  assert.equal(notificationAddress({}), null);
  assert.equal(notificationAddress(null), null);
  assert.equal(notificationAddress({ url: '/' + 'a'.repeat(200) }), null);
});

test('every address the server puts in a notification opens a screen', () => {
  // `backend/push.py`: the `url` of each message
  assert.deepEqual(linkTarget('/'), { to: 'home' });
  assert.deepEqual(linkTarget('/settings'), { to: 'settings' });
  assert.deepEqual(linkTarget('/?month_recap=2026-11'), { to: 'recap', month: '2026-11' });
  assert.deepEqual(linkTarget('/?month_recap=last'), { to: 'recap', month: 'last' });
});

test('a month summary that makes no sense is the home screen', () => {
  assert.deepEqual(linkTarget('/?month_recap=2026-13'), { to: 'home' });
  assert.deepEqual(linkTarget('/?month_recap=<x>'), { to: 'home' });
  assert.deepEqual(linkTarget('/?month_recap='), { to: 'home' });
});
