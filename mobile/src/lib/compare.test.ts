import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  categoryGroups, categoryInRange, categoryStats, memberAverages, memberGroups, monthSheet, openingCategory,
  rangesShown, scaleFor, scaleLabel, totalsGroups, verdictLine,
  type ChartMonth, type MemberSeries, type TrendCategory, type TrendMonth,
} from './compare.ts';

// Noon in Israel on 6 December 2026
const now = new Date('2026-12-06T10:00:00Z');

const NAMES = ['', 'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const LABELS = ['', 'ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];

/** The twelve months of 2026, as the server sends them. */
const year: ChartMonth[] = Array.from({ length: 12 }, (_, i) => ({ year: 2026, month: i + 1, name: NAMES[i + 1], label: LABELS[i + 1] }));

const trend: TrendMonth[] = year.map((m) => ({
  year: m.year, month: m.month, month_name: m.name, income: 14000 + m.month, expense: 9000 + m.month * 100, savings: m.month === 12 ? 0 : 1500,
}));

const food: TrendCategory = {
  key: 'c-food', name: 'סופר', icon: '🛒',
  //        Jan   Feb   Mar   Apr   May   Jun   Jul   Aug   Sep   Oct   Nov   Dec
  values: [2000, 2100, 1900, 2500, 2300, 2200, 3100, 2000, 2400, 2600, 2600, 450.4],
  items: year.map((m) => (m.month === 12
    ? [{ date: '2026-12-03', description: 'שופרסל', amount: 250.4 }, { date: '2026-12-01', description: '', amount: 200 }]
    : m.month === 11 ? [{ date: '2026-11-20', description: 'רמי לוי', amount: 2600 }] : [])),
};

test('the range is offered only when there are more months than its smallest', () => {
  assert.equal(rangesShown({ trend: trend.slice(-3) }), false);
  assert.equal(rangesShown({ trend: trend.slice(-4) }), true);
  assert.equal(rangesShown({ trend: [] }), false);
});

test('the sentence under the title says the month, the average, and how far apart they are', () => {
  const verdict = { month_name: 'נובמבר', expense: '13,928', avg: '12,400', of: 'ממוצע 3 חודשים', direction: 'up' as const, pct: 12 };
  assert.deepEqual(verdictLine(verdict), [
    { text: 'הוצאות בנובמבר: ' }, { text: '₪13,928', strong: true }, { text: '\nממוצע 3 חודשים: ₪12,400' },
    { text: ' · ' }, { text: '12% יותר', strong: true, tone: 'deficit' },
  ]);
  assert.deepEqual(verdictLine({ ...verdict, direction: 'down', pct: 8 }).slice(-1), [{ text: '8% פחות', strong: true, tone: 'surplus' }]);
  // About the same: no percentage, a "1% more" would be noise
  assert.deepEqual(verdictLine({ ...verdict, direction: 'same', pct: 1 }).map((piece) => piece.text),
    ['הוצאות בנובמבר: ', '₪13,928', '\nממוצע 3 חודשים: ₪12,400']);
});

test('the top chart shows the last months of the range, each with its three totals', () => {
  const six = totalsGroups(trend, 6);
  assert.deepEqual(six.map((group) => group.label), ['יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳']);
  assert.deepEqual(six[5].values, [14012, 10200, 0], 'income, expenses, savings: the order of the legend');
  assert.deepEqual([six[0].year, six[0].month], [2026, 7], 'where a touch on the month leads');
  assert.equal(six[4].says, 'נובמבר 2026: הכנסות ₪14,011, הוצאות ₪10,100, חיסכון ₪1,500');
  assert.equal(totalsGroups(trend, 3).length, 3);
  assert.equal(totalsGroups(trend, 12).length, 12);
  assert.equal(totalsGroups(trend.slice(-2), 6).length, 2, 'a young family: what there is');
  // A month the short names do not know keeps its own
  assert.equal(totalsGroups([{ ...trend[0], month: 13, month_name: 'אדר ב' }], 6)[0].label, 'אדר ב');
});

