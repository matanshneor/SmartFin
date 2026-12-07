/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DESCRIPTION_EXAMPLES,
  amountValue, buildPayload, canFillLastTime, canStopAfterThisMonth, count, dayWord, defaultCategory, defaultDate,
  descriptionMatches, duplicateQuestion, emptyForm, formatAmountInput, formError, formFromTx, installmentHint,
  installmentLine, lastTimeQuestion, longDate, money, plainAmount, projectedQuestion, projectChoices, projectsFor, restoreBody, saveQuery, savedMessage,
  retroQuestion, scopeQuestion, seriesDeletedMessage, seriesDeleteQuestion, seriesScope, snapshot, toastMs, txFromAttrs, txFromHome,
  SCAN_TEXT, scanFailure, scanFill, shrinkTo, undoBody, unmark, unusualQuestion, type Category, type Form, type Tx,
} from './tx.ts';

const NOW = new Date(2026, 11, 5, 12); // 5.12.2026, a Saturday

function tx(over: Partial<Tx> = {}): Tx {
  return {
    id: 't1', amount: '120.0', type: 'expense', categoryId: 'c1', projectCategoryId: '', description: 'מכולת',
    date: '2026-12-03', userId: 'u1', isRecurring: false, recurringFrequency: '', recurringEndDate: '',
    recurringParentId: '', projectId: '', installments: '', installmentNo: '', ...over,
  };
}

function form(over: Partial<Form> = {}): Form {
  return { ...emptyForm('expense', '2026-12-05'), amount: '120', categoryId: 'c1', ...over };
}

// ── Rows ──

test('a month row becomes the transaction it lists, and Python\'s "None" is nothing', () => {
  const got = txFromAttrs([
    ['id', 't9'], ['amount', '87.0'], ['type', 'income'], ['category-id', 'c2'], ['project-category-id', ''],
    ['description', 'None'], ['date', '2026-12-01'], ['user-id', ''], ['is-recurring', 'true'],
    ['recurring-frequency', 'monthly_1'], ['recurring-end-date', ''], ['recurring-parent-id', ''],
    ['project-id', ''], ['installments', ''], ['installment-no', ''], ['cat-key', 'x'],
  ]);
  assert.deepEqual(got, tx({
    id: 't9', amount: '87.0', type: 'income', categoryId: 'c2', description: '', date: '2026-12-01', userId: '',
    isRecurring: true, recurringFrequency: 'monthly_1',
  }));
});

test('"none" in a row is not a recurring transaction', () => {
  assert.equal(txFromAttrs([['id', 'a'], ['is-recurring', 'none']]).isRecurring, false);
  assert.equal(txFromHome({ id: 'a', is_recurring: 'none' }).isRecurring, false);
});

test('a home row becomes the same transaction, numbers and all', () => {
  const got = txFromHome({
    id: 't1', amount: 120.0, type: 'expense', category_id: 'c1', project_category_id: '', description: 'מכולת',
    date: '2026-12-03', user_id: 'u1', is_recurring: 'false', recurring_frequency: '', recurring_end_date: '',
    recurring_parent_id: '', project_id: '', installments: 12, installment_no: 3,
  });
  assert.deepEqual(got, tx({ amount: '120', installments: '12', installmentNo: '3' }));
});

// ── Amounts ──

test('amounts are written as the site writes them', () => {
  assert.equal(money(1234), '1,234');
  assert.equal(money(1234.5), '1,234.50');
  assert.equal(money(128400.5), '128,400.50');
  assert.equal(money(87, true), '87.00');
  assert.equal(money('abc'), '0');
  assert.equal(money(999.999), '1,000');
});

test('the amount field keeps digits, one period and two agorot, with commas', () => {
  assert.equal(formatAmountInput('48000'), '48,000');
  assert.equal(formatAmountInput('1234567.891'), '1,234,567.89');
  assert.equal(formatAmountInput('12.3.4'), '12.34');
  assert.equal(formatAmountInput('007'), '7');
  assert.equal(formatAmountInput('0.5'), '0.5');
  assert.equal(formatAmountInput('12.'), '12.');
  assert.equal(formatAmountInput('₪ 1,2a3'), '123');
  assert.equal(formatAmountInput(''), '');
  assert.equal(amountValue('48,000.5'), 48000.5);
  assert.ok(Number.isNaN(amountValue('')));
});

