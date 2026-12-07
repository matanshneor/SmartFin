/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  budgetLink, budgetSave, budgetStart, CAT_TYPES, deletedToast, iconWhileTyping, moved, movedTo, NO_ICON, ordered, restoredToast,
  restoreMessage, sheetCanSave, sheetIcons, type CatView,
} from './categories.ts';

const cat = (id: string): CatView => ({ id, name: id, icon: '🏷', custom: true, avg: null, budget: null });

test('the restore question names what will be added, one or many', () => {
  assert.equal(
    restoreMessage([{ icon: '🏠', name: 'דיור' }]),
    'יתווספו קטגוריה אחת: 🏠 דיור. הקטגוריות הקיימות והעסקאות לא ישתנו.',
  );
  assert.equal(
    restoreMessage([{ icon: '🏠', name: 'דיור' }, { icon: '🚗', name: 'רכב' }]),
    'יתווספו 2 קטגוריות: 🏠 דיור · 🚗 רכב. הקטגוריות הקיימות והעסקאות לא ישתנו.',
  );
  assert.equal(restoredToast(1), 'נוספה קטגוריה אחת');
  assert.equal(restoredToast(3), '3 קטגוריות נוספו');
});

test('after a deletion the toast says where the transactions went', () => {
  assert.equal(deletedToast(0, null), 'הקטגוריה נמחקה');
  assert.equal(deletedToast(0, 'סופר'), 'הקטגוריה נמחקה');
  assert.equal(deletedToast(1, 'סופר'), 'הקטגוריה נמחקה — העסקה הועברה ל"סופר"');
  assert.equal(deletedToast(4, 'סופר'), 'הקטגוריה נמחקה — 4 עסקאות הועברו ל"סופר"');
});

test('moving a category a place: up, down, and not past either end', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(moved(['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b']);
  assert.equal(moved(['a', 'b', 'c'], 'a', -1), null);
  assert.equal(moved(['a', 'b', 'c'], 'c', 1), null);
  assert.equal(moved(['a', 'b'], 'x', 1), null);
});

test('the held order wins over the server\'s, and a new category goes last', () => {
  const cats = [cat('a'), cat('b'), cat('c'), cat('new')];
  assert.deepEqual(ordered(cats, ['c', 'a', 'b']).map((c) => c.id), ['c', 'a', 'b', 'new']);
  assert.deepEqual(ordered(cats, undefined).map((c) => c.id), ['a', 'b', 'c', 'new']);
});

test('the three tabs in the site\'s order', () => {
  assert.deepEqual(CAT_TYPES.map((t) => [t.key, t.label]), [['expense', 'הוצאות'], ['income', 'הכנסות'], ['savings', 'חיסכון']]);
});

test('a category\'s row says its budget, or offers to set one', () => {
  assert.deepEqual(budgetLink('סופר', 3200), { set: true, text: 'תקציב ₪3,200', label: 'תקציב חודשי לסופר: 3,200 שקלים, שינוי' });
  assert.deepEqual(budgetLink('סופר', null), { set: false, text: 'קביעת תקציב', label: 'קביעת תקציב חודשי לסופר' });
  assert.equal(budgetLink('סופר', 0).set, false);
  assert.equal(budgetStart(12000), '12,000');
  assert.equal(budgetStart(null), '');
});

test('saving the row\'s budget sends only that category, and nothing when it holds what it started with', () => {
  assert.deepEqual(budgetSave('c1', '3,500', { amount: 3200, alert: true }), {
    amount: 3500, body: { limits: { c1: { amount: 3500, alert: true } } }, toast: 'התקציב נשמר',
  });
  // A budget keeps quiet only where the family had asked it to
  assert.deepEqual(budgetSave('c1', '900', { amount: null, alert: false })?.body, { limits: { c1: { amount: 900, alert: false } } });
  assert.deepEqual(budgetSave('c1', '900', null)?.body, { limits: { c1: { amount: 900, alert: true } } });
  // An empty field, or a zero, takes the budget away
  assert.deepEqual(budgetSave('c1', '', { amount: 3200 }), { amount: 0, body: { limits: { c1: null } }, toast: 'התקציב הוסר' });
  assert.deepEqual(budgetSave('c1', '0', { amount: 3200 })?.body, { limits: { c1: null } });
  assert.equal(budgetSave('c1', '3,200', { amount: 3200 }), null);
  assert.equal(budgetSave('c1', '', { amount: null }), null);
  assert.equal(budgetSave('c1', '0', null), null);
});

test('the sheet\'s grid holds every icon once, and one from outside it gets the first place', () => {
  const grid = sheetIcons(NO_ICON);
  assert.equal(grid[0], NO_ICON);
  assert.ok(grid.length > 40);
  assert.equal(new Set(grid).size, grid.length);
  assert.deepEqual(sheetIcons('🦄').slice(0, 2), ['🦄', NO_ICON]);
  assert.equal(sheetIcons('🦄').length, grid.length + 1);
  assert.equal(sheetIcons(grid[5]).length, grid.length);
  assert.equal(sheetIcons('').length, grid.length);
});

test('while a name is typed the icon follows it, and goes back when the name suggests nothing', () => {
  assert.equal(iconWhileTyping('דלק'), '⛽');
  assert.equal(iconWhileTyping('משהו'), NO_ICON);
});

test('the sheet saves a new category with a name, and an existing one only when changed', () => {
  assert.equal(sheetCanSave({ name: ' ', icon: NO_ICON }, null), false);
  assert.equal(sheetCanSave({ name: 'חיות', icon: NO_ICON }, null), true);
  const saved = { name: 'חיות', icon: '🐶' };
  assert.equal(sheetCanSave({ name: 'חיות ', icon: '🐶' }, saved), false);
  assert.equal(sheetCanSave({ name: 'חיות מחמד', icon: '🐶' }, saved), true);
  assert.equal(sheetCanSave({ name: 'חיות', icon: '🐱' }, saved), true);
  assert.equal(sheetCanSave({ name: '', icon: '🐱' }, saved), false);
});

test('a dragged category lands where it was dropped; dropped where it was, nothing is sent', () => {
  assert.deepEqual(movedTo(['a', 'b', 'c', 'd'], 'a', 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(movedTo(['a', 'b', 'c', 'd'], 'd', 0), ['d', 'a', 'b', 'c']);
  // Past either end: the end
  assert.deepEqual(movedTo(['a', 'b', 'c'], 'a', 9), ['b', 'c', 'a']);
  assert.deepEqual(movedTo(['a', 'b', 'c'], 'c', -4), ['c', 'a', 'b']);
  assert.deepEqual(movedTo(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  // The last one dragged below the list stays where it is
  assert.equal(movedTo(['a', 'b', 'c'], 'c', 9), null);
  assert.equal(movedTo(['a', 'b', 'c'], 'b', 1), null);
  assert.equal(movedTo(['a', 'b', 'c'], 'x', 1), null);
});
