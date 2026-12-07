/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  monthKey, monthStory, recapAsked, recapOffered, yearStory, type Card, type MonthRecap, type YearRecap,
} from './recap.ts';

// Noon in Israel on 6 December 2026
const NOW = new Date('2026-12-06T10:00:00Z');

const month = (over: Partial<MonthRecap> = {}): MonthRecap => ({
  year: 2026, month: 11, partial: false, count: 1204,
  income: 26000, expense: 13928.4, savings: 2000, remaining: 10071.6, savings_rate: 8,
  top: [
    { icon: '🏠', name: 'דיור', share: 39, total: 5400, rows: [{ day: 1, name: 'שכר דירה', total: 5400 }] },
    { icon: '🛒', name: 'סופר', share: 20, total: 2700.5, rows: [{ day: 14, name: 'מכולת', total: 361 }, { day: 3, name: 'שוק', total: 88.6 }] },
    { icon: '', name: 'אחר', share: 0, total: 20, rows: [] },
  ],
  biggest: [{ day: 1, icon: '🏠', name: 'שכר דירה', total: 5400 }, { day: 9, icon: '🪑', name: 'מקרר', total: 1999.5 }],
  members: {
    income: [{ color: 0, name: 'מיכל', share: 62, total: 16000 }, { color: 1, name: 'דניאל', share: 38, total: 10000 }],
    expense: [{ color: null, name: 'משותפת', share: 100, total: 13928.4 }, { color: 1, name: 'דניאל', share: 0, total: 3 }],
  },
  compare: {
    year: 2026, month: 10, before: { income: 26000.2, expense: 15168.4, savings: 1500 },
    income_diff: -0.2, expense_diff: -1240, savings_diff: 500,
    up: { icon: '🚗', name: 'רכב', now: 686.02, before: 349.58, pct: 96 },
    down: { icon: '🏥', name: 'בריאות', now: 229, before: 464.4, pct: -51 },
  },
  projects: [{ icon: '✈️', name: 'חופשה', total: 454 }],
  ...over,
});

const year = (over: Partial<YearRecap> = {}): YearRecap => ({
  year: 2026, partial: false, count: 2310,
  income: 300000, expense: 190000, savings: 24000, remaining: 86000, active_months: 12,
  averages: { income: 25000, expense: 15833.3, savings: 2000 },
  top: [
    {
      icon: '🏠', name: 'דיור', share: 34, total: 64800,
      rows: [{ name: 'שכר דירה', count: 12, total: 62400 }, { name: 'ועד בית', count: 2, total: 1400 }, { name: 'אינסטלטור', count: 1, total: 600.4 }],
      more: { count: 5, total: 399.6 },
    },
    { icon: '🛒', name: 'סופר', share: 17, total: 32400 },
  ],
  members: { expense: [{ color: 0, name: 'מיכל', share: 55, total: 104500 }, { color: 1, name: 'דניאל', share: 45, total: 85500 }] },
  compare: { year: 2025, expense_diff: -4200, savings_diff: 3000, up: { name: 'רכב', pct: 18 }, down: { name: 'בילויים', pct: -22 } },
  peaks: {
    income: { month: 3, amount: 31000 }, expense: { month: 8, amount: 22400 },
    savings: { month: 12, amount: 4000 }, balance: { month: 3, amount: 12050.4 },
  },
  projects: [
    { icon: '✈️', name: 'חופשה', total: 9400, spent: 9400, saved: 0 },
    { icon: '🚗', name: 'רכב חדש', total: 3000, spent: 0, saved: 3000 },
    { icon: '🏠', name: 'שיפוץ', total: 800, spent: 800, saved: 1200 },
  ],
  ...over,
});

const card = <K extends Card['kind']>(cards: Card[], kind: K, nth = 0) =>
  cards.filter((c): c is Extract<Card, { kind: K }> => c.kind === kind)[nth];

test('a month that is over is summed up under its name', () => {
  const story = monthStory(month(), NOW);
  assert.equal(story.kicker, 'סיכום החודש');
  assert.equal(story.title, 'נובמבר 2026');
  assert.equal(story.sub, '1,204 עסקאות נרשמו החודש');
  assert.deepEqual(story.figures, [
    { kind: 'income', label: 'הכנסות', value: '₪26,000' },
    { kind: 'expense', label: 'הוצאות', value: '₪13,928' },
    { kind: 'savings', label: 'חיסכון', value: '₪2,000' },
  ]);
  assert.deepEqual(story.cards.map((c) => c.kind), ['balance', 'top', 'list', 'members', 'compare', 'list']);
});

