import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanInvite, forgetInvite, holdInvite, takeInvite } from './invite.ts';

test('a code from a link is cleaned as the server cleans it', () => {
  assert.equal(cleanInvite('ab12cd'), 'AB12CD');
  assert.equal(cleanInvite(' a-b/1?2<3> '), 'AB123');
  assert.equal(cleanInvite('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL', 'twelve at most');
  assert.equal(cleanInvite('קוד'), '');
  assert.equal(cleanInvite(undefined), '');
  assert.equal(cleanInvite(['AB12']), '');
});

test('a held code is taken once', () => {
  forgetInvite();
  assert.equal(holdInvite('ab-12'), true);
  assert.equal(takeInvite(), 'AB12');
  assert.equal(takeInvite(), '');
});

test('what is not a code is not held, and leaves nothing behind', () => {
  forgetInvite();
  assert.equal(holdInvite('///'), false);
  assert.equal(holdInvite(undefined), false);
  assert.equal(takeInvite(), '');
});

test('signing in or out forgets a code nobody took', () => {
  holdInvite('AB12');
  forgetInvite();
  assert.equal(takeInvite(), '');
});
