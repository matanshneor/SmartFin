/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { recurringLabel, recurringLines, type RecurringRow } from './recurring.ts';

const row = (over: Partial<RecurringRow>): RecurringRow => ({
  name: 'שכר דירה', icon: '🏠', amount: '₪5,400', owner: null, next: null,
  installment: null, left: null, change: null, data: { id: 'a', type: 'expense' }, ...over,
});

test('a recurring row says when it comes next, and nothing more', () => {
  assert.deepEqual(recurringLines(row({ next: 'הבא: 1.1.27' })), [{ text: 'הבא: 1.1.27' }]);
  assert.deepEqual(recurringLines(row({})), []);
});

test('an installment row: next, the count with its end, what is left, then a price change, muted', () => {
  const lines = recurringLines(row({
    next: 'הבא: 4.1.27',
    installment: { tag: 'שולמו 3 מתוך 12', until: ' · עד ספטמבר 2027' },
    left: 'נשארו ₪3,600',
    change: 'עלה מ-₪350',
  }));
  assert.deepEqual(lines, [
    { text: 'הבא: 4.1.27' },
    { tag: 'שולמו 3 מתוך 12', text: ' · עד ספטמבר 2027' },
    { text: 'נשארו ₪3,600' },
    { text: 'עלה מ-₪350', muted: true },
  ]);
});

test('a screen reader hears the name, whose, the amount and the lines', () => {
  assert.equal(
    recurringLabel(row({ owner: { color: 1, name: 'דניאל' }, next: 'הבא: 3.1.27', installment: { tag: 'שולמו 3 מתוך 12', until: ' · עד ספטמבר 2027' } })),
    'שכר דירה, דניאל, ₪5,400, הבא: 3.1.27, שולמו 3 מתוך 12 · עד ספטמבר 2027',
  );
  assert.equal(recurringLabel(row({})), 'שכר דירה, ₪5,400');
});
