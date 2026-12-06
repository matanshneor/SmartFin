import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  filterLabel, filterParams, groupsOf, NO_FILTERS, rowOf, searchPath, summaryOf, whoChips, type Answer, type Found,
} from './search.ts';
import { txFromAttrs } from './tx.ts';

// Noon in Israel on 6 December 2026
const now = new Date('2026-12-06T10:00:00Z');

const found = (over: Partial<Found> = {}): Found => ({
  id: 't1', type: 'expense', amount: 87.5, description: 'שופרסל', date: '2026-12-03',
  category_id: 'c-food', project_category_id: null, category_name: 'סופר', category_icon: '🛒',
  user_id: 'u1', is_recurring: false, recurring_frequency: null, recurring_end_date: null,
  recurring_parent_id: null, installments: null, installment_no: null,
  project_id: null, project_name: null, project_icon: null, has_receipt: false,
  ...over,
});

test('there is something to ask from two letters, a number, or a filter', () => {
  assert.equal(searchPath('', NO_FILTERS, now), null);
  assert.equal(searchPath(' ש ', NO_FILTERS, now), null, 'one letter is not a search');
  assert.equal(searchPath('שו', NO_FILTERS, now), '/api/search?q=%D7%A9%D7%95');
  assert.equal(searchPath('  סופר ירוק ', NO_FILTERS, now), '/api/search?q=%D7%A1%D7%95%D7%A4%D7%A8%20%D7%99%D7%A8%D7%95%D7%A7');
  assert.equal(searchPath('7', NO_FILTERS, now), '/api/search?q=7', 'a single digit is an amount');
  assert.equal(searchPath('', { ...NO_FILTERS, who: 'shared' }, now), '/api/search?q=&who=shared', 'a filter alone is a search');
  assert.equal(searchPath('a&b=c', NO_FILTERS, now), '/api/search?q=a%26b%3Dc', 'what is typed cannot add to the address');
});

test('the filters that are on are what the address carries', () => {
  assert.deepEqual(filterParams(NO_FILTERS, now), []);
  assert.deepEqual(filterParams({ ...NO_FILTERS, who: 'u 1&x' }, now), ['who=u%201%26x']);
  assert.deepEqual(filterParams({ who: 'u1', when: 'month', min: ' 1,200 ', max: '5000' }, now),
    ['who=u1', 'from=2026-12-01', 'min=1200', 'max=5000']);
  assert.deepEqual(filterParams({ ...NO_FILTERS, min: ' , ' }, now), [], 'a field with no amount in it is off');
  assert.deepEqual(filterParams({ ...NO_FILTERS, min: '50' }, now), ['min=50'], 'each amount by itself');
  assert.deepEqual(filterParams({ ...NO_FILTERS, max: '300' }, now), ['max=300']);
  assert.equal(
    searchPath('קפה', { who: 'u1', when: 'year', min: '', max: '40' }, now),
    '/api/search?q=%D7%A7%D7%A4%D7%94&who=u1&from=2026-01-01&max=40',
    'the text and every filter, each a parameter of its own',
  );
});

test('"מתי" reaches back to the first of this month, of two months ago, or of the year', () => {
  const from = (when: 'month' | '3m' | 'year', at = now) => filterParams({ ...NO_FILTERS, when }, at)[0];
  assert.equal(from('month'), 'from=2026-12-01');
  assert.equal(from('3m'), 'from=2026-10-01');
  assert.equal(from('year'), 'from=2026-01-01');
  // Across the turn of a year
  const february = new Date('2027-02-10T10:00:00Z');
  assert.equal(from('3m', february), 'from=2026-12-01');
  assert.equal(from('year', february), 'from=2027-01-01');
  // The month is Israel's: there it is already January
  assert.equal(from('month', new Date('2026-12-31T22:30:00Z')), 'from=2027-01-01');
});

test('the button says how many filters are on', () => {
  assert.equal(filterLabel(0), 'סינון');
  assert.equal(filterLabel(2), 'סינון · 2');
});

test('"של מי" offers everybody, the shared ones and each member by first name', () => {
  assert.deepEqual(whoChips([{ id: 'u1', name: 'מתן שניאור' }]), [], 'one person: nobody to choose between');
  assert.deepEqual(whoChips([{ id: 'u1', name: 'מתן שניאור' }, { id: 'u2', name: 'מיכל' }]),
    [['', 'הכל'], ['shared', 'משותפת'], ['u1', 'מתן'], ['u2', 'מיכל']]);
});