test('a category\'s average and dearest month come from the months that are over', () => {
  const six = categoryInRange(food, year, 6, now);
  assert.deepEqual(six.months.map((m) => m.label), ['יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳']);
  assert.deepEqual(six.values, [3100, 2000, 2400, 2600, 2600, 450.4]);
  // July to November; December is not over and would pull the average down
  assert.equal(six.avg, (3100 + 2000 + 2400 + 2600 + 2600) / 5);
  assert.equal(six.max, 3100);
  assert.equal(six.maxLabel, 'יולי');
  assert.equal(six.current, 450.4);

  const three = categoryInRange(food, year, 3, now);
  assert.equal(three.avg, 2600);
  // Two months as dear as each other: the earlier one is named
  assert.equal(three.maxLabel, 'אוקטובר');
  assert.equal(three.max, 2600);

  const all = categoryInRange(food, year, 12, now);
  assert.equal(all.values.length, 12);
  assert.equal(all.maxLabel, 'יולי');
});

test('a category\'s transactions follow the months that are shown', () => {
  const three = categoryInRange(food, year, 3, now);
  assert.deepEqual(three.items.map((month) => month.length), [0, 1, 2]);
  // A category that came with no transactions at all still has a list for every month
  assert.deepEqual(categoryInRange({ ...food, items: null }, year, 3, now).items, [[], [], []]);
});

test('with no month that is over there is no average and no dearest month', () => {
  const onlyNow = categoryInRange({ ...food, values: [450.4], items: [[]] }, year.slice(-1), 6, now);
  assert.equal(onlyNow.avg, null);
  assert.equal(onlyNow.max, null);
  assert.equal(onlyNow.maxLabel, null);
  assert.equal(onlyNow.current, 450.4);
  assert.deepEqual(categoryStats(onlyNow), [
    { label: 'ממוצע לחודש', value: '—' }, { label: 'החודש הכי יקר', value: '—' }, { label: 'החודש', value: '₪450' },
  ]);
});

test('"this month" is shown only when the last month sent is this month', () => {
  // In January the server still sends up to December: all twelve are over
  const january = new Date('2027-01-10T10:00:00Z');
  const c = categoryInRange(food, year, 3, january);
  assert.equal(c.current, null);
  assert.equal(c.avg, (2600 + 2600 + 450.4) / 3);
  assert.deepEqual(categoryStats(c).map((stat) => stat.label), ['ממוצע לחודש', 'החודש הכי יקר - אוקטובר']);
  assert.equal(categoryGroups(c).lighter, null);
  // The month is Israel's: there it is already January
  assert.equal(categoryInRange(food, year, 3, new Date('2026-12-31T22:30:00Z')).current, null);
  // A December of another year is not this December
  assert.equal(categoryInRange(food, year, 3, new Date('2027-12-06T10:00:00Z')).current, null);
});

test('a month with nothing spent so far still says so', () => {
  const quiet = categoryInRange({ ...food, values: food.values.map((value, i) => (i === 11 ? 0 : value)) }, year, 3, now);
  assert.equal(quiet.current, 0);
  assert.deepEqual(categoryStats(quiet)[2], { label: 'החודש', value: '₪0' });
  assert.equal(categoryGroups(quiet).lighter, 2);
});

test('the numbers over a category\'s chart are whole shekels', () => {
  assert.deepEqual(categoryStats(categoryInRange(food, year, 6, now)), [
    { label: 'ממוצע לחודש', value: '₪2,540' },
    { label: 'החודש הכי יקר - יולי', value: '₪3,100' },
    { label: 'החודש', value: '₪450' },
  ]);
});

test('a category\'s chart has one bar a month, this month\'s lighter', () => {
  const { groups, lighter } = categoryGroups(categoryInRange(food, year, 3, now));
  assert.deepEqual(groups.map((group) => [group.label, group.values]), [['אוק׳', [2600]], ['נוב׳', [2600]], ['דצמ׳', [450.4]]]);
  assert.equal(groups[2].says, 'דצמבר 2026: ₪450');
  assert.equal(lighter, 2);
});

test('the screen opens on the category an address asked for, when it has a history here', () => {
  const categories = [food, { ...food, key: 'c-fuel', name: 'דלק' }];
  assert.equal(openingCategory(categories, undefined), 'c-food');
  assert.equal(openingCategory(categories, 'c-fuel'), 'c-fuel');
  assert.equal(openingCategory(categories, 'c-gone'), 'c-food');
  assert.equal(openingCategory([], 'c-fuel'), null);
});