test('an amount being edited shows no ".0", and agorot in two digits', () => {
  assert.equal(plainAmount('87.0'), '87');
  assert.equal(plainAmount('86.5'), '86.50');
  assert.equal(plainAmount(128400.5), '128400.50');
});

test('one of something has its own words', () => {
  assert.equal(count(1, 'עסקה אחת נמחקה', 'עסקאות נמחקו'), 'עסקה אחת נמחקה');
  assert.equal(count(3, 'עסקה אחת נמחקה', 'עסקאות נמחקו'), '3 עסקאות נמחקו');
});

// ── Dates ──

test('today and yesterday have names; any other day is written out', () => {
  assert.equal(dayWord('2026-12-05', NOW), 'היום');
  assert.equal(dayWord('2026-12-04', NOW), 'אתמול');
  assert.equal(dayWord('2026-12-03', NOW), '03.12');
  assert.equal(longDate('2026-12-05'), 'יום שבת, 5 בדצמבר 2026');
});

test('a new transaction starts today, or on the same day of the month on screen', () => {
  assert.equal(defaultDate(null, NOW), '2026-12-05');
  assert.equal(defaultDate({ year: 2026, month: 10 }, NOW), '2026-10-05');
  // The 31st in a month of 28 days is its last day
  assert.equal(defaultDate({ year: 2027, month: 2 }, new Date(2026, 11, 31)), '2027-02-28');
});

// ── The form ──

test('an edit opens on the transaction\'s own values', () => {
  const opened = formFromTx(tx({ amount: '1500.0', userId: '', projectId: 'p1', projectCategoryId: 'pc1', categoryId: '' }));
  assert.equal(opened.amount, '1,500');
  assert.equal(opened.owner, 'shared');
  assert.equal(opened.projectCategoryId, 'pc1');
  assert.equal(opened.categoryId, '');
  // A recurring transaction saved before frequencies existed is "every 1st"
  assert.equal(formFromTx(tx({ isRecurring: true })).frequency, 'monthly_1');
});

test('a form that came back to what it was is unchanged', () => {
  const opened = formFromTx(tx());
  const before = snapshot(opened);
  assert.deepEqual(snapshot({ ...opened, amount: '120.00' }), before);
  assert.notDeepEqual(snapshot({ ...opened, amount: '121' }), before);
  assert.notDeepEqual(snapshot({ ...opened, description: 'סופר' }), before);
  // Frequency and last date count only while the switch is on
  assert.deepEqual(snapshot({ ...opened, frequency: 'weekly', endDate: '2027-01-01' }), before);
});

test('a project is offered only for a type it tracks, unless the transaction is already in it', () => {
  const projects = [
    { id: 'a', name: 'שיפוץ', track_expense: true },
    { id: 'b', name: 'חתונה', track_expense: true, archived: true },
    { id: 'c', name: 'מתנות', track_income: true },
  ];
  assert.deepEqual(projectsFor(projects, 'expense').map((p) => p.id), ['a']);
  assert.deepEqual(projectsFor(projects, 'expense', 'b').map((p) => p.id), ['a', 'b']);
  assert.deepEqual(projectsFor(projects, 'income').map((p) => p.id), ['c']);
  assert.deepEqual(projectsFor(projects, 'savings'), []);
});

