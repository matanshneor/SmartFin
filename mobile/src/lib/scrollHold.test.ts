import assert from 'node:assert/strict';
import { test } from 'node:test';

import { holdScroll, onScrollHold } from './scrollHold.ts';

test('every listening scroller hears a row taken and let go, until it stops listening', () => {
  const a: boolean[] = [];
  const b: boolean[] = [];
  const stopA = onScrollHold((held) => a.push(held));
  onScrollHold((held) => b.push(held));
  holdScroll(true);
  holdScroll(false);
  stopA();
  holdScroll(true);
  assert.deepEqual(a, [true, false]);
  assert.deepEqual(b, [true, false, true]);
});
