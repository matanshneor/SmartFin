/**
 * The search across all the months, as plain code (the site's `search.js`):
 * when there is something to ask, the address that asks it, and how an answer
 * is said and listed. The server does the finding (`GET /api/search`);
 * nothing here matches text, draws, or talks to the server.
 */
import { addMonths, currentMonth, monthLabel, type YearMonth } from './month.ts';
import type { Kind, Row } from './monthview.ts';
import { money } from './tx.ts';

/** A transaction as the search answers it (`_format_transactions` in the server). */
export type Found = {
  id: string;
  type: Kind;
  amount: number;
  description: string;
  date: string;
  category_id: string | null;
  project_category_id: string | null;
  category_name: string;
  category_icon: string | null;
  user_id: string | null;
  is_recurring: boolean | null;
  recurring_frequency: string | null;
  recurring_end_date: string | null;
  recurring_parent_id: string | null;
  installments: number | null;
  installment_no: number | null;
  project_id: string | null;
  project_name: string | null;
  project_icon: string | null;
  has_receipt?: boolean;
};

export type Answer = {
  results: Found[];
  /** Everything that was found; `results` holds the newest of them. */
  count: number;
  truncated: boolean;
  totals: Record<Kind, number>;
};

export type When = '' | 'month' | '3m' | 'year';

/** The filters as the screen holds them: what is chosen and what is typed. */
export type Filters = {
  /** A family member's id, `shared`, or `''` for everybody. */
  who: string;
  when: When;
  min: string;
  max: string;
};

export const NO_FILTERS: Filters = { who: '', when: '', min: '', max: '' };

export const SEARCH_TEXT = {
  open: 'חיפוש בכל העסקאות',
  placeholder: 'חיפוש בכל החודשים…',
  field: 'מה לחפש',
  close: 'סגירת החיפוש',
  filter: 'סינון',
  clear: 'ניקוי',
  who: 'של מי',
  when: 'מתי',
  amount: 'סכום',
  everybody: 'הכל',
  shared: 'משותפת',
  min: 'מ-₪',
  minLabel: 'סכום מינימלי',
  to: 'עד',
  max: '₪',
  maxLabel: 'סכום מקסימלי',
  hint: 'תיאור, קטגוריה, מקום עבודה, פרויקט או סכום',
  searching: 'מחפש…',
  none: 'לא נמצאו עסקאות',
} as const;

export const WHENS: [When, string][] = [['', 'הכל'], ['month', 'החודש'], ['3m', '3 חודשים'], ['year', 'השנה']];

/** The chips of "של מי": nobody to choose between in a family of one. */
export function whoChips(members: { id: string; name: string }[]): [string, string][] {
  if (members.length < 2) return [];
  return [
    ['', SEARCH_TEXT.everybody], ['shared', SEARCH_TEXT.shared],
    ...members.map((member): [string, string] => [member.id, String(member.name || '').split(' ')[0]]),
  ];
}

const firstDay = ({ year, month }: YearMonth) => `${year}-${String(month).padStart(2, '0')}-01`;

/** Since when a "מתי" chip reaches back: the first day of this month, of two months ago, or of the year. */
function since(when: When, now: Date): string | null {
  const month = currentMonth(now);
  if (when === 'month') return firstDay(month);
  if (when === '3m') return firstDay(addMonths(month, -2));
  if (when === 'year') return firstDay({ year: month.year, month: 1 });
  return null;
}

/** The filters that are on, as the address carries them. Their number is what "סינון · 2" counts. */
export function filterParams(filters: Filters, now: Date = new Date()): string[] {
  const params: string[] = [];
  if (filters.who) params.push(`who=${encodeURIComponent(filters.who)}`);
  const from = since(filters.when, now);
  if (from) params.push(`from=${from}`);
  const amount = (text: string) => text.replace(/,/g, '').trim();
  if (amount(filters.min)) params.push(`min=${encodeURIComponent(amount(filters.min))}`);
  if (amount(filters.max)) params.push(`max=${encodeURIComponent(amount(filters.max))}`);
  return params;
}