test('no category is chosen silently, except the last one used and a salary', () => {
  const cats = [
    { id: 'rent', name: 'דיור', icon: '🏠', type: 'expense' as const },
    { id: 'food', name: 'סופר', icon: '🛒', type: 'expense' as const },
  ];
  assert.equal(defaultCategory(cats, 'expense', '', null, false), '');
  assert.equal(defaultCategory(cats, 'expense', '', 'food', false), 'food');
  assert.equal(defaultCategory(cats, 'expense', '', 'gone', false), '');
  assert.equal(defaultCategory(cats, 'expense', 'rent', 'food', false), 'rent');
  // One asked for and not in the list is not replaced by another
  assert.equal(defaultCategory(cats, 'expense', 'gone', 'food', false), '');
  // A project's list has no memory of its own
  assert.equal(defaultCategory(cats, 'expense', '', 'food', true), '');
  const income = [{ id: 'gift', name: 'מתנה', icon: '🎁', type: 'income' as const },
    { id: 'pay', name: 'משכורת נטו', icon: '💼', type: 'income' as const }];
  assert.equal(defaultCategory(income, 'income', '', null, false), 'pay');
});

test('earlier descriptions are offered from two letters, three at most, by word', () => {
  const past = ['שופרסל דיל', 'סופר פארם', 'שוק הכרמל', 'שופרסל', 'קפה שופן'];
  assert.deepEqual(descriptionMatches(past, 'ש'), []);
  assert.deepEqual(descriptionMatches(past, 'שו'), ['שופרסל דיל', 'שוק הכרמל', 'שופרסל']);
  assert.deepEqual(descriptionMatches(past, 'שופרסל'), ['שופרסל דיל']);
  assert.deepEqual(descriptionMatches(past, 'פארם'), ['סופר פארם']);
});

test('installments say what each month costs and when they end', () => {
  assert.equal(installmentHint(4800, '12', '2026-12-05'), '₪400 בחודש · עד נובמבר 2027');
  // The agorot that don't divide go on the first payment
  assert.equal(installmentHint(100, '3', '2026-12-05'), '₪33.34 ואז ₪33.33 בחודש · עד פברואר 2027');
  assert.equal(installmentHint(4800, '1', '2026-12-05'), 'בין 2 ל-60 תשלומים');
  assert.equal(installmentHint(4800, '61', '2026-12-05'), 'בין 2 ל-60 תשלומים');
  assert.equal(installmentHint(0.01, '2', '2026-12-05'), 'הסכום קטן מדי לחלוקה');
  assert.equal(installmentHint(NaN, '12', '2026-12-05'), '');
  assert.equal(installmentLine({ no: 3, total: 12 }, 3600), 'תשלום 3 מתוך 12 · נשארו ₪3,600');
  assert.equal(installmentLine({ no: 12, total: 12 }, 0), 'תשלום 12 מתוך 12 · התשלום האחרון');
  assert.equal(installmentLine({ no: 3, total: 12 }), 'תשלום 3 מתוך 12');
});

// ── Saving ──

test('the form refuses a missing amount, a missing category and a bad number of payments', () => {
  assert.equal(formError(form({ amount: '' }), false), 'נא להזין סכום תקין');
  assert.equal(formError(form({ amount: '0' }), false), 'נא להזין סכום תקין');
  assert.equal(formError(form({ categoryId: '' }), false), 'נא לבחור קטגוריה');
  // In a project, the project's category is the one that counts
  assert.equal(formError(form({ projectId: 'p1' }), false), 'נא לבחור קטגוריה');
  assert.equal(formError(form({ projectId: 'p1', projectCategoryId: 'pc1', categoryId: '' }), false), null);
  assert.equal(formError(form({ installments: true, installmentCount: '1' }), false), 'מספר התשלומים — בין 2 ל-60');
  assert.equal(formError(form({ installments: true, installmentCount: '6' }), false), null);
  assert.equal(formError(form(), false), null);
});

test('what is sent is the site\'s payload', () => {
  const sent = buildPayload(form({ amount: '1,250.5', description: '  מכולת ', owner: 'u2' }), { expense: true }, null);
  assert.deepEqual(sent, {
    amount: 1250.5, type: 'expense', category_id: 'c1', project_category_id: null, description: 'מכולת',
    date: '2026-12-05', owner: 'u2', is_recurring: false, recurring_frequency: null, recurring_end_date: null,
    receipt_path: null, project_id: null,
  });
});

