/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ACTIONS_WIDTH as W, dragged, settlesOpen } from './swipe.ts';

test('between its ends the row goes with the finger, from where it stood', () => {
  assert.equal(dragged(0, 60, W), 60);
  assert.equal(dragged(W, -60, W), W - 60);
});

test('pulled the wrong way, the row gives a little and no buttons show', () => {
  const x = dragged(0, -100, W);
  assert.ok(x < 0 && x > -100);
  assert.ok(dragged(0, -5000, W) > -W);
});

test('pulled past the buttons, the row resists', () => {
  const x = dragged(0, W + 100, W);
  assert.ok(x > W && x < W + 100);
  assert.ok(dragged(0, W + 5000, W) < W + W);
});

test('a released row settles where it was heading', () => {
  assert.equal(settlesOpen(W / 2 + 1, 0, W), true);
  assert.equal(settlesOpen(W / 2 - 1, 0, W), false);
  // A short throw opens it, a throw back closes it
  assert.equal(settlesOpen(20, 0.8, W), true);
  assert.equal(settlesOpen(W - 20, -0.8, W), false);
});
