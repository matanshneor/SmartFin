/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ATTRIBUTION_TEXT, attributionBody, attributionRows, emailFormProblem, inviteHint, inviteMessage, joinMessage, movePanel, moveRow, passwordFormProblem, passwordProblem,
  profileBody, profileChanged, profileForm, profileProblem, projectsMessage, removeTexts, resetQuestion,
  legalUrl, opensBox, SETTINGS_TEXT, workplaceChanged,
} from './settings.ts';

test('a new password follows the site\'s rules, in its order', () => {
  assert.equal(passwordProblem('abc1'), 'הסיסמה חייבת להכיל לפחות 8 תווים');
  assert.equal(passwordProblem('12345678'), 'הסיסמה חייבת להכיל לפחות אות אחת');
  assert.equal(passwordProblem('abcdefgh'), 'הסיסמה חייבת להכיל לפחות ספרה אחת');
  assert.equal(passwordProblem('סיסמה2026'), ''); // a Hebrew letter counts
  assert.equal(passwordProblem('abcdef1'), 'הסיסמה חייבת להכיל לפחות 8 תווים'); // seven
  assert.equal(passwordProblem('abcdefg1'), ''); // exactly eight
});

test('the password form: the current one first, then the rules, then the match', () => {
  assert.equal(passwordFormProblem({ current: '', next: 'x', confirm: 'y' }), SETTINGS_TEXT.needPassword);
  assert.equal(passwordFormProblem({ current: 'old', next: 'short1', confirm: 'short1' }), 'הסיסמה חייבת להכיל לפחות 8 תווים');
  assert.equal(passwordFormProblem({ current: 'old', next: 'newpass12', confirm: 'newpass13' }), SETTINGS_TEXT.mismatch);
  assert.equal(passwordFormProblem({ current: 'old', next: 'newpass12', confirm: 'newpass12' }), '');
});

test('the email form needs the new address and then the current password', () => {
  assert.equal(emailFormProblem('  ', 'pw'), SETTINGS_TEXT.needEmail);
  assert.equal(emailFormProblem('a@b.co', ''), SETTINGS_TEXT.needPassword);
  assert.equal(emailFormProblem('a@b.co', 'pw'), '');
});

const account = {
  first_name: 'מיכל', last_name: 'כהן', full_name: 'מיכל כהן', workplace: 'סטודיו',
  email: 'm@example.com', pending_email: null, phone: '050-1234567',
};

test('the details form: both names are needed', () => {
  const saved = profileForm(account);
  assert.deepEqual(saved, { first: 'מיכל', last: 'כהן', workplace: 'סטודיו' });
  assert.equal(profileProblem(saved), '');
  assert.equal(profileProblem({ ...saved, first: ' ' }), SETTINGS_TEXT.needName);
  assert.equal(profileProblem({ ...saved, last: '' }), SETTINGS_TEXT.needName);
});

test('only a changed workplace asks about the salary history', () => {
  const saved = profileForm(account);
  assert.equal(workplaceChanged({ ...saved, first: 'מיכאלה' }, saved), false);
  assert.equal(workplaceChanged({ ...saved, workplace: ' סטודיו ' }, saved), false);
  assert.equal(workplaceChanged({ ...saved, workplace: 'אינטל' }, saved), true);
  assert.equal(workplaceChanged({ ...saved, workplace: '' }, saved), true);
});

test('save is offered once anything in the details changed', () => {
  const saved = profileForm(account);
  assert.equal(profileChanged(saved, saved), false);
  assert.equal(profileChanged({ ...saved, first: 'מיכאלה' }, saved), true);
  assert.equal(profileChanged({ ...saved, last: 'לוי' }, saved), true);
  assert.equal(profileChanged({ ...saved, workplace: 'אינטל' }, saved), true);
});

test('what saving the details sends: trimmed, and the scope only when asked', () => {
  const form = { first: ' מיכל ', last: 'כהן ', workplace: ' אינטל' };
  assert.deepEqual(profileBody(form, null), { first_name: 'מיכל', last_name: 'כהן', workplace: 'אינטל' });
  assert.deepEqual(profileBody(form, 'future'), { first_name: 'מיכל', last_name: 'כהן', workplace: 'אינטל', workplace_scope: 'future' });
});

test('the invite: a link to the site and the code, with the family\'s name', () => {
  assert.equal(
    inviteMessage('AB CD', 'כהן'),
    'הצטרפו אליי ל SmartFin+\u200e — התקציב המשותף של \u200f"כהן".\nלהצטרפות בלחיצה:\n'
      + 'https://smartfinplus.com/join/AB%20CD\n\nאו הזינו את קוד ההזמנה:\nAB CD',
  );
  assert.match(inviteMessage('X1', ''), /של \u200fהמשפחה שלנו\./);
});

test('the invite\'s hint says how long the code works, or that it no longer does', () => {
  const base = 'קוד הזמנה למשפחה.';
  assert.deepEqual(inviteHint({ code: 'X', rotate: false, expiry: null }), { text: base, strong: '' });
  assert.deepEqual(inviteHint({ code: 'X', rotate: false, expiry: { text: 'תקף עוד 3 ימים.' } }), { text: `${base} תקף עוד 3 ימים.`, strong: '' });
  assert.deepEqual(inviteHint({ code: 'X', rotate: false, expiry: { strong: 'הקוד פג.' } }), { text: base, strong: 'הקוד פג.' });
});