test('whose it is goes only where the family asks, and a receipt only on an expense', () => {
  assert.equal(buildPayload(form({ owner: 'u2' }), {}, null).owner, null);
  assert.equal(buildPayload(form({ owner: 'shared' }), { expense: true }, null).owner, 'shared');
  const income = buildPayload(form({ type: 'income', receiptPath: 'f/r.webp' }), {}, null);
  assert.equal(income.receipt_path, null);
  assert.equal(buildPayload(form({ receiptPath: 'f/r.webp' }), {}, null).receipt_path, 'f/r.webp');
});

test('a transaction in a project sends the project\'s category and no household one', () => {
  const sent = buildPayload(form({ projectId: 'p1', projectCategoryId: 'pc1', categoryId: 'c1' }), {}, null);
  assert.equal(sent.category_id, null);
  assert.equal(sent.project_category_id, 'pc1');
  assert.equal(sent.project_id, 'p1');
});

test('installments go as a count, and never together with "recurring"', () => {
  const sent = buildPayload(form({ installments: true, installmentCount: '12', recurring: true }), {}, null);
  assert.equal(sent.installments, 12);
  assert.equal(sent.is_recurring, false);
  assert.equal(sent.recurring_frequency, null);
  // Not for income, and not when editing
  assert.equal(buildPayload(form({ type: 'income', installments: true, installmentCount: '12' }), {}, null).installments, undefined);
  assert.equal(buildPayload(form({ installments: true, installmentCount: '12' }), {}, tx()).installments, undefined);
});

test('editing one payment keeps its series as it was', () => {
  const original = tx({ installments: '12', installmentNo: '1', isRecurring: true, recurringFrequency: 'monthly_same', recurringEndDate: '2027-11-05' });
  const sent = buildPayload({ ...formFromTx(original), recurring: false }, {}, original);
  assert.equal(sent.is_recurring, true);
  assert.equal(sent.recurring_frequency, 'monthly_same');
  assert.equal(sent.recurring_end_date, '2027-11-05');
});

test('a save says what it was asked to do', () => {
  assert.equal(saveQuery({ series: false, scope: '', confirmed: false }), '');
  assert.equal(saveQuery({ series: true, scope: '', confirmed: false }), '?from_now=1');
  assert.equal(saveQuery({ series: false, scope: 'following', confirmed: true }), '?scope=following&confirm=1');
});

// ── A charge of a series ──

const charge = tx({ recurringParentId: 'tpl', date: '2026-12-01' });
const changed = (original: Tx, over: Partial<Form>) => {
  const opened = formFromTx(original);
  return [snapshot(opened), snapshot({ ...opened, ...over })] as const;
};

test('changing this month\'s charge asks "only this month, or the following too?"', () => {
  const [before, now] = changed(charge, { amount: '130' });
  assert.equal(seriesScope(charge, before, now, { series: false }, NOW), 'ask');
});

test('changing only its date asks nothing', () => {
  const [before, now] = changed(charge, { date: '2026-12-02' });
  assert.equal(seriesScope(charge, before, now, { series: false }, NOW), '');
});

test('a past month changes alone; the series\' own first transaction has to be told so', () => {
  const old = tx({ recurringParentId: 'tpl', date: '2026-10-01' });
  let [before, now] = changed(old, { amount: '130' });
  assert.equal(seriesScope(old, before, now, { series: false }, NOW), '');
  const first = tx({ isRecurring: true, recurringFrequency: 'monthly_1', date: '2026-10-01' });
  [before, now] = changed(first, { amount: '130' });
  assert.equal(seriesScope(first, before, now, { series: false }, NOW), 'one');
});

