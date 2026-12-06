/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addChip, codeReady, completeBody, countText, DEFAULT_ICON, FIRST_ATTRIBUTION, firstChips, previewText,
  stepNumber, toggleChip, waitingText, type StarterCategory,
} from './onboarding.ts';

const starter: StarterCategory[] = [
  { name: 'משכורת', icon: '💼', type: 'income' },
  { name: 'סופר ומזון', icon: '🛒', type: 'expense' },
  { name: 'בריאות', icon: '🏥', type: 'expense' },
  { name: 'השקעות', icon: '📈', type: 'savings' },
];

test('the starter set is all chosen at first, and a tap takes one out and puts it back', () => {
  const chips = firstChips(starter);
  assert.equal(chips.length, 4);
  assert.ok(chips.every((c) => c.on));
  assert.equal(new Set(chips.map((c) => c.key)).size, 4, 'every category has its own key');
  const off = toggleChip(chips, chips[1].key);
  assert.equal(off[1].on, false);
  assert.equal(off[2].on, true, 'only the one tapped');
  assert.equal(chips[1].on, true, 'the categories before stay as they were');
  assert.equal(toggleChip(off, chips[1].key)[1].on, true);
});

test('a category of the family\'s own is added chosen, with a tag when it has no icon', () => {
  const chips = firstChips(starter);
  const added = addChip(chips, 'expense', '  חיות מחמד ', '🐶');
  assert.ok(added);
  assert.deepEqual(added.at(-1), { name: 'חיות מחמד', icon: '🐶', type: 'expense', key: 'n4', on: true });
  assert.equal(addChip(chips, 'expense', 'ספרים', '  ')?.at(-1)?.icon, DEFAULT_ICON);
  assert.equal(addChip(chips, 'expense', '   ', '🐶'), null);
  const twice = addChip(added, 'income', 'שכירות', '🏠');
  assert.notEqual(twice?.at(-1)?.key, added.at(-1)?.key);
});

test('above each grid: all of them, some of them, or none with the way back', () => {
  const chips = firstChips(starter);
  assert.deepEqual(countText(chips, 'expense'), { text: 'כל 2 הקטגוריות נבחרו', empty: false });
  const one = toggleChip(chips, chips[1].key);
  assert.deepEqual(countText(one, 'expense'), { text: 'נבחרו 1 מתוך 2', empty: false });
  const none = toggleChip(one, chips[2].key);
  assert.deepEqual(countText(none, 'expense'), { text: 'לא נבחרה אף קטגוריה — לחצו על קטגוריה כדי להחזיר אותה', empty: true });
  assert.deepEqual(countText(none, 'income'), { text: 'כל 1 הקטגוריות נבחרו', empty: false }, 'each type counts its own');
  assert.equal(countText(chips.filter((c) => c.type !== 'savings'), 'savings').empty, true, 'a type with none at all is empty too');
});

test('a code is looked up once it could be whole', () => {
  assert.equal(codeReady('K4F2Q'), false);
  assert.equal(codeReady('K4F2QX'), true);
  assert.equal(codeReady('K4-F2-Q'), false, 'dashes are not part of it');
  assert.equal(previewText(true, 'משפחת כהן'), 'מצטרפים ל: משפחת כהן');
  assert.equal(previewText(false), 'הקוד לא נמצא או שפג תוקפו — בקשו ממנהל המשפחה קוד חדש');
  assert.equal(previewText(false, 'משפחת כהן'), previewText(false), 'not found is not found, whatever came with it');
});

test('what is sent: the name, only the chosen categories, and whose is whose', () => {
  const chips = toggleChip(firstChips(starter), 'd1');
  const body = completeBody('  משפחת כהן ', chips, FIRST_ATTRIBUTION);
  assert.deepEqual(body, {
    family_name: 'משפחת כהן',
    categories: [
      { name: 'משכורת', icon: '💼', type: 'income' },
      { name: 'בריאות', icon: '🏥', type: 'expense' },
      { name: 'השקעות', icon: '📈', type: 'savings' },
    ],
    owner_attribution: { expense: true, income: true, savings: false },
  });
  assert.notEqual(body.owner_attribution, FIRST_ATTRIBUTION, 'a copy, not the shared first choice');
});

test('the three dots are the new family\'s steps only, and the waiting screen names who', () => {
  assert.equal(stepNumber('name'), 1);
  assert.equal(stepNumber('track'), 2);
  assert.equal(stepNumber('categories'), 3);
  assert.equal(stepNumber('choice'), null);
  assert.equal(stepNumber('invite'), null);
  assert.equal(waitingText('אור'),
    'אתם במשפחה של אור, ואור עדיין באמצע ההגדרה הראשונית. ברגע שזה יסתיים תראו כאן את התקציב המשותף — אין מה לעשות בינתיים.');
});
