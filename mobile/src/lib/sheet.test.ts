/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { closes, flung, pulled } from './sheet.ts';

test('a pulled sheet goes with the finger on the way down', () => {
  assert.equal(pulled(0, 300), 0);
  assert.equal(pulled(80, 300), 80);
});

test('a pulled sheet stretches upwards less than the finger moved, and less the further it goes', () => {
  const near = pulled(-40, 300);
  const far = pulled(-400, 300);
  assert.ok(near < 0 && near > -40);
  assert.ok(far < near);
  // Each further point of the finger gives less than the first ones did
  assert.ok(-near / 40 > -far / 400);
  assert.ok(pulled(-5000, 300) > -300);
});

test('a released sheet closes when pulled far or thrown down', () => {
  assert.equal(closes(111, 0), true);
  assert.equal(closes(110, 0), false);
  assert.equal(closes(20, 1), true);
  assert.equal(closes(20, 0.9), false);
});

test('a released sheet never closes from above its place, however fast it comes back down', () => {
  assert.equal(closes(-30, 2), false);
  assert.equal(closes(0, 2), false);
});

test('the closing starts at speed only after a throw', () => {
  assert.equal(flung(0.6), true);
  assert.equal(flung(0.5), false);
  assert.equal(flung(0), false);
});