test('a change to the series itself is not a question about one charge', () => {
  const first = tx({ isRecurring: true, recurringFrequency: 'monthly_1', date: '2026-12-01' });
  let [before, now] = changed(first, { amount: '130', frequency: 'weekly' });
  assert.equal(seriesScope(first, before, now, { series: false }, NOW), '');
  [before, now] = changed(first, { amount: '130', date: '2026-12-02' });
  assert.equal(seriesScope(first, before, now, { series: false }, NOW), '');
  [before, now] = changed(first, { amount: '130' });
  assert.equal(seriesScope(first, before, now, { series: true }, NOW), '');
  assert.equal(seriesScope(first, before, now, { series: false }, NOW), 'ask');
});

test('a payment and a plain transaction are never asked about', () => {
  const payment = tx({ recurringParentId: 'tpl', installments: '12', installmentNo: '3', date: '2026-12-01' });
  let [before, now] = changed(payment, { amount: '130' });
  assert.equal(seriesScope(payment, before, now, { series: false }, NOW), '');
  [before, now] = changed(tx(), { amount: '130' });
  assert.equal(seriesScope(tx(), before, now, { series: false }, NOW), '');
});

test('"this month is the last time" is offered on this month\'s charge only', () => {
  assert.equal(canStopAfterThisMonth(charge, { series: false }, NOW), true);
  assert.equal(canStopAfterThisMonth(tx({ recurringParentId: 'tpl', date: '2026-11-01' }), { series: false }, NOW), false);
  assert.equal(canStopAfterThisMonth(charge, { series: true }, NOW), false);
  assert.equal(canStopAfterThisMonth(tx({ date: '2026-12-01' }), { series: false }, NOW), false);
  assert.equal(canStopAfterThisMonth({ ...charge, installments: '6', installmentNo: '2' }, { series: false }, NOW), false);
});

// ── Undo ──

test('"undo" after an edit puts the old values back, if the row is still as it was saved', () => {
  const body = undoBody(tx({ userId: '' }), {
    id: 't1', amount: 130, type: 'expense', date: '2026-12-03', description: null, category_id: 'c1', user_id: null,
  });
  assert.equal(body.amount, 120);
  assert.equal(body.owner, 'shared');
  assert.equal(body.category_id, 'c1');
  assert.deepEqual(body.if_match, {
    amount: 130, type: 'expense', date: '2026-12-03', description: '', category_id: 'c1',
    project_category_id: null, user_id: null,
  });
});

test('a restored transaction comes back without its receipt', () => {
  const body = restoreBody(tx());
  assert.equal(body.receipt_path, null);
  assert.equal(body.amount, 120);
});

test('a restored transaction comes back to whoever it belonged to, and a shared one stays shared', () => {
  assert.equal(restoreBody(tx({ userId: 'u2' })).owner, 'u2');
  // Sent with no owner, the server would hand it to whoever pressed "undo"
  assert.equal(restoreBody(tx({ userId: '' })).owner, 'shared');
});

test('the message after a save says what happened, and offers "undo" only for one transaction', () => {
  assert.deepEqual(savedMessage({}, { isNew: true, series: false }), { text: 'העסקה נוספה', error: false, undo: true });
  assert.deepEqual(savedMessage({}, { isNew: false, series: false }), { text: 'העסקה עודכנה', error: false, undo: true });
  assert.equal(savedMessage({}, { isNew: false, series: true }).text, 'העסקה הקבועה עודכנה');
  assert.equal(
    savedMessage({ budget_note: 'עברתם את התקציב של סופר ב-₪40' }, { isNew: true, series: false }).text,
    'העסקה נוספה. עברתם את התקציב של סופר ב-₪40',
  );
  assert.deepEqual(savedMessage({ series_from: '2026-12-01' }, { isNew: false, series: true }), {
    text: 'העסקה הקבועה עודכנה — מ-01.12 והלאה. החודשים הקודמים לא השתנו', error: false, undo: false,
  });
  assert.deepEqual(savedMessage({ series_error: 'העסקה עודכנה, אבל החודשים הבאים לא השתנו — נסו שוב' }, { isNew: false, series: false }), {
    text: 'העסקה עודכנה, אבל החודשים הבאים לא השתנו — נסו שוב', error: true, undo: false,
  });
});

// ── Questions ──

