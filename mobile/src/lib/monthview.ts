/**
 * The month screen, as plain code: nothing here draws or talks to the server.
 * What `/api/screens/month` sends (`_month_payload` in `backend/app.py`), and
 * the rules the site keeps in the browser (`month.js`, `month-view.js`,
 * `address.js`): which parts the screen has, where an address such as
 * `#cat-<id>` lands, which shortcut is marked while scrolling, and the words
 * of a month with nothing in it.
 */
import type { CatRow } from './alltx.ts';
import type { BudgetRow } from './budgets.ts';

export type Kind = 'income' | 'expense' | 'savings';

/** A transaction as the server lists it (`tx_row` in `_month_payload`). */
export type Row = {
  projected: boolean;
  /** What the site keeps in `data-*`: the transaction itself, for the edit window. */
  attrs: [string, string][];
  day: string;
  text: string;
  installment: string | null;
  recurring: string | null;
  project_tag: string | null;
  owner: { color: string; name: string } | null;
  receipt?: string | null;
  amount: string;
  kind: Kind;
};

type Legend = { color: number | string; icon: string; name: string; pct?: string; amount: string };
type ProjectLine = { icon: string; name: string; amount: string };

export type AllScreen = { count: number; rows: Row[]; types: [string, string][]; cat_rows: CatRow[] };

/** Only the parts the app shows. Every amount and sentence arrives ready. */
export type Month = {
  hero: {
    net: { kind: '' | 'deficit' | 'surplus'; text: string };
    /** `countup`: the amount as a number, behind the words of `value`. */
    chips: { label: string; kind: Kind; value: string; countup?: number | null; href?: string | null }[];
  };
  empty: boolean;
  ahead: { title: string; parts: { kind: Kind; title: string; total: string; rows: Row[] }[] } | null;
  expense?: {
    /** The categories of the budgets sheet (`lib/budgets.ts`). The current month only. */
    budgets?: BudgetRow[] | null;
    chart: { total: string; split: { fixed: string; variable: string } | null } | null;
    items: (Legend & {
      kind: 'category' | 'project';
      /** `cat-<id>`: where an alert about the category lands. */
      anchor?: string | null;
      budget?: { over: boolean; text: string; width: number } | null;
      rows?: Row[];
      /** To the category's chart on the comparison screen. */
      more_href?: string | null;
    })[];
    zero: { label: string; items: { icon: string; name: string }[] } | null;
  };
  income?: {
    chart: { total: string } | null;
    sources: (Legend & { rows: Row[] })[];
    projects: ProjectLine[];
  } | null;
  savings?: {
    total: { value: string; of_income: string | null } | null;
    items: (Legend & { rows: Row[] })[];
    projects: ProjectLine[];
  } | null;
  members?: {
    type: Kind;
    title: string;
    rows: { name: string; color: string; width: number; amount: string; rows: Row[] }[];
  }[];
  all?: { preview: Row[]; screen: AllScreen | null } | null;
  projects?: {
    icon: string;
    name: string;
    amounts: { kind: Kind; word: string; value: string }[];
    rows: Row[];
  }[];
};

export const MONTH_TEXT = {
  current: 'החודש הנוכחי',
  backToCurrent: 'חזרה לחודש הנוכחי',
  older: 'חודש קודם',
  newer: 'חודש הבא',
  net: 'מאזן החודש',
  emptyCurrent: 'אין עדיין עסקאות החודש',
  emptyCurrentSub: 'הוסיפו עסקה ראשונה עם + למטה, וכאן יופיע הפירוט: מאיפה הגיע הכסף, לאן הלך, ומי הוציא מה.',
  /** The sentence ends with a link back to the current month, and a full stop. */
  emptyOtherStart: 'אפשר לדפדף לחודש אחר עם החצים למעלה, או ',
  emptyOtherLink: 'לחזור לחודש הנוכחי',
  aheadNote: 'העסקאות האלה ייכנסו לחשבון החודש בתאריך שלהן',
  expenses: 'הוצאות לפי קטגוריה',
  expensesChart: 'גרף הוצאות לפי קטגוריה',
  expensesWord: 'הוצאות',
  toCompare: 'השוואה לחודשים קודמים ←',
  fixed: 'קבועות',
  variable: 'משתנות',
  noExpenses: 'אין הוצאות רשומות החודש',
  income: 'הכנסות',
  incomeChart: 'הכנסות לפי מקור',
  incomeWord: 'נכנס החודש',
  noIncomeChart: 'אין הכנסות רשומות החודש',
  noIncome: 'אין הכנסות החודש',
  savings: 'חיסכון',
  savingsTotal: 'סה״כ חיסכון החודש',
  noSavingsChart: 'אין הפרשות לחיסכון החודש',
  noSavings: 'אין חיסכון החודש',
  add: '+ הוספה',
  project: 'פרויקט',
  all: 'כל העסקאות',
  projects: 'פרויקטים החודש',
  projectsNote: 'עסקאות אלה משויכות לפרויקטים ואינן נכללות במאזן החודש',
  toTop: 'חזרה לראש החודש',
  jumps: 'קפיצה לחלק בעמוד',
} as const;