test('a month that is not over says where it stands, and as of which day in Israel', () => {
  const story = monthStory(month({ month: 12, partial: true, count: 19 }), NOW);
  assert.equal(story.kicker, 'איפה אתם עומדים החודש');
  assert.equal(story.title, 'דצמבר 2026 עד עכשיו');
  assert.equal(story.sub, 'נכון ל-6.12 · 19 עסקאות נרשמו החודש');
  // 23:30 in London on the 6th is already the 7th in Israel
  assert.equal(monthStory(month({ partial: true, count: 19 }), new Date('2026-12-06T23:30:00Z')).sub, 'נכון ל-7.12 · 19 עסקאות נרשמו החודש');
});

test('the balance is good at zero and above, bad below, with the minus before the shekel', () => {
  assert.deepEqual(card(monthStory(month(), NOW).cards, 'balance'), {
    kind: 'balance', title: 'המאזן', figures: [],
    lines: [{ label: 'מאזן החודש', value: '₪10,072', tone: 'good' }, { label: 'חסכתם מההכנסות', value: '8%' }],
  });
  const short = card(monthStory(month({ remaining: -1240.6, savings_rate: 0 }), NOW).cards, 'balance');
  assert.deepEqual(short.lines, [{ label: 'מאזן החודש', value: '-₪1,241', tone: 'bad' }]);
  // A few agorot under zero round to zero: not a deficit, and no minus
  assert.deepEqual(card(monthStory(month({ remaining: -0.4, savings_rate: null }), NOW).cards, 'balance').lines,
    [{ label: 'מאזן החודש', value: '₪0', tone: 'good' }]);
});

test('the categories are ranked, each bar against the first, and open to their expenses', () => {
  const top = card(monthStory(month(), NOW).cards, 'top');
  assert.equal(top.title, 'על מה הוצאתם הכי הרבה');
  assert.deepEqual(top.rows[0], {
    rank: 1, name: '🏠 דיור', amount: '₪5,400', share: '39%', width: 100,
    items: [{ name: 'שכר דירה', note: '1.11', amount: '₪5,400' }],
  });
  assert.equal(top.rows[1].width, 50);
  assert.deepEqual(top.rows[1].items, [{ name: 'מכולת', note: '14.11', amount: '₪361' }, { name: 'שוק', note: '3.11', amount: '₪89' }]);
  // A sliver still shows; a category with no icon has no space before its name
  assert.deepEqual(top.rows[2], { rank: 3, name: 'אחר', amount: '₪20', share: '0%', width: 2, items: [] });
});

test('a first category of nothing does not divide by zero', () => {
  const top = card(monthStory(month({ top: [{ icon: '🏠', name: 'דיור', share: 0, total: 0 }] }), NOW).cards, 'top');
  assert.equal(top.rows[0].width, 2);
  assert.deepEqual(top.rows[0].items, []);
});

test("the month's biggest expenses carry their day, the projects do not", () => {
  const cards = monthStory(month(), NOW).cards;
  assert.deepEqual(card(cards, 'list', 0), {
    kind: 'list', icon: 'star', title: 'ההוצאות הגדולות של החודש',
    rows: [{ name: '🏠 שכר דירה', note: '1.11', amount: '₪5,400' }, { name: '🪑 מקרר', note: '9.11', amount: '₪2,000' }],
  });
  assert.deepEqual(card(cards, 'list', 1), {
    kind: 'list', icon: 'target', title: 'הפרויקטים של החודש',
    rows: [{ name: '✈️ חופשה', note: '', amount: 'יצאו ₪454', parts: [{ label: 'יצאו', amount: '₪454' }] }],
  });
});

test('who brought in and who spent: a bar part and a row each, leading to the split on the month screen', () => {
  const members = card(monthStory(month(), NOW).cards, 'members');
  assert.equal(members.title, 'מי הכניס ומי הוציא');
  assert.deepEqual(members.parts.map((p) => p.label), ['הכנסות', 'הוצאות']);
  assert.deepEqual(members.parts[0].people, [
    { color: 0, name: 'מיכל', amount: '₪16,000', share: '62%', grow: 62 },
    { color: 1, name: 'דניאל', amount: '₪10,000', share: '38%', grow: 38 },
  ]);
  assert.deepEqual(members.parts[0].more, { label: 'לפירוט ההכנסות בעמוד החודש', href: '/month?year=2026&month=11#members-income' });
  assert.deepEqual(members.parts[1].more, { label: 'לפירוט ההוצאות בעמוד החודש', href: '/month?year=2026&month=11#members-expense' });
  // Whoever has almost nothing still gets a sliver of the bar; the shared one has no colour
  assert.deepEqual(members.parts[1].people.map((p) => [p.color, p.grow]), [[null, 100], [1, 1]]);
});