test('the duplicate question says which transaction it found', () => {
  const q = duplicateQuestion({ amount: 86.5, date: '2026-12-05', description: 'מכולת', by: 'אור', time: '18:32' }, 'סופר', NOW);
  assert.equal(q.message, 'סופר · ₪86.50 · היום · מכולת\nהוזנה ע״י אור ב-18:32');
  assert.equal(duplicateQuestion({ amount: 40, date: '2026-12-01' }, 'קפה', NOW).message, 'קפה · ₪40 · 01.12');
});

test('the unusual-amount question speaks of saving for savings', () => {
  assert.equal(unusualQuestion({ min: 40, max: 320 }, 5000, 'expense', 'סופר').title, '₪5,000 על סופר?');
  assert.equal(unusualQuestion({ min: 40, max: 320 }, 5000, 'expense', 'סופר').message, 'בדרך כלל אתם מוציאים שם בין ₪40 ל-₪320');
  assert.equal(unusualQuestion({ min: 40, max: 320 }, 5000, 'savings', 'פנסיה').message, 'בדרך כלל אתם מפרישים שם בין ₪40 ל-₪320');
});

test('deleting a recurring charge says how many go with it', () => {
  assert.deepEqual(seriesDeleteQuestion(charge, 1), {
    title: 'זו עסקה קבועה',
    message: 'אפשר למחוק רק את זו, או למחוק אותה ולעצור את העסקה הקבועה. מה שנרשם לפני כן יישאר.',
    one: 'רק את זו', all: 'מחיקה ועצירת העסקה הקבועה',
  });
  assert.equal(seriesDeleteQuestion(charge, 2).message,
    'אפשר למחוק רק את זו, או למחוק אותה ואת זו שנרשמה אחריה ולעצור את העסקה הקבועה. מה שנרשם לפני כן יישאר.');
  assert.equal(seriesDeleteQuestion(charge, 4).message,
    'אפשר למחוק רק את זו, או למחוק אותה ואת 3 שנרשמו אחריה ולעצור את העסקה הקבועה. מה שנרשם לפני כן יישאר.');
  assert.equal(seriesDeleteQuestion(charge, 4).all, 'מחיקת 4 ועצירת העסקה הקבועה');
});

test('deleting a payment speaks of payments, by their numbers', () => {
  const payment = (no: string) => tx({ recurringParentId: 'tpl', installments: '12', installmentNo: no });
  assert.equal(seriesDeleteQuestion(payment('1'), 1).message, 'זה תשלום 1 מתוך 12. מחיקת כל התשלומים מוחקת את העסקה כולה.');
  assert.equal(seriesDeleteQuestion(payment('2'), 1).message, 'זה תשלום 2 מתוך 12. תשלום 1 יישאר בכל מקרה.');
  assert.equal(seriesDeleteQuestion(payment('5'), 1).message, 'זה תשלום 5 מתוך 12. תשלומים 1 עד 4 יישארו בכל מקרה.');
  // The payments ahead aren't recorded yet: counted from the numbers, not from the server's count
  assert.equal(seriesDeleteQuestion(payment('5'), 1).all, 'מחיקת 8 תשלומים (5 עד 12)');
  const last = seriesDeleteQuestion(payment('12'), 1);
  assert.equal(last.title, 'למחוק את התשלום האחרון?');
  assert.equal(last.all, undefined);
});

test('the message after deleting from a series says what stayed', () => {
  assert.equal(seriesDeletedMessage(charge, 'one', 1), 'העסקה נמחקה. שאר החודשים של העסקה הקבועה נשארו');
  assert.equal(seriesDeletedMessage(charge, 'later', 3), '3 עסקאות נמחקו, והעסקה הקבועה נעצרה');
  assert.equal(seriesDeletedMessage(charge, 'later', 1), 'עסקה אחת נמחקה, והעסקה הקבועה נעצרה');
  const payment = tx({ recurringParentId: 'tpl', installments: '12', installmentNo: '5' });
  assert.equal(seriesDeletedMessage(payment, 'one', 1), 'התשלום נמחק. שאר התשלומים נשארו');
  assert.equal(seriesDeletedMessage(payment, 'later', 1), '8 תשלומים נמחקו, והעסקה בתשלומים נעצרה');
});

