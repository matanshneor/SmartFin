import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appleCancelled, appleName, splitName } from './oauth.ts';

test("Apple's name joins only the parts it gave", () => {
  assert.equal(appleName({ givenName: 'אור', familyName: 'שניאור' }), 'אור שניאור');
  assert.equal(appleName({ givenName: ' אור ', familyName: null }), 'אור');
  assert.equal(appleName(null), '');
});

test('closing the sheet is not an error', () => {
  assert.equal(appleCancelled({ code: 'ERR_REQUEST_CANCELED' }), true);
  assert.equal(appleCancelled(new Error('network')), false);
  assert.equal(appleCancelled(undefined), false);
});

test('a full name fills the two fields; the placeholder fills none', () => {
  assert.deepEqual(splitName('אור בת שבע שניאור'), { first: 'אור', last: 'בת שבע שניאור' });
  assert.deepEqual(splitName('משתמש'), { first: '', last: '' });
  assert.deepEqual(splitName('  '), { first: '', last: '' });
});
