/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addChip, backFrom, canSignOut, codeReady, completeBody, countText, DEFAULT_ICON, firstChips, ONBOARDING_TEXT, previewText,
  stepNumber, toggleChip, waitingText, type StarterCategory, type Step,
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

test('what is sent: the name and only the chosen categories; whose is whose is the server\'s', () => {
  const chips = toggleChip(firstChips(starter), 'd1');
  assert.deepEqual(completeBody('  משפחת כהן ', chips), {
    family_name: 'משפחת כהן',
    categories: [
      { name: 'משכורת', icon: '💼', type: 'income' },
      { name: 'בריאות', icon: '🏥', type: 'expense' },
      { name: 'השקעות', icon: '📈', type: 'savings' },
    ],
  });
});

test('the two lines are the new family\'s steps only, and the waiting screen names who', () => {
  assert.equal(stepNumber('name'), 1);
  assert.equal(stepNumber('categories'), 2);
  assert.equal(stepNumber('choice'), null);
  assert.equal(stepNumber('join'), null);
  assert.equal(stepNumber('invite'), null);
  assert.equal(waitingText('אור'),
    'אתם במשפחה של אור, ואור עדיין באמצע ההגדרה הראשונית. ברגע שזה יסתיים תראו כאן את התקציב המשותף — אין מה לעשות בינתיים.');
});

test('"חזרה" leads one screen back, and not from the first or the last', () => {
  const all: Step[] = ['choice', 'join', 'name', 'categories', 'invite', 'waiting'];
  assert.deepEqual(all.map(backFrom), [null, 'choice', 'choice', 'name', null, null]);
});

test('signing out is offered before anything is started, and where there is no other way out', () => {
  const all: Step[] = ['choice', 'join', 'name', 'categories', 'invite', 'waiting'];
  assert.deepEqual(all.filter(canSignOut), ['choice', 'waiting']);
});

test('the wording Matan approved, screen by screen (6.12.2026)', () => {
  const O = ONBOARDING_TEXT;
  assert.deepEqual([O.choiceTitle, O.createTitle, O.createSub, O.joinTitle, O.joinSub],
    ['איך תרצו להתחיל?', 'משפחה חדשה', 'פותחים תקציב ומזמינים את בני המשפחה', 'הצטרפות למשפחה קיימת', 'עם קוד הזמנה שקיבלתם']);
  assert.deepEqual([O.codeTitle, O.codeSub, O.join], ['קוד ההזמנה', 'הזינו את הקוד שקיבלתם בהזמנה למשפחה', 'הצטרפות']);
  assert.deepEqual([O.nameTitle, O.next], ['שם המשפחה', 'המשך']);
  assert.deepEqual([O.categoriesTitle, O.finish, O.newTitle, O.newName, O.newIcon, O.add],
    ['הקטגוריות שלכם', 'סיום', 'קטגוריה חדשה', 'שם', 'אייקון', 'הוספה']);
  assert.deepEqual([O.readyTitle, O.readySub, O.enter], ['הכל מוכן', 'הזמינו את בני המשפחה עם הקוד הזה', 'כניסה']);
  // no example inside a field, and nothing left of the step that asked whose is whose
  assert.ok(!Object.keys(O).some((k) => /placeholder|track|legend|tagline/i.test(k)));
});