test('a message stays longer when it is long, and longest when it can be undone', () => {
  assert.equal(toastMs('העסקה נוספה', false), 2600);
  assert.equal(toastMs('העסקה הקבועה עודכנה — מ-01.12 והלאה. החודשים הקודמים לא השתנו', false), 4500);
  assert.equal(toastMs('העסקה נמחקה', true), 6000);
});

test('the budget note belongs to a new transaction only', () => {
  assert.equal(
    savedMessage({ budget_note: 'עברתם את התקציב' }, { isNew: false, series: false }).text, 'העסקה עודכנה',
  );
});

test('"this month is the last time" fills the last date only for a series that started and is charged monthly', () => {
  const series = form({ recurring: true, frequency: 'monthly_1', date: '2026-10-01' });
  assert.equal(canFillLastTime(series, NOW), true);
  assert.equal(canFillLastTime({ ...series, date: '2027-01-01' }, NOW), false); // has not started
  assert.equal(canFillLastTime({ ...series, date: '2026-12-31' }, NOW), true);
  assert.equal(canFillLastTime({ ...series, frequency: 'yearly' }, NOW), false);
  assert.equal(canFillLastTime({ ...series, frequency: 'bimonthly' }, NOW), false);
  assert.equal(canFillLastTime({ ...series, recurring: false }, NOW), false);
});

test('the last-time question names this month and the next, across a year\'s end', () => {
  const q = lastTimeQuestion('חדר כושר', NOW);
  assert.equal(q.message, 'חדר כושר: העסקה של דצמבר תישאר, ומינואר העסקה הקבועה תיעצר.');
  assert.equal(q.yes, 'כן, לעצור אחרי דצמבר');
  assert.equal(lastTimeQuestion('', NOW).message, 'העסקה של דצמבר תישאר, ומינואר העסקה הקבועה תיעצר.');
});

test('the scope question names the charge\'s own month', () => {
  const q = scopeQuestion(tx({ date: '2026-11-10' }));
  assert.equal(q.one, 'רק את נובמבר');
  assert.match(q.message, /רק את נובמבר, או גם/);
});

test('the question before creating past charges says how many', () => {
  assert.equal(retroQuestion({ will_create: 14, error: 'ייווצרו 14 עסקאות' }).title, 'ליצור 14 עסקאות אחורה?');
});

test('a charge still ahead is asked about by its own day and month', () => {
  const q = projectedQuestion('חדר כושר', '2027-01-05');
  assert.equal(q.title, 'חדר כושר');
  assert.equal(q.message, 'עסקה קבועה שצפויה ב-5 בינואר.');
  assert.equal(q.skip, 'דילוג על ינואר');
  assert.equal(q.skipped, 'דילגנו על חדר כושר בינואר');
});

// ── A scanned receipt ──

const grid: Category[] = [
  { id: 'food', type: 'expense', icon: '🛒', name: 'סופר ומזון' },
  { id: 'fuel', type: 'expense', icon: '🚗', name: 'רכב' },
];

test('a scan fills the amount, the shop, the date and a category the grid shows', () => {
  const { patch, marked } = scanFill(
    { amount: 1286.5, merchant: 'שופרסל', date: '2026-12-03', category_id: 'food', receipt_path: 'fam/a.jpg' }, grid, false,
  );
  assert.deepEqual(patch, {
    amount: '1,286.50', receiptPath: 'fam/a.jpg', description: 'שופרסל', date: '2026-12-03',
    categoryId: 'food', projectCategoryId: '',
  });
  assert.deepEqual(marked, { amount: true, description: true, date: true });
});

test('a scan leaves alone what it did not read', () => {
  const { patch, marked } = scanFill({ amount: 40, merchant: '', date: null, category_id: null, receipt_path: null }, grid, false);
  // No description, date or category in the patch: what the person chose stays
  assert.deepEqual(patch, { amount: '40', receiptPath: '' });
  assert.deepEqual(marked, { amount: true, description: false, date: false });
});