test('the title of the split follows which kinds it has, and with none there is no card', () => {
  const only = (members: MonthRecap['members']) => card(monthStory(month({ members }), NOW).cards, 'members');
  assert.equal(only({ income: [{ color: 0, name: 'מיכל', share: 100, total: 5 }] }).title, 'מי הכניס יותר');
  assert.deepEqual(only({ income: [{ color: 0, name: 'מיכל', share: 100, total: 5 }] }).parts.map((p) => p.label), ['הכנסות']);
  assert.equal(only({ expense: [{ color: 0, name: 'מיכל', share: 100, total: 5 }], income: null }).title, 'מי הוציא יותר');
  assert.equal(only({}), undefined);
  assert.equal(only(null), undefined);
});

test('a month against the one before says what is measured, both amounts and the difference', () => {
  const compare = card(monthStory(month(), NOW).cards, 'compare');
  assert.equal(compare.title, 'בהשוואה לאוקטובר');
  assert.deepEqual(compare.rows, [
    // Twenty agorot less is no change
    { name: 'הכנסות', both: [{ label: 'בנובמבר', amount: '₪26,000' }, { label: 'באוקטובר', amount: '₪26,000' }], diff: 'ללא שינוי', tone: null, arrow: null },
    { name: 'הוצאות', both: [{ label: 'בנובמבר', amount: '₪13,928' }, { label: 'באוקטובר', amount: '₪15,168' }], diff: '₪1,240 פחות', tone: 'good', arrow: 'down' },
    { name: 'חיסכון', both: [{ label: 'בנובמבר', amount: '₪2,000' }, { label: 'באוקטובר', amount: '₪1,500' }], diff: '₪500 יותר', tone: 'good', arrow: 'up' },
  ]);
  assert.equal(compare.label, 'הקטגוריות שהשתנו הכי הרבה');
  assert.deepEqual(compare.categories, [
    { name: '🚗 רכב', both: [{ label: 'בנובמבר', amount: '₪686' }, { label: 'באוקטובר', amount: '₪350' }], diff: 'עלה ב-96%', tone: 'bad', arrow: 'up' },
    { name: '🏥 בריאות', both: [{ label: 'בנובמבר', amount: '₪229' }, { label: 'באוקטובר', amount: '₪464' }], diff: 'ירד ב-51%', tone: 'good', arrow: 'down' },
  ]);
});

test('more income is good news, more expenses and less savings are not', () => {
  const compare = card(monthStory(month({
    partial: true,
    compare: {
      year: 2025, month: 12, before: { income: 1, expense: 1, savings: 1 },
      income_diff: 300, expense_diff: 80.5, savings_diff: -40, up: null, down: null,
    },
    month: 1,
  }), NOW).cards, 'compare');
  // January against the December before it, and the same days of it while the month is not over
  assert.equal(compare.title, 'בהשוואה לאותם ימים בדצמבר');
  assert.deepEqual(compare.rows.map((r) => [r.diff, r.tone, r.arrow]), [
    ['₪300 יותר', 'good', 'up'], ['₪81 יותר', 'bad', 'up'], ['₪40 פחות', 'bad', 'down'],
  ]);
  assert.deepEqual(compare.categories, []);
});

test('a month with nothing beyond its totals shows the balance alone', () => {
  const story = monthStory(month({ top: [], biggest: [], members: null, compare: null, projects: [] }), NOW);
  assert.deepEqual(story.cards.map((c) => c.kind), ['balance']);
});

test('a year that is over is "yours"; during it, "so far" with the day', () => {
  const done = yearStory(year(), NOW);
  assert.equal(done.kicker, 'הסיכום השנתי');
  assert.equal(done.title, '2026 שלכם');
  assert.equal(done.sub, '2,310 עסקאות נרשמו השנה');
  assert.deepEqual(done.figures.map((f) => f.value), ['₪300,000', '₪190,000', '₪24,000']);
  assert.deepEqual(done.cards.map((c) => c.kind), ['balance', 'top', 'members', 'versus', 'peaks', 'list']);
  const during = yearStory(year({ partial: true }), NOW);
  assert.equal(during.kicker, 'איפה אתם עומדים השנה');
  assert.equal(during.title, '2026 עד עכשיו');
  assert.equal(during.sub, 'נכון ל-6.12 · 2,310 עסקאות נרשמו השנה');
});