test('the summary says how many were found and what they come to', () => {
  const answer = (over: Partial<Answer>): Answer => ({
    results: [], count: 0, truncated: false, totals: { expense: 0, income: 0, savings: 0 }, ...over,
  });
  assert.equal(summaryOf(answer({})), 'לא נמצאו עסקאות');
  assert.equal(summaryOf(answer({ count: 1, totals: { expense: 87.5, income: 0, savings: 0 } })), 'נמצאה עסקה אחת · הוצאות ₪87.50');
  assert.equal(
    summaryOf(answer({ count: 12, totals: { expense: 3400, income: 900, savings: 250 } })),
    'נמצאו 12 עסקאות · הוצאות ₪3,400 · הכנסות ₪900 · חיסכון ₪250',
  );
  assert.equal(summaryOf(answer({ count: 3, totals: { expense: 0, income: 0, savings: 40 } })), 'נמצאו 3 עסקאות · חיסכון ₪40');
  assert.equal(
    summaryOf(answer({ count: 240, truncated: true, results: Array.from({ length: 100 }, () => found()), totals: { expense: 9000, income: 0, savings: 0 } })),
    'נמצאו 240 עסקאות · הוצאות ₪9,000 · מוצגות 100 האחרונות',
  );
});

test('a result is listed as the site lists it', () => {
  const row = rowOf(found());
  assert.equal(row.day, '03.12');
  assert.equal(row.text, '🛒 שופרסל · סופר');
  assert.equal(row.amount, '-₪87.50');
  assert.equal(row.kind, 'expense');
  assert.equal(row.projected, false);
  assert.equal(row.installment, null);
  assert.equal(row.receipt, null);

  assert.equal(rowOf(found({ description: '' })).text, '🛒 סופר', 'no description: the category alone, once');
  assert.equal(rowOf(found({ description: '', category_icon: null })).text, 'סופר');
  assert.equal(
    rowOf(found({ project_id: 'p1', project_name: 'שיפוץ', project_icon: null })).text,
    '🛒 שופרסל · סופר · 🎯 שיפוץ',
  );
  assert.equal(rowOf(found({ project_id: 'p1', project_name: 'טיול', project_icon: '✈️' })).text, '🛒 שופרסל · סופר · ✈️ טיול');
  assert.equal(rowOf(found({ type: 'income', amount: 12000 })).amount, '+₪12,000');
  assert.equal(rowOf(found({ type: 'income', amount: 12000 })).kind, 'income');
  assert.equal(rowOf(found({ type: 'savings', amount: 500 })).amount, '₪500');
  assert.equal(rowOf(found({ installments: 12, installment_no: 3 })).installment, 'תשלום 3 מתוך 12');
  assert.equal(rowOf(found({ installments: 12, installment_no: null })).installment, null);
  assert.equal(rowOf(found({ has_receipt: true })).receipt, 'yes');
});

test('a result opens for editing as the transaction it is', () => {
  const tx = txFromAttrs(rowOf(found({
    is_recurring: true, recurring_frequency: 'monthly', recurring_end_date: '2027-06-01',
    project_id: 'p1', project_category_id: 'pc1', installments: 12, installment_no: 3,
  })).attrs);
  assert.deepEqual(tx, {
    id: 't1', amount: '87.5', type: 'expense', categoryId: 'c-food', projectCategoryId: 'pc1',
    description: 'שופרסל', date: '2026-12-03', userId: 'u1', isRecurring: true,
    recurringFrequency: 'monthly', recurringEndDate: '2027-06-01', recurringParentId: '',
    projectId: 'p1', installments: '12', installmentNo: '3',
  });
  // A shared one, a charge of a series: what is empty stays empty, never "null"
  const sharedRow = rowOf(found({ user_id: null, category_id: null, recurring_parent_id: 's1', is_recurring: null }));
  assert.deepEqual(sharedRow.attrs.filter(([, value]) => value === 'null' || value === 'undefined'), []);
  assert.deepEqual(sharedRow.attrs.find(([name]) => name === 'is-recurring'), ['is-recurring', 'false']);
  const shared = txFromAttrs(sharedRow.attrs);
  assert.equal(shared.userId, '');
  assert.equal(shared.categoryId, '');
  assert.equal(shared.recurringParentId, 's1');
  assert.equal(shared.isRecurring, false);
});

test('the results are grouped by month, in the order they came', () => {
  const groups = groupsOf([
    found({ id: 'a', date: '2026-12-03' }), found({ id: 'b', date: '2026-12-01' }),
    found({ id: 'c', date: '2026-11-28' }), found({ id: 'd', date: '2025-12-30' }),
  ]);
  assert.deepEqual(groups.map((group) => [group.key, group.title, group.rows.length]), [
    ['2026-12', 'דצמבר 2026', 2], ['2026-11', 'נובמבר 2026', 1], ['2025-12', 'דצמבר 2025', 1],
  ]);
  assert.deepEqual(groups[0].rows.map((row) => row.day), ['03.12', '01.12']);
  assert.deepEqual(groupsOf([]), []);
  // A month that comes again joins its group: no two groups share a key
  const mixed = groupsOf([
    found({ id: 'a', date: '2026-12-03' }), found({ id: 'c', date: '2026-11-28' }), found({ id: 'b', date: '2026-12-01' }),
  ]);
  assert.deepEqual(mixed.map((group) => [group.key, group.rows.map((row) => row.day)]), [
    ['2026-12', ['03.12', '01.12']], ['2026-11', ['28.11']],
  ]);
});
