/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { recurringLabel, recurringLines, sectionHeadings, type RecurringRow } from './recurring.ts';

const row = (over: Partial<RecurringRow>): RecurringRow => ({
  name: 'שכר דירה', icon: '🏠', amount: '₪5,400', owner: null, next: null,
  installment: null, left: null, change: null, data: { id: 'a', type: 'expense' }, ...over,
});

test('a recurring row says when it comes next, and nothing more', () => {
  assert.deepEqual(recurringLines(row({ next: 'הבא: 1.1.27' })), [{ text: 'הבא: 1.1.27' }]);
  assert.deepEqual(recurringLines(row({})), []);
});

test('an installment row is two lines: how far along and what is left, then the next charge and the last month', () => {
  const lines = recurringLines(row({
    next: 'הבא: 4.1.27',
    installment: { tag: 'שולמו 3 מתוך 12', until: ' · עד ספטמבר 2027' },
    left: 'נשארו ₪3,600',
    change: 'עלה מ-₪350',
  }));
  assert.deepEqual(lines, [
    { tag: 'שולמו 3 מתוך 12', text: ' · נשארו ₪3,600' },
    { text: 'הבא: 4.1.27 · עד ספטמבר 2027' },
    { text: 'עלה מ-₪350', muted: true },
  ]);
  // Nothing left to say and no next charge: the count alone, and the last month without a leading dot
  assert.deepEqual(recurringLines(row({ installment: { tag: 'שולמו 12 מתוך 12', until: ' · עד ספטמבר 2027' } })), [
    { tag: 'שולמו 12 מתוך 12', text: '' },
    { text: 'עד ספטמבר 2027' },
  ]);
  assert.deepEqual(recurringLines(row({ installment: { tag: 'שולמו 1 מתוך 3', until: '' } })), [{ tag: 'שולמו 1 מתוך 3', text: '' }]);
});

test("a list's monthly total sits beside its own heading: the type's, or the part's when it has no types", () => {
  const fixed = sectionHeadings({ part: { title: 'עסקאות קבועות', line: false }, title: 'הכנסות', sum: '₪26,000 בחודש', rows: [] });
  assert.deepEqual(fixed.part, { title: 'עסקאות קבועות', line: false, sum: null });
  assert.deepEqual(fixed.title, { text: 'הכנסות', sum: '₪26,000 בחודש' });
  const inst = sectionHeadings({ part: { title: 'עסקאות בתשלומים', line: true }, title: null, sum: '₪900 בחודש', rows: [] });
  assert.deepEqual(inst.part, { title: 'עסקאות בתשלומים', line: true, sum: '₪900 בחודש' });
  assert.equal(inst.title, null);
  // An older server sends no total
  assert.deepEqual(sectionHeadings({ part: null, title: 'הוצאות', rows: [] }), { part: null, title: { text: 'הוצאות', sum: null } });
});

test('a screen reader hears the name, whose, the amount and the lines', () => {
  assert.equal(
    recurringLabel(row({ owner: { color: 1, name: 'דניאל' }, next: 'הבא: 3.1.27', installment: { tag: 'שולמו 3 מתוך 12', until: ' · עד ספטמבר 2027' } })),
    'שכר דירה, דניאל, ₪5,400, שולמו 3 מתוך 12, הבא: 3.1.27 · עד ספטמבר 2027',
  );
  assert.equal(recurringLabel(row({})), 'שכר דירה, ₪5,400');
});