test('alone in the family the row only joins; otherwise it leaves', () => {
  assert.deepEqual(moveRow(true), { label: 'הצטרפות למשפחה אחרת', hint: 'קיבלתם קוד הזמנה? מצטרפים איתו כאן' });
  assert.deepEqual(moveRow(false), { label: 'עזיבת המשפחה', hint: 'יציאה מהתקציב המשותף. החשבון שלכם נשאר.' });
});

test('in a family with others the opened panel is the leave button alone, unless an invite link brought the code', () => {
  assert.deepEqual(movePanel(false, false), { code: false, leave: true });
  assert.deepEqual(movePanel(false, true), { code: true, leave: true });
  // Alone: nothing to leave, only the code
  assert.deepEqual(movePanel(true, false), { code: true, leave: false });
});

test('moving family says how many transactions are cut off, and makes none up', () => {
  assert.match(joinMessage(12), /^למשפחה הנוכחית שלכם יש 12 עסקאות\. /);
  assert.match(joinMessage(null), /^למשפחה הנוכחית שלכם יש עסקאות קיימות\. /);
});

test('the reset\'s question counts the family\'s transactions only for the family\'s reset', () => {
  assert.deepEqual(resetQuestion('family', 40), { title: 'לאפס את כל עסקאות המשפחה?', message: '40 עסקאות יימחקו. פעולה זו סופית ולא ניתנת לביטול.' });
  assert.equal(resetQuestion('family', 1).message, 'עסקה אחת תימחק. פעולה זו סופית ולא ניתנת לביטול.');
  assert.equal(resetQuestion('family', null).message, 'פעולה זו סופית ולא ניתנת לביטול.');
  assert.deepEqual(resetQuestion('mine', 40), { title: 'למחוק את כל העסקאות שלך?', message: 'פעולה זו סופית ולא ניתנת לביטול.' });
});

test('personal projects: one, or how many', () => {
  assert.match(projectsMessage(1), /^יש פרויקט אישי אחד\. /);
  assert.match(projectsMessage(3), /^יש 3 פרויקטים אישיים\. /);
});

test('removing a member: the last question says the transactions go only when chosen', () => {
  const t = removeTexts('נועה');
  assert.equal(t.title, 'להסיר את נועה מהמשפחה?');
  assert.equal(t.last(true), 'להסיר את נועה עכשיו? העסקאות של נועה יימחקו. את זה אי אפשר לבטל.');
  assert.equal(t.last(false), 'להסיר את נועה עכשיו? את זה אי אפשר לבטל.');
  assert.equal(t.done, 'נועה כבר לא במשפחה');
});

test('the attribution switches: the site\'s order, its words, and what the family chose', () => {
  const rows = attributionRows({ income: true });
  assert.deepEqual(rows.map((r) => [r.type, r.label, r.on]), [
    ['expense', 'שיוך הוצאות', false], ['income', 'שיוך הכנסות', true], ['savings', 'שיוך חיסכון', false],
  ]);
  // One explanation above the three, and none of their own (Matan, 7.12)
  assert.equal(ATTRIBUTION_TEXT.intro, 'הפעילו שיוך, ותוכלו לבחור למי שייכת כל עסקה.');
  assert.deepEqual(Object.keys(rows[0]).sort(), ['label', 'on', 'type']);
  // Nothing sent (an older server): every switch is off
  assert.deepEqual(attributionRows(undefined).map((r) => r.on), [false, false, false]);
});

test('a switch sends only itself', () => {
  assert.deepEqual(attributionBody('savings', true), { owner_attribution: { savings: true } });
  assert.deepEqual(attributionBody('expense', false), { owner_attribution: { expense: false } });
});

test('the terms and the privacy policy are read on the live site', () => {
  assert.equal(legalUrl('terms'), 'https://smartfinplus.com/terms');
  assert.equal(legalUrl('privacy'), 'https://smartfinplus.com/privacy');
});

test('one settings box is open at a moment', async () => {
  const { nextBox } = await import('./settings.ts');
  // Nothing open: the touched one opens
  assert.equal(nextBox(null, 'family'), 'family');
  // Another one open: it closes, the touched one opens
  assert.equal(nextBox('account', 'categories'), 'categories');
  // A second touch on the open one closes it
  assert.equal(nextBox('push', 'push'), null);
});

test('the screen follows a box only when one above it closes', async () => {
  const { closesAbove } = await import('./settings.ts');
  assert.equal(closesAbove('account', 'push'), true);
  assert.equal(closesAbove('family', 'categories'), true);
  // The open one is below, or it is the same box, or nothing is open: the box stays where it was touched
  assert.equal(closesAbove('push', 'family'), false);
  assert.equal(closesAbove('family', 'family'), false);
  assert.equal(closesAbove(null, 'recurring'), false);
});

test('opening a box brings it up; closing the open one moves nothing', () => {
  assert.equal(opensBox(null, 'push'), true);
  assert.equal(opensBox('account', 'family'), true, 'a box below the open one');
  assert.equal(opensBox('push', 'family'), true, 'a box above the open one');
  assert.equal(opensBox('family', 'family'), false, 'the open one, closed');
});
