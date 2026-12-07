import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alertsShown, announcement, balanceView, DISMISSED_MAX, isDismissed, joinedSince, joinedText, openDay, pinnedLine,
  recapLines, shortKey, weekPath, withDismissed, type Home, type Week, type WeekDay,
} from './home.ts';

const said = (pieces: { text: string }[]) => pieces.map((piece) => piece.text).join('');

test('a note is remembered by a short mark, and different notes get different marks', () => {
  const a = shortKey('דצמבר 2026|budget-c1|חרגתם ב-₪350 בסופר');
  const b = shortKey('דצמבר 2026|budget-c1|חרגתם ב-₪360 בסופר');
  assert.match(a, /^[0-9a-z]{1,7}$/);
  assert.notEqual(a, b, 'an overage that grew is a new note');
  assert.equal(a, shortKey('דצמבר 2026|budget-c1|חרגתם ב-₪350 בסופר'), 'the same note, the same mark');
  assert.equal(shortKey(''), shortKey(''));
  assert.notEqual(shortKey('ab'), shortKey('ba'));
});

test('closing a note keeps its mark once, and only the last forty', () => {
  const one = withDismissed([], 'a');
  assert.deepEqual(one, ['a']);
  assert.equal(withDismissed(one, 'a'), one, 'already closed: the same list');
  assert.deepEqual(withDismissed(one, 'b'), ['a', 'b']);
  const full = Array.from({ length: DISMISSED_MAX }, (_, i) => `k${i}`);
  const more = withDismissed(full, 'new');
  assert.equal(more.length, DISMISSED_MAX);
  assert.equal(more[0], 'k1', 'the oldest falls off');
  assert.equal(more.at(-1), 'new');
});

test('an alert closed on this phone stays closed until its words change', () => {
  const alerts = [{ key: 'm|a|one', text: 'one' }, { key: 'm|b|two', text: 'two' }];
  const gone = [shortKey('m|a|one')];
  assert.ok(isDismissed(gone, 'm|a|one'));
  assert.ok(!isDismissed(gone, 'm|a|one more'));
  assert.deepEqual(alertsShown(alerts, gone), [alerts[1]]);
  assert.deepEqual(alertsShown(alerts, []), alerts);
  // The key itself is never what is kept
  assert.ok(!isDismissed(['m|a|one'], 'm|a|one'));
});

const recap = {
  key: 'recap|2026-11', aria: '', title: 'נובמבר נסגר', month: '2026-11', income: '₪1', expense: '₪2', savings: '₪3',
  diff: null, top: null,
};
const year = { key: 'year-recap|2026', year: 2026, title: '2026 שלכם' };

test('one announcement at a time: who joined, then the month, then the year', () => {
  assert.equal(announcement({ recap, year }, [], true), 'joined');
  assert.equal(announcement({ recap, year }, [], false), 'recap');
  assert.equal(announcement({ recap, year }, [shortKey(recap.key)], false), 'year', 'closing one lets the next in');
  assert.equal(announcement({ recap, year }, [shortKey(recap.key), shortKey(year.key)], false), null);
  assert.equal(announcement({ recap: null, year }, [], false), 'year');
  assert.equal(announcement({ recap, year: null }, [shortKey(recap.key)], false), null);
  assert.equal(announcement({ recap: null, year: null }, [], false), null);
  // A closed month does not hide someone who joined
  assert.equal(announcement({ recap, year }, [shortKey(recap.key), shortKey(year.key)], true), 'joined');
});

const info: Home['info'] = {
  new_family: false, me: 'u0', family: 'f1',
  members: [{ id: 'u0', name: 'מתן', color: 0 }, { id: 'u1', name: 'אור', color: 1 }, { id: 'u2', name: 'נועה', color: 2 }],
};

test('someone who joined is announced once, and never on the first visit', () => {
  const first = joinedSince(info, null);
  assert.equal(first.joined, null, 'the first time on this phone everyone would be new');
  assert.deepEqual(first.marks, ['u0', 'u1', 'u2'].map(shortKey));

  const later = joinedSince(info, [shortKey('u0'), shortKey('u1')]);
  assert.equal(later.joined?.name, 'נועה');
  assert.deepEqual(later.marks, first.marks);

  assert.equal(joinedSince(info, first.marks).joined, null, 'everyone is known');
  // I am never the one who "joined", even on a phone that has not seen me
  assert.equal(joinedSince(info, [shortKey('u1'), shortKey('u2')]).joined, null);
  // Two joined: the first of them, as on the site
  assert.equal(joinedSince(info, [shortKey('u0')]).joined?.name, 'אור');
  // Someone left: nobody joined
  assert.equal(joinedSince({ ...info, members: info.members.slice(0, 1) }, first.marks).joined, null);
  assert.equal(joinedText('אור'), 'אור במשפחה! מעכשיו גם ההוצאות של אור כאן');
});

test('the pinned project reads as on the site', () => {
  assert.equal(said(pinnedLine({ kind: 'spent', amount: '₪1,200', rest: ' מתוך ₪5,000' })), 'יצאו ₪1,200 מתוך ₪5,000');
  assert.equal(said(pinnedLine({ kind: 'savings', amount: '₪900', rest: ' עד עכשיו' })), 'נחסכו ₪900 עד עכשיו');
  const over = pinnedLine({ kind: 'over', amount: '₪350', rest: ' של ₪5,000' });
  assert.equal(said(over), '₪350 מעל התקציב של ₪5,000');
  assert.deepEqual(over.map((piece) => piece.tone), ['bad', 'bad', undefined], 'the overage is red, the budget is not');
  assert.ok(over[0].strong && !over[1].strong);
  assert.ok(pinnedLine({ kind: 'spent', amount: '₪1', rest: '' })[1].strong, 'the amount stands out');
  assert.deepEqual(pinnedLine(null), []);
});

