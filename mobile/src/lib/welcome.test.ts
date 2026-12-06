import assert from 'node:assert/strict';
import { test } from 'node:test';

import { opensOnWelcome, shotBox, WELCOME_TEXT } from './welcome.ts';

test('only a phone nobody signed in on, with no invitation, opens on the welcome', () => {
  assert.equal(opensOnWelcome(false, false), true);
  assert.equal(opensOnWelcome(true, false), false);
  assert.equal(opensOnWelcome(false, true), false);
  assert.equal(opensOnWelcome(true, true), false);
});

test('the picture is cut to the room there is, and never stretched past itself', () => {
  assert.deepEqual(shotBox(300.6, 264), { width: 264, full: 548, height: 300 });
  assert.deepEqual(shotBox(900, 264), { width: 264, full: 548, height: 548 });
  assert.deepEqual(shotBox(-20, 264), { width: 264, full: 548, height: 0 });
});

test('the words are the landing page\'s', () => {
  assert.deepEqual(WELCOME_TEXT, {
    titleTop: 'תקציב אחד', titleGold: 'לכל המשפחה', lede: 'החודש הזה מתחילים אחרת',
    signup: 'פתיחת חשבון', login: 'יש לי כבר חשבון',
  });
});
