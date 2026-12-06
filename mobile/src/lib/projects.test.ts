/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addTarget, FIRST_SHOWN, hasMore, projectPath, projectRow, QUIET_LATER_MS, quietShown, shownRows, type ProjectRow,
} from './projects.ts';
import { txFromAttrs } from './tx.ts';

const row = (over: Partial<ProjectRow> = {}, data: Partial<ProjectRow['data']> = {}): ProjectRow => ({
  data: {
    id: 'tx-1', amount: 1120, type: 'expense', category_id: '', project_category_id: 'pc-1',
    description: 'צימר בנקסוס', date: '2026-11-03', user_id: 'u-2', is_recurring: 'false',
    recurring_frequency: '', recurring_end_date: '', recurring_parent_id: '', project_id: 'p-1',
    installments: '', installment_no: '', ...data,
  },
  day: '03.11', text: 'צימר בנקסוס', installment: null, recurring: null, entered_by: null,
  owner: { color: 1, name: 'דניאל' }, receipt: null, amount: '₪1,120', ...over,
});

test("a project's row opens the window on the same transaction a month's row would", () => {
  const read = projectRow(row());
  assert.equal(read.kind, 'expense');
  assert.equal(read.projected, false);
  assert.deepEqual(read.owner, { color: '1', name: 'דניאל' });
  assert.deepEqual(txFromAttrs(read.attrs), {
    id: 'tx-1', amount: '1120', type: 'expense', categoryId: '', projectCategoryId: 'pc-1',
    description: 'צימר בנקסוס', date: '2026-11-03', userId: 'u-2', isRecurring: false,
    recurringFrequency: '', recurringEndDate: '', recurringParentId: '', projectId: 'p-1',
    installments: '', installmentNo: '',
  });
});

test('a row keeps its marks, and "entered by" stands where a project would', () => {
  const read = projectRow(row(
    { installment: 'תשלום 2 מתוך 3', recurring: 'כל חודש', entered_by: 'הוזנה ע״י דניאל', receipt: '/receipts/tx-1', owner: null },
    { is_recurring: 'true', installments: 3, installment_no: 2, user_id: null },
  ));
  assert.equal(read.installment, 'תשלום 2 מתוך 3');
  assert.equal(read.recurring, 'כל חודש');
  assert.equal(read.project_tag, 'הוזנה ע״י דניאל');
  assert.equal(read.receipt, '/receipts/tx-1');
  assert.equal(read.owner, null);
  const tx = txFromAttrs(read.attrs);
  assert.deepEqual([tx.isRecurring, tx.installments, tx.installmentNo, tx.userId], [true, '3', '2', '']);
});

test('income and savings keep their kind; anything else is an expense', () => {
  assert.equal(projectRow(row({}, { type: 'income' })).kind, 'income');
  assert.equal(projectRow(row({}, { type: 'savings' })).kind, 'savings');
  assert.equal(projectRow(row({}, { type: 'other' })).kind, 'expense');
});

test('the first five rows show, and all of them once asked', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7];
  assert.equal(FIRST_SHOWN, 5);
  assert.deepEqual(shownRows(rows, false), [1, 2, 3, 4, 5]);
  assert.deepEqual(shownRows(rows, true), rows);
  assert.equal(hasMore(rows), true);
  assert.equal(hasMore([1, 2, 3, 4, 5]), false);
});

test('"project finished?" shows when due, unless put off on this phone within a month', () => {
  const now = Date.UTC(2026, 11, 6);
  const due = 'לא נוספו כאן עסקאות מאז אוגוסט. לסמן שהפרויקט הסתיים?';
  assert.equal(quietShown(due, null, now), true);
  assert.equal(quietShown(null, null, now), false);
  assert.equal(quietShown(due, now - 1000, now), false);
  assert.equal(quietShown(due, now - QUIET_LATER_MS + 1, now), false);
  assert.equal(quietShown(due, now - QUIET_LATER_MS, now), true);
  assert.equal(QUIET_LATER_MS, 30 * 24 * 3600 * 1000);
});

test("a project's address, and what + adds into on the list", () => {
  assert.equal(projectPath('3696e3cc-fdbb'), '/api/screens/project/3696e3cc-fdbb');
  assert.equal(projectPath('a/b?c'), '/api/screens/project/a%2Fb%3Fc');
  assert.equal(addTarget({ single_id: 'p-1' }), 'p-1');
  assert.equal(addTarget({ single_id: null }), null);
  assert.equal(addTarget(undefined), null);
});