test('a year of several months opens on its average month, with the balance under it', () => {
  assert.deepEqual(card(yearStory(year(), NOW).cards, 'balance'), {
    kind: 'balance', title: 'בממוצע לחודש',
    figures: [
      { kind: 'income', label: 'הכנסות', value: '₪25,000' },
      { kind: 'expense', label: 'הוצאות', value: '₪15,833' },
      { kind: 'savings', label: 'חיסכון', value: '₪2,000' },
    ],
    lines: [{ label: 'מאזן השנה', value: '₪86,000', tone: 'good' }],
  });
  assert.deepEqual(card(yearStory(year({ remaining: -500 }), NOW).cards, 'balance').lines, [{ label: 'מאזן השנה', value: '-₪500', tone: 'bad' }]);
});

test('a year of one month has no average and no records', () => {
  const story = yearStory(year({ active_months: 1 }), NOW);
  assert.deepEqual(card(story.cards, 'balance'), {
    kind: 'balance', title: 'המאזן', figures: [], lines: [{ label: 'מאזן השנה', value: '₪86,000', tone: 'good' }],
  });
  assert.equal(card(story.cards, 'peaks'), undefined);
  // Several months, but the server sent no averages
  assert.equal(card(yearStory(year({ averages: null }), NOW).cards, 'balance').title, 'המאזן');
});

test('a year with nothing beyond its totals shows the balance alone', () => {
  const story = yearStory(year({ top: [], members: null, compare: null, peaks: null, projects: [] }), NOW);
  assert.deepEqual(story.cards.map((c) => c.kind), ['balance']);
});

test("a year's category opens to its expenses by name, with how many times and the rest in one row", () => {
  const top = card(yearStory(year(), NOW).cards, 'top');
  assert.deepEqual(top.rows[0].items, [
    { name: 'שכר דירה', note: '12 פעמים', amount: '₪62,400' },
    { name: 'ועד בית', note: 'פעמיים', amount: '₪1,400' },
    // Once is not worth saying
    { name: 'אינסטלטור', note: '', amount: '₪600' },
    { name: 'עוד 5 הוצאות', note: '', amount: '₪400', soft: true },
  ]);
  // A server that sends no rows: the category does not open
  assert.deepEqual(top.rows[1].items, []);
});

test("a project's amount says what it is: what went out, what was saved, or both", () => {
  const rows = card(yearStory(year(), NOW).cards, 'list').rows;
  assert.deepEqual(rows.map((r) => r.parts), [
    [{ label: 'יצאו', amount: '₪9,400' }],
    [{ label: 'נחסכו', amount: '₪3,000', saved: true }],
    [{ label: 'יצאו', amount: '₪800' }, { label: 'נחסכו', amount: '₪1,200', saved: true }],
  ]);
  assert.equal(rows[2].amount, 'יצאו ₪800, נחסכו ₪1,200', 'what a screen reader says');
});

test("a year's split leads nowhere", () => {
  const cards = yearStory(year(), NOW).cards;
  assert.deepEqual(card(cards, 'top').rows.map((r) => [r.rank, r.width]), [[1, 100], [2, 50]]);
  const members = card(cards, 'members');
  assert.equal(members.title, 'מי הוציא יותר');
  assert.deepEqual(members.parts.map((p) => p.more), [null]);
  assert.equal(card(cards, 'list').title, 'הפרויקטים של השנה');
});

test('a year against the one before: a sentence a line, good or bad', () => {
  assert.deepEqual(card(yearStory(year(), NOW).cards, 'versus'), {
    kind: 'versus', title: 'מול 2025',
    lines: [
      { tone: 'good', arrow: 'down', strong: '', text: 'הוצאתם פחות', amount: '₪4,200' },
      { tone: 'good', arrow: 'up', strong: '', text: 'חסכתם יותר', amount: '₪3,000' },
      { tone: 'bad', arrow: 'up', strong: 'רכב', text: ' עלה', amount: '18%' },
      { tone: 'good', arrow: 'down', strong: 'בילויים', text: ' ירד', amount: '22%' },
    ],
  });
  const worse = card(yearStory(year({
    partial: true, compare: { year: 2025, expense_diff: 900.4, savings_diff: -120, up: null, down: null },
  }), NOW).cards, 'versus');
  assert.equal(worse.title, 'מול אותה תקופה ב-2025');
  assert.deepEqual(worse.lines, [
    { tone: 'bad', arrow: 'up', strong: '', text: 'הוצאתם יותר', amount: '₪900' },
    { tone: 'bad', arrow: 'down', strong: '', text: 'חסכתם פחות', amount: '₪120' },
  ]);
});