/** "לא נרשמו עסקאות בנובמבר 2026": the title of another month with nothing in it. */
export const emptyOther = (label: string) => `לא נרשמו עסקאות ב${label}`;

/** The shortcuts of the bar that stays at the top, in the screen's order (the site's `SECTIONS`). */
const JUMPS: [string, string][] = [
  ['expense-breakdown', 'הוצאות'], ['income-breakdown', 'הכנסות'], ['savings-breakdown', 'חיסכון'],
  ['allTx', 'עסקאות'], ['month-projects', 'פרויקטים'],
];

/**
 * The parts a month's screen has, by the names the site gives them (its
 * element ids), in the order they are drawn. A month with nothing in it has
 * none. The three breakdowns are always there: a type with no transaction
 * shows one row that says so.
 */
export function partsOf(view: Month): string[] {
  if (view.empty) return [];
  const parts = ['expense-breakdown', 'income-breakdown', 'savings-breakdown'];
  for (const group of view.members ?? []) parts.push(`members-${group.type}`);
  if (view.all) parts.push('allTx');
  if (view.projects?.length) parts.push('month-projects');
  return parts;
}

/** The shortcuts to show: one for each part that is there; a single one is no shortcut. */
export function jumpsOf(parts: string[]): { id: string; label: string }[] {
  const shown = JUMPS.filter(([id]) => parts.includes(id)).map(([id, label]) => ({ id, label }));
  return shown.length < 2 ? [] : shown;
}

/**
 * Where an address's `#part` lands on this month. A category (`cat-<id>`)
 * opens inside the expenses: `row` is its place in their list. One that is
 * gone (deleted meanwhile) lands on the expenses as a whole. "By family
 * member" exists only for the types the family attributes: without it, the
 * type's own breakdown stands in. A name the screen does not have lands
 * nowhere.
 */
export function landing(section: string | null | undefined, view: Month): { part: string; row?: number } | null {
  if (!section) return null;
  const parts = partsOf(view);
  if (!parts.length) return null;
  if (section.startsWith('cat-')) {
    const row = view.expense?.items.findIndex((item) => item.kind === 'category' && item.anchor === section) ?? -1;
    return row >= 0 ? { part: 'expense-breakdown', row } : { part: 'expense-breakdown' };
  }
  if (parts.includes(section)) return { part: section };
  const members = /^members-(income|expense|savings)$/.exec(section);
  return members ? { part: `${members[1]}-breakdown` } : null;
}

/**
 * Where a touch on a slice of a chart lands: on the row under the chart that
 * the slice stands for (the two come from one list), opened. A project among
 * the expenses has no transactions to open here, and lands nowhere.
 */
export function sliceLanding(part: 'expense-breakdown' | 'income-breakdown', index: number, view: Month): { part: string; row: number } | null {
  const opens = part === 'expense-breakdown'
    ? view.expense?.items[index]?.kind === 'category'
    : Boolean(view.income?.sources[index]);
  return opens ? { part, row: index } : null;
}

/**
 * The shortcut to mark: the last part whose top has passed under the bar.
 * `tops` are measured from the top of what scrolls; `line` is how far down
 * the bar reaches. At the very end of the screen it is the last one, which
 * may be too short to ever reach the bar.
 */
export function currentJump(
  jumps: { id: string }[], tops: Record<string, number | undefined>, scrolled: number, line: number, atEnd: boolean,
): string | null {
  if (!jumps.length) return null;
  if (atEnd) return jumps[jumps.length - 1].id;
  let current: string | null = null;
  for (const jump of jumps) {
    const top = tops[jump.id];
    if (top !== undefined && top - scrolled <= line) current = jump.id;
  }
  return current;
}

/**
 * Whether letting go of a sideways drag changes the month, and to which
 * side. By where the motion is heading (the site's rule): a short fast flick
 * is enough, and a drag to one side that is flicked back is a change of mind.
 * `dx` is how far the finger went, `vx` its speed in points per millisecond.
 * Time flows right to left: a drag to the left brings the earlier month.
 */
export function swipeTo(dx: number, vx: number): 'older' | 'newer' | null {
  // What a finger's speed adds before it stops (the site's `sfProject(v, 0.99)`)
  const aim = dx + vx * 99;
  if (Math.abs(aim) < 60 || aim < 0 !== dx < 0) return null;
  return aim < 0 ? 'older' : 'newer';
}
