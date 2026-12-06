import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  countText, isFiltering, matches, NO_FILTER, openCats, pickType, searchText, shownRows, stillValid, toggleCat,
  type CatRow, type Filter, type ListRow,
} from './alltx.ts';

type Made = ListRow & { id: string };

const row = (id: string, type: string, cat: string, amount: string, text: string, more: Partial<ListRow> & { search?: string } = {}): Made => ({
  id,
  attrs: [['id', id], ['amount', amount], ['type', type], ['cat-key', cat], ['search', more.search ?? '']],
  text,
  installment: more.installment ?? null,
  recurring: more.recurring ?? null,
});

// The server's order: newest first
const rows = [
  row('a', 'expense', 'food', '86.5', '🛒 מכולת', { search: 'סופר ומזון ' }),
  row('b', 'expense', 'fun', '318.9', '🥂 ארוחת ערב', { search: 'מסעדות ובילויים ' }),
  row('c', 'income', 'pay', '14200', '💼 משכורת', { recurring: 'חודשי', search: 'משכורת ' }),
  row('d', 'expense', 'food', '318.9', '🛒 Rami Levy', { search: 'סופר ומזון ' }),
  row('e', 'expense', 'home', '400', '🪑 מקרר חדש', { installment: 'תשלום 3 מתוך 12', search: 'ריהוט חופשה ביוון' }),
  row('f', 'savings', 'pc-1', '1500', '📈 קרן', { search: 'השקעות ' }),
];
const ids = (list: Made[]) => list.map((r) => r.id).join('');
const with_ = (over: Partial<Filter>): Filter => ({ ...NO_FILTER, ...over });

test('a search looks in the words shown, in the tag, and in the category and project names', () => {
  assert.equal(searchText(rows[0]), '🛒 מכולת  סופר ומזון ');
  assert.equal(ids(shownRows(rows, with_({ q: 'סופר' }))), 'ad', '"סופר" finds what was bought there');
  assert.equal(ids(shownRows(rows, with_({ q: 'rami' }))), 'd', 'capitals do not matter');
  assert.equal(ids(shownRows(rows, with_({ q: '  מכולת ' }))), 'a', 'nor do spaces around');
  assert.equal(ids(shownRows(rows, with_({ q: 'תשלום 3' }))), 'e');
  assert.equal(ids(shownRows(rows, with_({ q: 'חודשי' }))), 'c');
  assert.equal(ids(shownRows(rows, with_({ q: 'יוון' }))), 'e', 'the project it belongs to');
  assert.equal(ids(shownRows(rows, with_({ q: 'אין כזה' }))), '');
  // An installment's tag is shown in place of "חודשי", and so is what is searched
  assert.ok(!searchText({ ...rows[4], recurring: 'חודשי' }).includes('חודשי'));
});

test('the words, the type and the categories all have to agree', () => {
  assert.equal(ids(shownRows(rows, NO_FILTER)), 'abcdef');
  assert.equal(ids(shownRows(rows, with_({ type: 'expense' }))), 'abde');
  assert.equal(ids(shownRows(rows, with_({ type: 'income' }))), 'c');
  assert.equal(ids(shownRows(rows, with_({ type: 'expense', cats: ['food'] }))), 'ad');
  assert.equal(ids(shownRows(rows, with_({ type: 'expense', cats: ['food', 'home'] }))), 'ade', 'several categories add up');
  assert.equal(ids(shownRows(rows, with_({ type: 'expense', cats: ['food'], q: 'rami' }))), 'd');
  assert.equal(ids(shownRows(rows, with_({ type: 'income', cats: ['food'] }))), '');
  assert.ok(matches(rows[2], with_({ type: 'income', q: 'משכורת' })));
  assert.ok(!matches(rows[2], with_({ type: 'expense', q: 'משכורת' })));
});

test('by amount the largest comes first, and equal amounts keep their order', () => {
  assert.equal(ids(shownRows(rows, with_({ sort: 'amount' }))), 'cfebda');
  assert.equal(ids(shownRows(rows, with_({ sort: 'amount', type: 'expense' }))), 'ebda', 'b before d: the server listed it first');
  assert.equal(ids(shownRows(rows, with_({ sort: 'date', type: 'expense' }))), 'abde', 'by date is the order that arrived');
  // The list that arrived is left as it was
  assert.equal(ids(rows), 'abcdef');
  // An amount that cannot be read counts as nothing, and does not break the order
  const odd = [row('x', 'expense', 'food', '?', 'x'), row('y', 'expense', 'food', '5', 'y'), row('z', 'expense', 'food', '9', 'z')];
  assert.equal(ids(shownRows(odd, with_({ sort: 'amount' }))), 'zyx');
});