test('a year that changed by agorot has nothing to say against the one before', () => {
  const same = { year: 2025, expense_diff: 0.3, savings_diff: -0.4, up: null, down: null };
  assert.equal(card(yearStory(year({ compare: same }), NOW).cards, 'versus'), undefined);
  assert.equal(card(yearStory(year({ compare: null }), NOW).cards, 'versus'), undefined);
});

test("the year's records say what each measures, and the balance explains itself", () => {
  const peaks = card(yearStory(year(), NOW).cards, 'peaks');
  assert.equal(peaks.title, 'שיאי השנה');
  assert.deepEqual(peaks.rows, [
    { of: 'income', kind: 'הכנסות', what: 'החודש עם הכי הרבה הכנסות', answer: 'מרץ', amount: '₪31,000', hint: null },
    { of: 'expense', kind: 'הוצאות', what: 'החודש עם הכי הרבה הוצאות', answer: 'אוגוסט', amount: '₪22,400', hint: null },
    { of: 'savings', kind: 'חיסכון', what: 'החודש שבו חסכתם הכי הרבה', answer: 'דצמבר', amount: '₪4,000', hint: null },
    {
      of: 'balance', kind: 'מאזן', what: 'החודש עם המאזן הכי טוב', answer: 'מרץ', amount: '₪12,050',
      hint: 'מאזן הוא מה שנשאר מההכנסות אחרי ההוצאות והחיסכון',
    },
  ]);
  const partly = card(yearStory(year({ partial: true, peaks: { expense: { month: 2, amount: 10 }, balance: { month: 5, amount: -320.5 } } }), NOW).cards, 'peaks');
  assert.equal(partly.title, 'שיאי השנה עד עכשיו');
  // The best balance of a hard year is still below zero
  assert.deepEqual(partly.rows.map((r) => [r.of, r.answer, r.amount]), [['expense', 'פברואר', '₪10'], ['balance', 'מאי', '-₪321']]);
  assert.equal(card(yearStory(year({ peaks: null }), NOW).cards, 'peaks'), undefined);
});

test("a summary's address names a year, a month, or the month that just closed", () => {
  assert.deepEqual(recapAsked({ year: '2026' }), { kind: 'year', path: '/api/year-recap?year=2026', title: '2026' });
  assert.deepEqual(recapAsked({ month: '2026-11' }), { kind: 'month', path: '/api/month-recap?year=2026&month=11', title: 'נובמבר 2026' });
  assert.deepEqual(recapAsked({ month: '2027-1', year: '2026' }), { kind: 'month', path: '/api/month-recap?year=2027&month=1', title: 'ינואר 2027' });
  // Not a month: the server knows which month just closed
  const closed = { kind: 'month', path: '/api/month-recap', title: 'סיכום החודש' };
  assert.deepEqual(recapAsked({ month: 'last' }), closed);
  assert.deepEqual(recapAsked({ month: '2026-13' }), closed);
  assert.deepEqual(recapAsked({ month: '2026-0' }), closed);
  assert.deepEqual(recapAsked({ month: '2026-11&x=1' }), closed);
  assert.deepEqual(recapAsked({ month: 'x=12026-11' }), closed);
  // Nothing asked, or something that is no year
  assert.equal(recapAsked({}), null);
  assert.equal(recapAsked({ month: '' }), null);
  assert.equal(recapAsked({ year: '26' }), null);
  assert.equal(recapAsked({ year: '2026&month=3' }), null);
  assert.equal(recapAsked({ year: 'x=1&year=2026' }), null);
  assert.equal(recapAsked({ year: ['2026'] }), null);
  assert.equal(monthKey({ year: 2026, month: 3 }), '2026-3');
});

test('the month screen offers the summary on a month that is over and has something in it', () => {
  const some = [{ countup: 0 }, { countup: 13928 }, { countup: 0 }];
  const none = [{ countup: 0 }, { countup: null }, {}];
  assert.equal(recapOffered({ year: 2026, month: 11 }, some, NOW), true);
  assert.equal(recapOffered({ year: 2025, month: 12 }, some, NOW), true);
  // The current month is not over, and next month has not come
  assert.equal(recapOffered({ year: 2026, month: 12 }, some, NOW), false);
  assert.equal(recapOffered({ year: 2027, month: 1 }, some, NOW), false);
  assert.equal(recapOffered({ year: 2026, month: 11 }, none, NOW), false);
  assert.equal(recapOffered({ year: 2026, month: 11 }, [], NOW), false);
});
