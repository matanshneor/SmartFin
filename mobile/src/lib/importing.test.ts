/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  columnName, commitBody, commitLabel, doneTitle, existsTitle, firstChoices, groups, IMPORT_TEXT as I, mappingError, matchNote,
  mergeLayouts, missingCategory, missingText, plainName, readLayouts, refundsTitle, rowAmount, shortDate,
  summaryText, topMonth, withAll, withCategory, type ImportRow,
} from './importing.ts';

const row = (id: number, over: Partial<ImportRow> = {}): ImportRow => ({
  id, date: '2026-12-01', amount: 100, description: `עסק ${id}`, merchant: `עסק ${id}`, refund: false,
  status: 'new', category_id: null, recurring_offer: false, already_recurring: false, ...over,
});

test('the columns: date and merchant first, then an amount, and no column twice', () => {
  assert.equal(mappingError({ merchant: 1, charge: 2 }), 'נא לבחור לפחות תאריך ובית עסק');
  assert.equal(mappingError({ date: 0, charge: 2 }), 'נא לבחור לפחות תאריך ובית עסק');
  assert.equal(mappingError({ date: 0, merchant: 1 }), 'נא לבחור את עמודת הסכום');
  assert.equal(mappingError({ date: 0, merchant: 1, charge: 1 }), 'אותה עמודה נבחרה פעמיים');
  assert.equal(mappingError({ date: 0, merchant: 1, amount: 2 }), null);
  assert.equal(mappingError({ date: 0, merchant: 1, charge: 2 }), null);
  assert.equal(columnName(['תאריך', ''], 1), 'עמודה 2');
  assert.equal(columnName(['תאריך', ''], 0), 'תאריך');
});

test('a kept layout is replaced by a newer one of the same file, put first, twenty at most', () => {
  const a = { signature: ['a'], mapping: { date: 0 } };
  const b = { signature: ['b'], mapping: { date: 0 } };
  const a2 = { signature: ['a'], mapping: { date: 1 } };
  assert.deepEqual(mergeLayouts([a, b], [a2]), [a2, b]);
  const many = Array.from({ length: 25 }, (_, i) => ({ signature: [i], mapping: {} }));
  const merged = mergeLayouts(many, [a]);
  assert.equal(merged.length, 20);
  assert.deepEqual(merged[0], a);
  assert.deepEqual(merged[1], many[0]);
});

test('what was kept reads back as layouts, and anything else as none', () => {
  assert.deepEqual(readLayouts(null), []);
  assert.deepEqual(readLayouts('not json'), []);
  assert.deepEqual(readLayouts('{"signature":1}'), []);
  assert.deepEqual(readLayouts('[{"signature":["a"],"mapping":{}},3,null,{"mapping":{}}]'), [{ signature: ['a'], mapping: {} }]);
});

test('dates are short, with the year only when it is another', () => {
  assert.equal(shortDate('2026-12-05', 2026), '5.12');
  assert.equal(shortDate('2025-03-09', 2026), '9.3.25');
});

test('a row says what it matched: already there, or perhaps', () => {
  const match = { date: '2026-12-03', description: 'ביטוח רכב' };
  assert.equal(matchNote(row(1, { status: 'exists', match }), 2026), 'כבר קיים: ביטוח רכב ב-3.12');
  assert.equal(matchNote(row(1, { status: 'maybe', match }), 2026), 'ייתכן שכבר הוזן: "ביטוח רכב" ב-3.12 באותו סכום');
  assert.equal(matchNote(row(1, { status: 'maybe', match: { date: '2026-12-03', description: null } }), 2026),
    'ייתכן שכבר הוזן: "ללא תיאור" ב-3.12 באותו סכום');
  assert.equal(matchNote(row(1, { status: 'new', match }), 2026), '');
  assert.equal(matchNote(row(1, { status: 'maybe' }), 2026), '');
  assert.equal(rowAmount(row(1, { amount: 245.9 })), '₪245.90');
  assert.equal(rowAmount(row(1, { amount: 18, refund: true })), '+₪18');
});

test('at first the new rows go in with the suggested category, and a standing order as recurring', () => {
  const choices = firstChoices([
    row(0, { category_id: 'c1' }), row(1, { status: 'maybe' }), row(2, { status: 'exists' }), row(3, { recurring_offer: true }),
  ]);
  assert.deepEqual(choices[0], { checked: true, category: 'c1', recurring: false });
  assert.equal(choices[1].checked, false);
  assert.equal(choices[2].checked, false);
  assert.equal(choices[3].recurring, true);
});

test('the review has three lists, and its summary counts them', () => {
  const rows = [row(0), row(1, { status: 'maybe' }), row(2, { status: 'exists' }), row(3, { status: 'refund' })];
  const g = groups(rows);
  assert.deepEqual(g.main.map((r) => r.id), [0, 1]);
  assert.deepEqual(g.exists.map((r) => r.id), [2]);
  assert.deepEqual(g.refunds.map((r) => r.id), [3]);
  assert.equal(summaryText({ new: 3, maybe: 1, exists: 2 }), '3 עסקאות חדשות · אחת לבדיקה · 2 כבר קיימות');
  assert.equal(summaryText({ new: 1 }), 'עסקה חדשה אחת');
  assert.equal(summaryText({}), '0 עסקאות חדשות');
  assert.equal(existsTitle(2), '2 עסקאות כבר קיימות, לא ייובאו');
  assert.equal(refundsTitle(1), 'זיכוי אחד');
});