test('the count says how many, and with categories chosen also how much', () => {
  assert.equal(countText(16, shownRows(rows, NO_FILTER), NO_FILTER), '16', 'the month\'s own number when nothing is filtered');
  const typed = with_({ type: 'expense' });
  assert.equal(countText(16, shownRows(rows, typed), typed), '4');
  const searched = with_({ q: 'סופר' });
  assert.equal(countText(16, shownRows(rows, searched), searched), '2');
  const food = with_({ type: 'expense', cats: ['food'] });
  assert.equal(countText(16, shownRows(rows, food), food), '2 · ₪405', '86.5 + 318.9, rounded');
  const big = with_({ type: 'income', cats: ['pay'] });
  assert.equal(countText(16, shownRows(rows, big), big), '1 · ₪14,200');
  const none = with_({ type: 'expense', cats: ['food'], q: 'אין' });
  assert.equal(countText(16, shownRows(rows, none), none), '0 · ₪0');
  // An amount that cannot be read adds nothing, and the rest is still summed
  assert.equal(countText(16, [row('x', 'expense', 'food', '?', 'x'), row('y', 'expense', 'food', '5', 'y')], food), '2 · ₪5');
  assert.ok(!isFiltering(with_({ q: '   ', sort: 'amount' })), 'spaces and a sort are not a filter');
  assert.ok(isFiltering(with_({ q: 'a' })) && isFiltering(with_({ type: 'income' })) && isFiltering(with_({ cats: ['x'] })));
});

const catRows: CatRow[] = [
  { type: 'expense', label: 'קטגוריות הוצאות', all: 'כל ההוצאות', hidden: true, chips: [{ key: 'food', text: '🛒 סופר', amount: '₪405' }, { key: 'home', text: '🪑 ריהוט', amount: '₪400' }] },
  { type: 'income', label: 'קטגוריות הכנסות', all: 'כל ההכנסות', hidden: true, chips: [{ key: 'pay', text: '💼 משכורת', amount: '₪14,200' }] },
];
const types: [string, string][] = [['expense', 'הוצאות'], ['income', 'הכנסות']];

test('choosing a type opens its categories, and none of them is chosen', () => {
  const food = toggleCat(pickType(NO_FILTER, 'expense'), 'food');
  assert.deepEqual(food.cats, ['food']);
  assert.deepEqual(pickType(food, 'income'), with_({ type: 'income' }), 'the other type starts clean');
  assert.deepEqual(pickType(food, ''), NO_FILTER, '"הכל" too');
  // What was typed and the order are kept
  assert.deepEqual(pickType(with_({ q: 'x', sort: 'amount', type: 'expense', cats: ['food'] }), 'income'),
    with_({ q: 'x', sort: 'amount', type: 'income' }));
});

test('a tap on a category adds it, another removes it, and "all" clears them', () => {
  const one = toggleCat(with_({ type: 'expense' }), 'food');
  const two = toggleCat(one, 'home');
  assert.deepEqual(two.cats, ['food', 'home']);
  assert.deepEqual(toggleCat(two, 'food').cats, ['home']);
  assert.deepEqual(toggleCat(two, '').cats, []);
  assert.equal(toggleCat(two, '').type, 'expense', 'the type stays');
  assert.deepEqual(one.cats, ['food'], 'the filter handed in is not changed');
});

test('the open row of categories is the chosen type\'s, or the only type\'s', () => {
  assert.equal(openCats(catRows, NO_FILTER), null, 'several types and none chosen: no row');
  assert.equal(openCats(catRows, with_({ type: 'income' }))?.type, 'income');
  assert.equal(openCats(catRows, with_({ type: 'savings' })), null);
  const only = [{ ...catRows[0], hidden: false }];
  assert.equal(openCats(only, NO_FILTER)?.type, 'expense', 'a month of expenses only shows them at once');
});

test('a type or a category that left the month is let go of', () => {
  const kept = with_({ type: 'expense', cats: ['food'], q: 'x', sort: 'amount' });
  assert.equal(stillValid(kept, types, catRows), kept, 'nothing changed: the same filter');
  assert.deepEqual(stillValid(with_({ type: 'expense', cats: ['food', 'gone'] }), types, catRows),
    with_({ type: 'expense', cats: ['food'] }));
  assert.deepEqual(stillValid(with_({ type: 'savings', cats: ['pc-1'], q: 'x' }), types, catRows), with_({ q: 'x' }),
    'the last savings row was deleted');
  // One type only: its categories stay chosen with no type picked
  const only = [{ ...catRows[0], hidden: false }];
  const chosen = with_({ cats: ['home'] });
  assert.equal(stillValid(chosen, [], only), chosen);
  assert.deepEqual(stillValid(with_({ cats: ['pay'] }), [], only), NO_FILTER);
});