/** "סינון", or "סינון · 2" when two filters are on. */
export const filterLabel = (on: number) => (on ? `${SEARCH_TEXT.filter} · ${on}` : SEARCH_TEXT.filter);

/**
 * Where the search is asked, or `null` when there is nothing to ask yet: two
 * letters, or a number, or a filter. A filter alone is a search too
 * ("everything of Daniel's this year").
 */
export function searchPath(q: string, filters: Filters, now: Date = new Date()): string | null {
  const text = q.trim();
  const params = filterParams(filters, now);
  if (text.length < 2 && Number.isNaN(parseFloat(text)) && !params.length) return null;
  return `/api/search?q=${encodeURIComponent(text)}${params.length ? `&${params.join('&')}` : ''}`;
}

/** "נמצאו 12 עסקאות · הוצאות ₪3,400 · הכנסות ₪900 · מוצגות 100 האחרונות" */
export function summaryOf(answer: Answer): string {
  if (!answer.count) return SEARCH_TEXT.none;
  const parts = [answer.count === 1 ? 'נמצאה עסקה אחת' : `נמצאו ${answer.count} עסקאות`];
  if (answer.totals.expense) parts.push(`הוצאות ₪${money(answer.totals.expense)}`);
  if (answer.totals.income) parts.push(`הכנסות ₪${money(answer.totals.income)}`);
  if (answer.totals.savings) parts.push(`חיסכון ₪${money(answer.totals.savings)}`);
  if (answer.truncated) parts.push(`מוצגות ${answer.results.length} האחרונות`);
  return parts.join(' · ');
}

/**
 * One result as a row of a list: the same row the month screen draws, so a
 * touch opens the transaction for editing with no code of its own.
 */
export function rowOf(tx: Found): Row {
  const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));
  let line = `${tx.category_icon || ''} ${tx.description || tx.category_name}`.trim();
  if (tx.description) line += ` · ${tx.category_name}`;
  if (tx.project_name) line += ` · ${tx.project_icon || '🎯'} ${tx.project_name}`;
  return {
    projected: false,
    attrs: [
      ['id', text(tx.id)], ['amount', text(tx.amount)], ['type', tx.type],
      ['category-id', text(tx.category_id)], ['project-category-id', text(tx.project_category_id)],
      ['description', text(tx.description)], ['date', tx.date], ['user-id', text(tx.user_id)],
      ['is-recurring', String(Boolean(tx.is_recurring))],
      ['recurring-frequency', text(tx.recurring_frequency)], ['recurring-end-date', text(tx.recurring_end_date)],
      ['recurring-parent-id', text(tx.recurring_parent_id)], ['project-id', text(tx.project_id)],
      ['installments', text(tx.installments)], ['installment-no', text(tx.installment_no)],
    ],
    day: `${tx.date.slice(8, 10)}.${tx.date.slice(5, 7)}`,
    text: line,
    installment: tx.installments && tx.installment_no ? `תשלום ${tx.installment_no} מתוך ${tx.installments}` : null,
    recurring: null,
    project_tag: null,
    owner: null,
    receipt: tx.has_receipt ? 'yes' : null,
    amount: `${tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : ''}₪${money(tx.amount)}`,
    kind: tx.type,
  };
}

/**
 * The results under a title for each month, in the order they came: the
 * server sends the newest first. A month has one group whatever the order, so
 * a group's key is its own.
 */
export function groupsOf(results: Found[]): { key: string; title: string; rows: Row[] }[] {
  const groups: { key: string; title: string; rows: Row[] }[] = [];
  for (const tx of results) {
    const key = tx.date.slice(0, 7);
    let group = groups.find((held) => held.key === key);
    if (!group) {
      group = { key, title: monthLabel({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) }), rows: [] };
      groups.push(group);
    }
    group.rows.push(rowOf(tx));
  }
  return groups;
}
