import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  changedLimits, fieldLabel, rowTitle, saveFailure, spentLine, startValue, typedBudget, type BudgetRow,
} from './budgets.ts';

const food: BudgetRow = { category_id: 'c-food', icon: '🛒', name: 'סופר', total: 2310.5, budget: 3200, budget_alert: true };
const fuel: BudgetRow = { category_id: 'c-fuel', icon: '⛽', name: 'דלק', total: 0 };
const quiet: BudgetRow = { category_id: 'c-fun', icon: null, name: 'בילויים', total: 480, budget: 600.4, budget_alert: false };

test('a row says its category, what went on it, and what its field is for', () => {
  assert.equal(rowTitle(food), '🛒 סופר');
  assert.equal(rowTitle(quiet), '📦 בילויים', 'a category with no icon gets the box');
  assert.equal(spentLine(food), 'יצא החודש: ₪2,311', 'whole shekels, like the budget beside it');
  assert.equal(spentLine(fuel), 'יצא החודש: ₪0');
  assert.equal(spentLine({ category_id: 'x', name: 'x' }), 'יצא החודש: ₪0');
  assert.equal(fieldLabel(fuel), 'תקציב חודשי לדלק');
});

test('a field starts with the budget in whole shekels, or empty', () => {
  assert.equal(startValue(food), '3,200');
  assert.equal(startValue(quiet), '600');
  assert.equal(startValue(fuel), '');
  assert.equal(startValue({ ...fuel, budget: 0 }), '');
  assert.equal(startValue({ ...fuel, budget: 12000 }), '12,000');
});

test('a field holds digits only, grouped in thousands', () => {
  assert.equal(typedBudget('1200'), '1,200');
  assert.equal(typedBudget('1,2000'), '12,000');
  assert.equal(typedBudget('1234567'), '1,234,567');
  assert.equal(typedBudget('007'), '7');
  assert.equal(typedBudget('0'), '0');
  assert.equal(typedBudget('-5.5 ₪'), '55');
  assert.equal(typedBudget(''), '');
});

test('a save sends only the fields that changed', () => {
  const rows = [food, fuel, quiet];
  assert.deepEqual(changedLimits(rows, {}), {}, 'nothing touched');
  assert.deepEqual(changedLimits(rows, { 'c-food': '3,200', 'c-fuel': '' }), {}, 'typed back to what it was');
  assert.deepEqual(changedLimits(rows, { 'c-food': '3,500' }), { 'c-food': { amount: 3500, alert: true } });
  assert.deepEqual(
    changedLimits(rows, { 'c-food': '3,500', 'c-fuel': '800' }),
    { 'c-food': { amount: 3500, alert: true }, 'c-fuel': { amount: 800, alert: true } },
    'a new budget alerts',
  );
  assert.deepEqual(changedLimits(rows, { 'c-gone': '500' }), {}, 'a field of no category is not sent');
});

test('an emptied field, or a zero, takes the budget away', () => {
  const rows = [food, fuel, quiet];
  assert.deepEqual(changedLimits(rows, { 'c-food': '' }), { 'c-food': null });
  assert.deepEqual(changedLimits(rows, { 'c-food': '0' }), { 'c-food': null });
  assert.deepEqual(changedLimits(rows, { 'c-fuel': '0' }), { 'c-fuel': null }, 'as the site sends it');
});

test('a budget that was told to keep quiet stays quiet', () => {
  assert.deepEqual(changedLimits([quiet], { 'c-fun': '700' }), { 'c-fun': { amount: 700, alert: false } });
  assert.deepEqual(changedLimits([quiet], { 'c-fun': '600' }), {}, 'the rounded budget typed again is no change');
});

test('a failed save says why, in the server\'s words when it has any', () => {
  const failed = 'שמירת התקציבים נכשלה — נסו שוב';
  assert.equal(saveFailure({ kind: 'refused', message: 'קטגוריה לא נמצאה', data: { error: 'קטגוריה לא נמצאה' } }), 'קטגוריה לא נמצאה');
  assert.equal(saveFailure({ kind: 'network', message: 'אין חיבור לשרת.', data: null }), 'אין חיבור לשרת.');
  // An answer that was not the server's own: its general sentence says less than this one
  assert.equal(saveFailure({ kind: 'server', message: 'אירעה שגיאה בשרת.', data: null }), failed);
  assert.equal(saveFailure({ kind: 'server', message: 'x', data: { error: '' } }), failed);
  assert.equal(saveFailure({ kind: 'server', message: 'x', data: { error: 500 } }), failed);
  assert.equal(saveFailure(null), failed, 'something that was not an answer at all');
});
