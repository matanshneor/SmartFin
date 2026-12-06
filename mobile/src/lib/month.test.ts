/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMonths, askedMonth, currentMonth, inRange, monthLabel, monthName, monthPath, sameMonth, today } from './month.ts';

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

test('today is the day in Israel, not the one in UTC', () => {
  assert.deepEqual(today(new Date('2026-12-31T22:30:00Z')), { year: 2027, month: 1, day: 1 });
  assert.deepEqual(today(new Date('2026-12-06T10:00:00Z')), { year: 2026, month: 12, day: 6 });
});

test('a month has a name of its own, and a number that is no month has none', () => {
  assert.equal(monthName(1), 'ינואר');
  assert.equal(monthName(11), 'נובמבר');
  assert.equal(monthName(0), '');
  assert.equal(monthName(13), '');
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

test('a month is asked for by its year and its number', () => {
  assert.equal(monthPath({ year: 2026, month: 11 }), '/api/screens/month?year=2026&month=11');
});

test('an address names a month only with both parts, whole and in range', () => {
  assert.deepEqual(askedMonth('2026', '11'), { year: 2026, month: 11 });
  assert.deepEqual(askedMonth(2027, 1), { year: 2027, month: 1 });
  assert.equal(askedMonth('', ''), null, 'no month in the address');
  assert.equal(askedMonth(undefined, undefined), null);
  assert.equal(askedMonth('2026', ''), null, 'half an address');
  assert.equal(askedMonth('2026', '13'), null);
  assert.equal(askedMonth('2026', '0'), null);
  assert.equal(askedMonth('2026.5', '3'), null);
  assert.equal(askedMonth('2026', '3.5'), null);
  assert.equal(askedMonth('2101', '1'), null, 'a year the server does not serve');
  assert.equal(askedMonth('abc', '1'), null);
});