test('a scan never picks a category the grid does not show, nor a date that is not one', () => {
  const { patch, marked } = scanFill({ amount: 40, date: '03/12/2026', category_id: 'gone' }, grid, false);
  assert.equal('categoryId' in patch, false);
  assert.equal('date' in patch, false);
  assert.equal(marked.date, false);
});

test('inside a project a scanned category is the project\'s own', () => {
  const { patch } = scanFill({ amount: 40, category_id: 'food' }, grid, true);
  assert.equal(patch.projectCategoryId, 'food');
  assert.equal(patch.categoryId, '');
});

test('a shop name longer than the field holds is cut to it', () => {
  assert.equal(scanFill({ amount: 1, merchant: 'א'.repeat(120) }, grid, false).patch.description?.length, 80);
});

test('a field changed by hand is no longer marked as read from the receipt', () => {
  const all = { amount: true, description: true, date: true };
  assert.deepEqual(unmark(all, { amount: '5' }), { amount: false, description: true, date: true });
  assert.deepEqual(unmark(all, { description: '' }), { amount: true, description: false, date: true });
  assert.deepEqual(unmark(all, { date: '2026-12-01' }), { amount: true, description: true, date: false });
  // A change elsewhere marks nothing off, and hands back the same object: nothing is drawn again
  assert.equal(unmark(all, { categoryId: 'fuel' }), all);
});

test('a photo is brought down to 1200 on its long side, and a small one is left alone', () => {
  assert.deepEqual(shrinkTo(4032, 3024), { width: 1200 });
  assert.deepEqual(shrinkTo(3024, 4032), { height: 1200 });
  assert.deepEqual(shrinkTo(1200, 1300), { height: 1200 });
  assert.equal(shrinkTo(1200, 900), null);
  assert.equal(shrinkTo(800, 1200), null);
});

test('a failed scan: the server\'s own sentence, typing by hand with no network, and a plain one otherwise', () => {
  // A refusal the server worded is said as it is
  assert.equal(
    scanFailure({ kind: 'refused', message: 'הגעתם למכסת הסריקות החודשית (30). ניתן להמשיך ולהזין ידנית.', data: { error: 'x' } }),
    'הגעתם למכסת הסריקות החודשית (30). ניתן להמשיך ולהזין ידנית.',
  );
  assert.equal(scanFailure({ kind: 'server', message: 'סריקת הקבלות אינה זמינה כרגע.', data: { error: 'x' } }), 'סריקת הקבלות אינה זמינה כרגע.');
  // No answer at all: the way on is to type
  assert.equal(
    scanFailure({ kind: 'network', message: 'אין חיבור לשרת.', data: null }),
    'אין חיבור לשרת. אפשר גם להזין ידנית.',
  );
  // A proxy's error page, or something that is not an answer: nothing of it is shown
  assert.equal(scanFailure({ kind: 'server', message: 'אירעה שגיאה בשרת.', data: null }), SCAN_TEXT.failed);
  assert.equal(scanFailure(null), SCAN_TEXT.failed);
});

test('the project row starts with "ללא", then the projects by name', () => {
  const project = (id: string, name: string) => ({ id, name, icon: '', archived: false, track_expense: true, track_income: false, track_savings: false });
  assert.deepEqual(projectChoices([]), [{ key: '', label: 'ללא' }]);
  assert.deepEqual(projectChoices([project('a', 'חופשה ביוון'), project('b', 'שיפוץ')] as never), [
    { key: '', label: 'ללא' }, { key: 'a', label: 'חופשה ביוון' }, { key: 'b', label: 'שיפוץ' },
  ]);
});

test('the description example fits the type, with no "למשל"', () => {
  assert.deepEqual(DESCRIPTION_EXAMPLES, {
    expense: 'שופרסל, דלק…', income: 'משכורת, מתנה…', savings: 'קופת גמל, פיקדון…',
  });
});
