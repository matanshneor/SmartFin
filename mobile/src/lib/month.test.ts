/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMonths, currentMonth, inRange, monthLabel, sameMonth } from './month.ts';

test('a month is named in Hebrew with its year', () => {
  assert.equal(monthLabel({ year: 2026, month: 12 }), 'דצמבר 2026');
  assert.equal(monthLabel({ year: 2027, month: 1 }), 'ינואר 2027');
});

test('paging crosses the year in both directions', () => {
  assert.deepEqual(addMonths({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
  assert.deepEqual(addMonths({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 });
  assert.deepEqual(addMonths({ year: 2026, month: 6 }, -18), { year: 2024, month: 12 });
});

test('the current month is the one in Israel, not the one in UTC', () => {
  // 22:30 UTC on 31 December is already January in Israel
  assert.deepEqual(currentMonth(new Date('2026-12-31T22:30:00Z')), { year: 2027, month: 1 });
  assert.deepEqual(currentMonth(new Date('2026-12-31T12:00:00Z')), { year: 2026, month: 12 });
});

test('months outside what the server serves are not offered', () => {
  assert.equal(inRange({ year: 1969, month: 12 }), false);
  assert.equal(inRange({ year: 2100, month: 12 }), true);
  assert.equal(inRange({ year: 2101, month: 1 }), false);
});

test('two months are the same only when both parts are', () => {
  assert.equal(sameMonth({ year: 2026, month: 5 }, { year: 2026, month: 5 }), true);
  assert.equal(sameMonth({ year: 2026, month: 5 }, { year: 2025, month: 5 }), false);
});
