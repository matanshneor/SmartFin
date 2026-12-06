import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sliceAt } from './donut.ts';

// A ring of 168 with a band of 22: the band runs from 62 to 84 away from the middle (84, 84)
const at = (shares: number[], x: number, y: number) => sliceAt(shares, 168, 22, x, y);

test('a touch on the ring finds its slice, clockwise from the top', () => {
  const shares = [50, 25, 25];
  assert.equal(at(shares, 85, 11), 0, 'just right of the top: the first slice');
  assert.equal(at(shares, 157, 84), 0, 'the right side: a quarter of the way round');
  assert.equal(at(shares, 84, 157), 1, 'the bottom: where the second slice begins');
  assert.equal(at(shares, 11, 84), 2, 'the left side: three quarters of the way');
  assert.equal(at(shares, 83, 11), 2, 'just left of the top: the last slice');
  assert.equal(at([10, 90], 84, 11), 0, 'the very top is where the first slice begins');
});

test('the hole and what is outside the ring are not a slice', () => {
  const shares = [50, 50];
  assert.equal(at(shares, 84, 84), null, 'the middle');
  assert.equal(at(shares, 0, 0), null, 'the corner of the box');
  assert.equal(at(shares, 84 + 57, 84), 0, 'a little inside the band still counts');
  assert.equal(at(shares, 84 + 53, 84), null, 'further in does not');
  assert.equal(at(shares, 84, 84 + 91), 1, 'a little outside the band still counts');
  assert.equal(at(shares, 84, 84 + 93), null);
  assert.equal(sliceAt(shares, 168, 22, 84 + 53, 84, 12), 0, 'with more slack it does');
});

test('a share that is not drawn is passed over', () => {
  const shares = [0, 60, Number.NaN, 40, -5];
  assert.equal(at(shares, 157, 84), 1);
  assert.equal(at(shares, 11, 84), 3);
  assert.equal(at([0, 0], 157, 84), null, 'nothing drawn, nothing to touch');
  assert.equal(at([], 157, 84), null);
});

test('one slice is the whole ring', () => {
  for (const [x, y] of [[85, 11], [157, 84], [84, 157], [11, 84], [83, 11]]) assert.equal(at([0, 7], x, y), 1);
});
