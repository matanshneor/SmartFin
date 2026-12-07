/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addTarget, FIRST_SHOWN, NEW_TEXT, newForm, projectBody, projectError, hasMore, projectPath, projectRow, QUIET_LATER_MS, quietShown, shownRows, type ProjectRow,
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

test('a list of up to ten rows shows whole; a longer one folds to the first five until asked', () => {
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const eleven = [...ten, 11];
  assert.equal(FIRST_SHOWN, 5);
  assert.deepEqual(shownRows(ten, false), ten);
  assert.equal(hasMore(ten), false);
  assert.deepEqual(shownRows(eleven, false), [1, 2, 3, 4, 5]);
  assert.deepEqual(shownRows(eleven, true), eleven);
  assert.equal(hasMore(eleven), true);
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

test('a new form is empty, a family expense project', () => {
  assert.deepEqual(newForm(), {
    kind: 'expense', icon: { value: '', by: null }, name: '', description: '', budget: '', personal: false,
  });
});

test('an idea fills the form, trimmed and cut, and its icon may still be replaced', () => {
  const form = newForm({ icon: ' ✈️ ', name: ` ${'א'.repeat(60)} ` });
  assert.deepEqual(form.icon, { value: '✈️', by: 'auto' });
  assert.equal(form.name, 'א'.repeat(50));
  assert.equal(newForm({ icon: '🐾'.repeat(20) }).icon.value, '🐾'.repeat(16));
  assert.deepEqual(newForm({ icon: ['✈️'], name: 3 }).icon, { value: '', by: null }); // not text: ignored
  assert.equal(newForm({ name: 3 }).name, '');
});

test('a project needs a name, and spaces are not one', () => {
  assert.equal(projectError({ name: '  ' }), NEW_TEXT.noName);
  assert.equal(projectError({ name: 'טיול' }), null);
});

test('an expense project is sent tracking expenses and income, a savings one only savings', () => {
  const form = { ...newForm(), name: ' טיול ', icon: { value: ' ✈️ ', by: 'hand' as const }, description: ' יוון ', budget: '12,500', personal: true };
  assert.deepEqual(projectBody(form), {
    name: 'טיול', icon: '✈️', description: 'יוון', budget_target: 12500, is_personal: true,
    kind: 'expense', track_expense: true, track_income: true, track_savings: false,
  });
  const savings = projectBody({ ...form, kind: 'savings', budget: '', personal: false });
  assert.equal(savings.budget_target, null);
  assert.equal(projectBody({ ...form, budget: '1,250,000' }).budget_target, 1250000);
  assert.equal(savings.is_personal, false);
  assert.deepEqual([savings.track_expense, savings.track_income, savings.track_savings], [false, false, true]);
});
