/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CAT_TYPES, deletedToast, moved, ordered, restoredToast, restoreMessage, type CatView } from './categories.ts';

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