test('the lines of the month that closed read as on the site', () => {
  const less = recapLines({ diff: { good: true, amount: '₪500 פחות', before: 'מאוקטובר' }, top: { icon: '🛒', name: 'סופר', total: ' — ₪2,100' } });
  assert.equal(less.length, 2);
  assert.equal(said(less[0].pieces), 'הוצאתם ₪500 פחות מאוקטובר');
  assert.deepEqual([less[0].icon, less[0].tone, less[0].pieces[1].tone], ['down', 'good', 'good']);
  assert.equal(said(less[1].pieces), 'הכי הרבה הלך על סופר — ₪2,100');
  assert.deepEqual([less[1].icon, less[1].tone], ['🛒', undefined]);
  assert.ok(less[1].pieces[1].strong);

  const more = recapLines({ diff: { good: false, amount: '₪80 יותר', before: 'מדצמבר' }, top: null });
  assert.equal(more.length, 1);
  assert.deepEqual([more[0].icon, more[0].tone, more[0].pieces[1].tone], ['up', 'bad', 'bad']);
  assert.deepEqual(recapLines({ diff: null, top: null }), []);
});

const day = (over: Partial<WeekDay> = {}): WeekDay => ({
  label: 'א׳', today: false, selected: false, ahead: false, zero: true, amount: '', height: 5, aria: '',
  detail: { head: '', total: null, rows: [], empty: 'x' }, ...over,
});
const week = (days: WeekDay[]): Week => ({
  offset: 0, title: 'השבוע', range: '', older: false, newer: false, empty: null, total: '₪0', compare: null, fixed: null, days,
});

test('a week opens on the day the server marked, and never on a locked one', () => {
  assert.equal(openDay(week([day(), day({ selected: true }), day()])), 1);
  // Marked but locked (it should not happen): the last day that can be opened
  assert.equal(openDay(week([day(), day(), day({ selected: true, ahead: true, detail: null })])), 1);
  assert.equal(openDay(week([day(), day({ ahead: true, detail: null }), day({ ahead: true, detail: null })])), 0);
  assert.equal(openDay(week([day({ ahead: true, detail: null })])), -1);
  assert.equal(openDay(week([])), -1);
});

test('an earlier week is asked for by how far back it is', () => {
  assert.equal(weekPath(0), '/api/screens/week?offset=0');
  assert.equal(weekPath(3), '/api/screens/week?offset=3');
});

const BALANCE: NonNullable<Home['balance']> = {
  amount: '₪4,452', label: 'מאזן החודש', sub: 'מתוך ₪14,200 הכנסות החודש', surplus: true, deficit: false,
  bar: { aria: '', spent: 58, saved: 11, spent_width: 58, saved_width: 11, spent_text: '', saved_text: '', danger: false },
};

test('a month with income shows what is left, and a bar whose three parts fill it', () => {
  const view = balanceView(BALANCE);
  assert.equal(view.title, 'נשאר החודש');
  assert.equal(view.amount, '₪4,452');
  assert.equal(view.red, false);
  assert.deepEqual(view.parts, [
    { kind: 'spent', width: 58, text: 'הוצאות 58%' },
    { kind: 'saved', width: 11, text: 'חיסכון 11%' },
    { kind: 'left', width: 31, text: 'נשאר 31%' },
  ]);
  assert.equal(view.aria, 'נשאר החודש: ₪4,452. מתוך ₪14,200 הכנסות החודש. הוצאות 58%. חיסכון 11%. נשאר 31%');
});

test('a month in the red is an overrun: no minus sign, the true shares, and no part that is left', () => {
  const view = balanceView({
    ...BALANCE, amount: '-₪1,340', surplus: false, deficit: true,
    bar: { ...BALANCE.bar!, spent: 105, saved: 4, spent_width: 100, saved_width: 0 },
  });
  assert.equal(view.title, 'חריגה החודש');
  assert.equal(view.amount, '₪1,340');
  assert.equal(view.red, true);
  assert.deepEqual(view.parts, [
    { kind: 'spent', width: 100, text: 'הוצאות 105%' },
    { kind: 'saved', width: 0, text: 'חיסכון 4%' },
  ]);
});

test('with no income yet there is no bar, and the title is the one the server sent', () => {
  const view = balanceView({ ...BALANCE, amount: '₪3,120', label: 'יצא החודש', sub: 'עדיין לא הוזנו הכנסות החודש', surplus: false, bar: null });
  assert.equal(view.title, 'יצא החודש');
  assert.equal(view.parts, null);
  assert.equal(view.aria, 'יצא החודש: ₪3,120. עדיין לא הוזנו הכנסות החודש');
});

test('an older server that sends only the widths still gets shares in the words', () => {
  const view = balanceView({ ...BALANCE, bar: { ...BALANCE.bar!, spent: undefined, saved: undefined } });
  assert.deepEqual(view.parts!.map((part) => part.text), ['הוצאות 58%', 'חיסכון 11%', 'נשאר 31%']);
});
