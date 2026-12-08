/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanInvite, CODE_TEXT, codeDigits, EMPTY_SIGNUP, fieldProblem, firstProblem, forgotEmailFrom, formProblems, phoneDigits, signupBody,
  type SignupForm,
} from './signup.ts';

const good: SignupForm = {
  first_name: 'מיכל', last_name: 'כהן', email: 'michal@example.com', phone: '050-1234567', password: 'abcd1234', password_confirm: 'abcd1234', invite_code: '',
};

test('names: anything but blank', () => {
  assert.equal(fieldProblem('first_name', '  '), 'נא למלא שם פרטי');
  assert.equal(fieldProblem('first_name', 'מיכל'), '');
  assert.equal(fieldProblem('last_name', ''), 'נא למלא שם משפחה');
  assert.equal(fieldProblem('last_name', 'כהן'), '');
});

test('the email says what is missing: the @, the ending, or that it is not an address', () => {
  assert.equal(fieldProblem('email', ' '), 'נא למלא מייל');
  assert.equal(fieldProblem('email', 'michal.example.com'), 'חסר @ במייל');
  assert.equal(fieldProblem('email', 'michal@gmail'), 'המייל חסר סיומת — למשל ‎@gmail.com‎');
  assert.equal(fieldProblem('email', 'mi chal@gmail.com'), 'כתובת המייל אינה תקינה');
  assert.equal(fieldProblem('email', 'michal@gmail.c'), 'כתובת המייל אינה תקינה', 'an ending of two letters at least');
  assert.equal(fieldProblem('email', ' michal@gmail.com '), '');
});

test('an Israeli phone, written any way, +972 as a leading 0', () => {
  assert.equal(phoneDigits('+972-50-123-4567'), '0501234567');
  assert.equal(phoneDigits('050 123 4567'), '0501234567');
  assert.equal(fieldProblem('phone', ''), 'נא למלא טלפון');
  assert.equal(fieldProblem('phone', '+972 50 123 4567'), '');
  assert.equal(fieldProblem('phone', '03-1234567'), '', 'a landline too');
  assert.equal(fieldProblem('phone', '077-1234567'), '');
  assert.equal(fieldProblem('phone', '050-123456'), 'מספר הטלפון אינו תקין — למשל 050-1234567');
  assert.equal(fieldProblem('phone', '01-1234567'), 'מספר הטלפון אינו תקין — למשל 050-1234567');
});

test('the password counts down to eight, then wants letters and digits', () => {
  assert.equal(fieldProblem('password', ''), 'נא לבחור סיסמה');
  assert.equal(fieldProblem('password', 'abc123'), 'עוד 2 תווים');
  assert.equal(fieldProblem('password', 'abc1234'), 'עוד תו אחד');
  assert.equal(fieldProblem('password', '12345678'), 'הסיסמה חייבת להכיל לפחות אות אחת');
  assert.equal(fieldProblem('password', 'abcdefgh'), 'הסיסמה חייבת להכיל לפחות ספרה אחת');
  assert.equal(fieldProblem('password', 'abcd1234'), '');
});

test('a field speaks only once it was left, and the first wrong one is where sending stops', () => {
  const form = { ...good, email: 'michal', phone: '12' };
  assert.deepEqual(formProblems(form, {}), {});
  assert.deepEqual(formProblems(form, { email: true }), { email: 'חסר @ במייל' });
  assert.deepEqual(formProblems(form, { email: true, phone: true, first_name: true }),
    { email: 'חסר @ במייל', phone: 'מספר הטלפון אינו תקין — למשל 050-1234567' });
  assert.equal(firstProblem(form), 'email');
  assert.equal(firstProblem(EMPTY_SIGNUP), 'first_name');
  assert.equal(firstProblem({ ...good, password: 'short1' }), 'password');
  assert.equal(firstProblem(good), null);
});

test('what is sent: trimmed, the password as typed, the invite code as the server keeps it', () => {
  assert.equal(cleanInvite(' k4f-2qx '), 'K4F2QX');
  assert.equal(cleanInvite('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL');
  assert.deepEqual(signupBody({ ...good, first_name: ' מיכל ', email: ' michal@example.com', password: ' abcd1234 ', invite_code: 'k4f2qx' }), {
    first_name: 'מיכל', last_name: 'כהן', email: 'michal@example.com', phone: '050-1234567', password: ' abcd1234 ', invite_code: 'K4F2QX',
  });
});

test('"forgot" begins with the email typed to sign in, not with a phone', () => {
  assert.equal(forgotEmailFrom(' michal@example.com '), 'michal@example.com');
  assert.equal(forgotEmailFrom('050-1234567'), '');
  assert.equal(forgotEmailFrom('@example.com'), '', 'an @ first is no address');
});

test('the password is typed twice, and the second typing is never sent', () => {
  assert.equal(fieldProblem('password_confirm', '', 'abcd1234'), 'נא להקליד את הסיסמה שוב');
  assert.equal(fieldProblem('password_confirm', 'abcd1235', 'abcd1234'), 'הסיסמאות אינן תואמות');
  assert.equal(fieldProblem('password_confirm', 'abcd1234', 'abcd1234'), '');
  // The form stops on it, and says so under the field once it was left
  assert.equal(firstProblem({ ...good, password_confirm: 'abcd1235' }), 'password_confirm');
  assert.equal(firstProblem({ ...good, password_confirm: '' }), 'password_confirm');
  assert.deepEqual(formProblems({ ...good, password_confirm: 'x' }, { password_confirm: true }), { password_confirm: 'הסיסמאות אינן תואמות' });
  assert.deepEqual(formProblems(good, { password_confirm: true }), {});
  assert.equal(firstProblem(good), null);
  assert.equal('password_confirm' in signupBody(good), false);
});

test('the code from the email keeps only its digits', () => {
  assert.equal(codeDigits('4821 3590'), '48213590');
  assert.equal(codeDigits('קוד: 48213590'), '48213590');
  assert.equal(codeDigits('abc'), '');
  assert.equal(codeDigits('123456789012'), '1234567890');
});

test('the code screen names the address the code went to', () => {
  assert.match(CODE_TEXT.lede('noa@example.com'), /noa@example\.com/);
});
