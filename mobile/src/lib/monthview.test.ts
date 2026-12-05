import assert from 'node:assert/strict';
import { test } from 'node:test';

import { currentJump, emptyOther, jumpsOf, landing, partsOf, sliceLanding, swipeTo, type Month } from './monthview.ts';

const hero: Month['hero'] = { net: { kind: 'surplus', text: '₪1,200' }, chips: [] };
const category = (anchor: string) => ({
  kind: 'category' as const, anchor, color: 0, icon: '🛒', name: 'סופר', pct: '40', amount: '₪400', rows: [],
});

const full: Month = {
  hero, empty: false, ahead: null,
  expense: {
    chart: { total: '₪1,000', split: null },
    items: [category('cat-7'), { kind: 'project', anchor: null, color: 1, icon: '🏝', name: 'חופשה', amount: '₪600' }],
    zero: null,
  },
  income: null,
  savings: null,
  members: [{ type: 'expense', title: 'הוצאות לפי בן משפחה', rows: [] }],
  all: { preview: [], screen: null },
  projects: [{ icon: '🏝', name: 'חופשה', amounts: [], rows: [] }],
};
const bare: Month = { hero, empty: false, ahead: null, expense: { chart: null, items: [], zero: null }, income: null, savings: null, members: [], all: null, projects: [] };
const nothing: Month = { hero, empty: true, ahead: null };

test('a month has its three breakdowns, and the parts that have something in them', () => {
  assert.deepEqual(partsOf(full), ['expense-breakdown', 'income-breakdown', 'savings-breakdown', 'members-expense', 'allTx', 'month-projects']);
  assert.deepEqual(partsOf(bare), ['expense-breakdown', 'income-breakdown', 'savings-breakdown'],
    'a type with no transaction still has its row');
  assert.deepEqual(partsOf(nothing), [], 'a month with nothing in it has no parts');
  // Fields the server may leave out altogether
  assert.deepEqual(partsOf({ hero, empty: false, ahead: null }), ['expense-breakdown', 'income-breakdown', 'savings-breakdown']);
});

test('the shortcuts are the parts that are there, in the screen\'s order', () => {
  assert.deepEqual(jumpsOf(partsOf(full)), [
    { id: 'expense-breakdown', label: 'הוצאות' }, { id: 'income-breakdown', label: 'הכנסות' },
    { id: 'savings-breakdown', label: 'חיסכון' }, { id: 'allTx', label: 'עסקאות' }, { id: 'month-projects', label: 'פרויקטים' },
  ]);
  assert.deepEqual(jumpsOf(partsOf(bare)).map((jump) => jump.id), ['expense-breakdown', 'income-breakdown', 'savings-breakdown'],
    '"by family member" has no shortcut');
  assert.deepEqual(jumpsOf(['month-projects', 'allTx']).map((jump) => jump.id), ['allTx', 'month-projects']);
  assert.deepEqual(jumpsOf(['allTx']), [], 'one shortcut is none');
  assert.deepEqual(jumpsOf([]), []);
});

test('an address lands on the part it names', () => {
  assert.deepEqual(landing('income-breakdown', full), { part: 'income-breakdown' });
  assert.deepEqual(landing('allTx', full), { part: 'allTx' });
  assert.deepEqual(landing('members-expense', full), { part: 'members-expense' });
  assert.equal(landing('', full), null);
  assert.equal(landing(null, full), null);
  assert.equal(landing('somewhere', full), null, 'a name the screen does not have');
  assert.equal(landing('month-projects', bare), null, 'a part this month does not have');
  assert.equal(landing('expense-breakdown', nothing), null, 'a month with nothing in it has nowhere to land');
});

