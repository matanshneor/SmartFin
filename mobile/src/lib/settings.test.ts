/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  emailFormProblem, passwordFormProblem, passwordProblem, profileBody, profileChanged, profileForm,
  profileProblem, SETTINGS_TEXT, workplaceChanged,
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