test('a touch on a month of a category opens its transactions in that month', () => {
  const c = categoryInRange(food, year, 3, now);
  assert.deepEqual(monthSheet(c, 2), {
    title: '🛒 סופר · דצמבר 2026',
    sub: '2 עסקאות · ₪450',
    month: { year: 2026, month: 12 },
    rows: [
      { day: '03.12', text: 'שופרסל', amount: '-₪250' },
      { day: '01.12', text: 'סופר', amount: '-₪200' },
    ],
  });
  assert.equal(monthSheet(c, 1).sub, 'עסקה אחת · ₪2,600');
  const empty = monthSheet(c, 0);
  assert.equal(empty.sub, 'לא בוצעו עסקאות בקטגוריה בחודש זה');
  assert.deepEqual(empty.rows, []);
  assert.deepEqual(empty.month, { year: 2026, month: 10 });
  assert.equal(monthSheet(categoryInRange({ ...food, icon: null }, year, 3, now), 2).title, 'סופר · דצמבר 2026');
});

const members: MemberSeries[] = [
  { name: 'משותפת', color: '#78716C', user_id: null, values: [100, 100, 100, 100, 100, 100, 100, 100, 100, 300, 500, 40] },
  { name: 'דניאל', color: '#7048B0', user_id: 'u1', values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1000, 1401, 90] },
];

test('the family members\' chart has a bar for each of them in each month of the range', () => {
  const groups = memberGroups(members, year, 3);
  assert.deepEqual(groups.map((group) => [group.label, group.values]), [['אוק׳', [300, 1000]], ['נוב׳', [500, 1401]], ['דצמ׳', [40, 90]]]);
  assert.equal(groups[1].says, 'נובמבר 2026: משותפת ₪500, דניאל ₪1,401');
  assert.deepEqual([groups[0].year, groups[0].month], [2026, 10]);
  // A member whose list is short of a month counts as nothing there
  assert.deepEqual(memberGroups([{ ...members[0], values: [5] }], year.slice(-2), 3).map((group) => group.values), [[5], [0]]);
});

test('each member\'s average is over the months of the range that are over', () => {
  // A name is tied to its amount: the sentence breaks between people, never inside one
  assert.equal(memberAverages(members, year, 3, now), 'ממוצע לחודש: משותפת\u00a0₪400 · דניאל\u00a0₪1,201');
  assert.equal(memberAverages(members, year, 12, now), 'ממוצע לחודש: משותפת\u00a0₪155 · דניאל\u00a0₪218');
  assert.equal(memberAverages(members, year.slice(-1), 3, now), '', 'only this month: nothing to average');
});

test('a chart\'s scale ends at a round amount at or above its tallest bar', () => {
  assert.deepEqual(scaleFor(14200), { top: 15000, lines: [0, 5000, 10000, 15000] });
  assert.deepEqual(scaleFor(8270), { top: 10000, lines: [0, 2500, 5000, 7500, 10000] });
  assert.deepEqual(scaleFor(20000), { top: 20000, lines: [0, 5000, 10000, 15000, 20000] });
  assert.deepEqual(scaleFor(950), { top: 1000, lines: [0, 250, 500, 750, 1000] });
  assert.deepEqual(scaleFor(40), { top: 40, lines: [0, 10, 20, 30, 40] });
  assert.deepEqual(scaleFor(3), { top: 3, lines: [0, 1, 2, 3] });
  assert.deepEqual(scaleFor(0.5), { top: 0.6, lines: [0, 0.2, 0.4, 0.6] }, 'agorot add up without a tail');
  assert.deepEqual(scaleFor(0), { top: 1, lines: [0] }, 'nothing to measure: no division by zero');
  assert.deepEqual(scaleFor(Number.NaN), { top: 1, lines: [0] });
  for (const max of [1, 7, 99, 101, 1234, 5400, 9999, 14126, 83400, 250000, 1e6 + 1]) {
    const { top, lines } = scaleFor(max);
    assert.ok(top >= max, `the top of ${max} is under it`);
    assert.ok(lines.length >= 3 && lines.length <= 6, `${max} has ${lines.length} lines`);
    assert.equal(lines[lines.length - 1], top);
  }
});

test('an amount on a chart is whole shekels with thousands marked', () => {
  assert.equal(scaleLabel(15000), '₪15,000');
  assert.equal(scaleLabel(450.4), '₪450');
  assert.equal(scaleLabel(0), '₪0');
});