test('a category opens inside the expenses, and one that is gone lands on them as a whole', () => {
  assert.deepEqual(landing('cat-7', full), { part: 'expense-breakdown', row: 0 });
  const later: Month = { ...full, expense: { ...full.expense!, items: [category('cat-3'), ...full.expense!.items] } };
  assert.deepEqual(landing('cat-7', later), { part: 'expense-breakdown', row: 1 }, 'its place in the list');
  assert.deepEqual(landing('cat-99', full), { part: 'expense-breakdown' }, 'deleted meanwhile');
  assert.deepEqual(landing('cat-7', bare), { part: 'expense-breakdown' });
  assert.deepEqual(landing('cat-7', { hero, empty: false, ahead: null }), { part: 'expense-breakdown' }, 'no expenses sent at all');
  // A project in the breakdown is not a category, whatever its anchor says
  const odd: Month = { ...full, expense: { ...full.expense!, items: [{ ...category('cat-5'), kind: 'project' }] } };
  assert.deepEqual(landing('cat-5', odd), { part: 'expense-breakdown' });
  assert.equal(landing('cat-7', nothing), null);
});

test('a slice of a chart lands on its row', () => {
  const source = { color: 2, icon: '💼', name: 'משכורת', pct: '100', amount: '₪9,000', rows: [] };
  const paid: Month = { ...full, income: { chart: { total: '₪9,000' }, sources: [source], projects: [] } };
  assert.deepEqual(sliceLanding('expense-breakdown', 0, full), { part: 'expense-breakdown', row: 0 });
  assert.equal(sliceLanding('expense-breakdown', 1, full), null, 'a project has nothing to open here');
  const two: Month = { ...full, expense: { ...full.expense!, items: [category('cat-3'), category('cat-7')] } };
  assert.deepEqual(sliceLanding('expense-breakdown', 1, two), { part: 'expense-breakdown', row: 1 }, 'the second slice, the second row');
  assert.equal(sliceLanding('expense-breakdown', 2, full), null, 'no such row');
  assert.equal(sliceLanding('expense-breakdown', 0, nothing), null);
  assert.deepEqual(sliceLanding('income-breakdown', 0, paid), { part: 'income-breakdown', row: 0 });
  assert.equal(sliceLanding('income-breakdown', 1, paid), null);
  assert.equal(sliceLanding('income-breakdown', 0, full), null, 'a month with no income');
});

test('"by family member" that is not shown falls back to the type\'s own breakdown', () => {
  assert.deepEqual(landing('members-income', full), { part: 'income-breakdown' });
  assert.deepEqual(landing('members-savings', bare), { part: 'savings-breakdown' });
  assert.equal(landing('members-other', full), null);
  assert.equal(landing('xmembers-income', full), null);
});

test('the marked shortcut is the last part that passed under the bar', () => {
  const jumps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const tops = { a: 300, b: 900, c: 1500 };
  assert.equal(currentJump(jumps, tops, 0, 120, false), null, 'still above the first part');
  assert.equal(currentJump(jumps, tops, 180, 120, false), 'a', 'its top is exactly at the line');
  assert.equal(currentJump(jumps, tops, 179, 120, false), null);
  assert.equal(currentJump(jumps, tops, 800, 120, false), 'b');
  assert.equal(currentJump(jumps, tops, 5000, 120, false), 'c');
  assert.equal(currentJump(jumps, tops, 800, 120, true), 'c', 'at the end of the screen it is the last one');
  assert.equal(currentJump(jumps, { a: 300, c: 1500 }, 5000, 120, false), 'c', 'a part not measured yet is passed over');
  assert.equal(currentJump(jumps, { a: 300, b: 900 }, 1000, 120, false), 'b', 'and is never the marked one');
  assert.equal(currentJump([], tops, 800, 120, true), null);
});

test('a drag changes the month by where it is heading', () => {
  assert.equal(swipeTo(-80, 0), 'older', 'to the left is the earlier month');
  assert.equal(swipeTo(80, 0), 'newer');
  assert.equal(swipeTo(-59, 0), null, 'too short');
  assert.equal(swipeTo(-60, 0), 'older');
  assert.equal(swipeTo(-20, -0.5), 'older', 'a short fast flick is enough');
  assert.equal(swipeTo(20, 0.5), 'newer');
  assert.equal(swipeTo(-90, 2), null, 'dragged left and flicked back: a change of mind');
  assert.equal(swipeTo(90, -2), null);
  assert.equal(swipeTo(-90, 0.2), 'older', 'slowing down is not turning back');
  assert.equal(swipeTo(0, 0), null);
});

test('another month with nothing in it is named', () => {
  assert.equal(emptyOther('נובמבר 2026'), 'לא נרשמו עסקאות בנובמבר 2026');
});
