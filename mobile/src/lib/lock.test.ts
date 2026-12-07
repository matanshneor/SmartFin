/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LOCK_AFTER_MS, LOCK_TEXT, lockKind, locksOnReturn } from './lock.ts';

test('a short hop out comes back open, more than a minute comes back locked', () => {
  assert.equal(locksOnReturn(0), false);
  assert.equal(locksOnReturn(20_000), false);
  assert.equal(locksOnReturn(LOCK_AFTER_MS), false);
  assert.equal(locksOnReturn(LOCK_AFTER_MS + 1), true);
  assert.equal(locksOnReturn(3_600_000), true);
});

test('a clock that went backwards, or no reading at all, locks', () => {
  assert.equal(locksOnReturn(-5), true);
  assert.equal(locksOnReturn(Number.NaN), true);
});

test('the phone is named by what it recognises, the face first', () => {
  assert.equal(lockKind([1, 2], true), 'face');
  assert.equal(lockKind([2], true), 'face');
  assert.equal(lockKind([1], true), 'finger');
  assert.equal(lockKind([], true), 'code');
  assert.equal(lockKind([3], true), 'code');
});

test('a phone with nothing set up cannot lock, whatever it could recognise', () => {
  assert.equal(lockKind([1, 2], false), 'none');
  assert.equal(lockKind([], false), 'none');
});

test('the switch is named after the way in', () => {
  assert.equal(LOCK_TEXT.label('face'), 'נעילה בזיהוי פנים');
  assert.equal(LOCK_TEXT.label('finger'), 'נעילה בטביעת אצבע');
  assert.equal(LOCK_TEXT.open('face'), 'פתיחה בזיהוי פנים');
  assert.equal(LOCK_TEXT.open('none'), 'פתיחה בזיהוי פנים');
  assert.equal(LOCK_TEXT.open('finger'), 'פתיחה בטביעת אצבע');
  assert.equal(LOCK_TEXT.open('code'), 'פתיחה בקוד הטלפון');
  assert.equal(LOCK_TEXT.label('code'), 'נעילה בקוד הטלפון');
});