test('the button counts and sums what goes in, never a refund', () => {
  const rows = [row(0, { amount: 245.9 }), row(1, { amount: 310 }), row(2, { status: 'refund', amount: 50 })];
  const choices = { 0: { checked: true, category: 'c', recurring: false }, 1: { checked: true, category: null, recurring: false },
    2: { checked: true, category: 'c', recurring: false } };
  assert.equal(commitLabel(rows, choices), 'ייבוא 2 עסקאות · ₪555.90');
  assert.equal(commitLabel(rows, withAll(rows, choices, false)), 'לא נבחרו עסקאות');
  assert.deepEqual(missingCategory(rows, choices).map((r) => r.id), [1]);
  assert.equal(missingText(1), 'חסרה קטגוריה לעסקה אחת. בחרו קטגוריה או הורידו את הסימון');
});

test('a category chosen for a row is given to the same business where none was chosen', () => {
  const rows = [row(0, { merchant: 'שופרסל' }), row(1, { merchant: 'שופרסל' }), row(2, { merchant: 'שופרסל' }),
    row(3, { merchant: 'פז' }), row(4, { merchant: 'שופרסל', status: 'refund' })];
  const start = firstChoices(rows);
  start[2] = { ...start[2], category: 'other' };
  const next = withCategory(rows, start, 0, 'food');
  assert.equal(next[0].category, 'food');
  assert.equal(next[1].category, 'food');
  assert.equal(next[2].category, 'other');
  assert.equal(next[3].category, null);
  assert.equal(next[4].category, null);
  assert.equal(start[1].category, null, 'the choices before stay as they were');
  const cleared = withCategory(rows, next, 0, null);
  assert.equal(cleared[0].category, null);
  assert.equal(cleared[1].category, 'food');
});

test('"סימון הכל" ticks what can go in, and leaves what is already there', () => {
  const rows = [row(0, { status: 'maybe' }), row(1, { status: 'exists' }), row(2, { status: 'refund' })];
  const all = withAll(rows, firstChoices(rows), true);
  assert.equal(all[0].checked, true);
  assert.equal(all[1].checked, false);
  assert.equal(all[2].checked, false);
});

test('what is sent: the chosen rows, recurring only where it was offered, and whose only when asked', () => {
  const rows = [row(0, { recurring_offer: true }), row(1), row(2, { status: 'exists' })];
  const choices = { 0: { checked: true, category: 'c', recurring: true }, 1: { checked: true, category: 'd', recurring: true },
    2: { checked: false, category: 'c', recurring: false } };
  assert.deepEqual(commitBody(rows, choices, null), {
    transactions: [
      { date: '2026-12-01', amount: 100, description: 'עסק 0', category_id: 'c', recurring: true },
      { date: '2026-12-01', amount: 100, description: 'עסק 1', category_id: 'd', recurring: false },
    ],
  });
  assert.equal(commitBody(rows, choices, 'shared').owner, 'shared');
});

test('when it is done: what was added, and the month most of it is in', () => {
  assert.equal(doneTitle(12, 0), '12 עסקאות נוספו');
  assert.equal(doneTitle(1, 1), 'עסקה אחת נוספה · עסקה קבועה אחת');
  assert.equal(doneTitle(5, 2), '5 עסקאות נוספו · 2 עסקאות קבועות');
  assert.deepEqual(topMonth([row(0, { date: '2026-11-30' }), row(1, { date: '2026-12-01' }), row(2, { date: '2026-12-02' })]),
    { year: 2026, month: 12 });
  assert.equal(topMonth([]), null);
});

test('a file\'s name without its folder', () => {
  assert.equal(plainName('/private/var/x/פירוט.xlsx'), 'פירוט.xlsx');
  assert.equal(plainName('a\\b.csv'), 'b.csv');
  assert.equal(plainName(''), 'file');
  assert.equal(plainName(undefined), 'file');
});

test('the screen\'s sentences are short, with no dashes, and say what goes to OpenAI', () => {
  const said = [I.sub, ...I.steps, ...I.privacy, I.readFailed, I.mapHint, I.nothingNew, I.refundsHint, I.commitFailed, existsTitle(1), missingText(2)];
  for (const text of said) assert.ok(!/[—–]|למשל/.test(text), text);
  assert.equal(I.privacy.length, 3);
  assert.match(I.privacy[2], /OpenAI/);
  assert.equal(I.readFailed, 'לא הצלחנו לקרוא את הקובץ. נסו שוב');
  assert.equal(I.commitFailed, 'לא הצלחנו לייבא. נסו שוב');
});
