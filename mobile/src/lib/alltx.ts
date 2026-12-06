/**
 * A month's "all transactions" screen, as plain code: nothing here draws or
 * talks to the server. The rows, the chips and their amounts arrive ready in
 * `/api/screens/month` (`all.screen`); what is left to the screen is what the
 * site's `month.js` does in the browser: which rows a search and the chips
 * leave, in which order, and what the count says.
 */
import { money } from './tx.ts';

/** The parts of a listed transaction this screen reads. */
export type ListRow = {
  attrs: [string, string][];
  text: string;
  installment: string | null;
  recurring: string | null;
};

export type CatRow = {
  type: string;
  label: string;
  /** "כל ההוצאות": the chip that clears the row's choices. */
  all: string;
  /** Closed until its type is chosen: there is more than one type. */
  hidden: boolean;
  chips: { key: string; text: string; amount: string }[];
};

export type Sort = 'date' | 'amount';

export type Filter = {
  q: string;
  /** `''` is "הכל". */
  type: string;
  /** The categories chosen in the open row; none is "all of them". */
  cats: string[];
  sort: Sort;
};

export const NO_FILTER: Filter = { q: '', type: '', cats: [], sort: 'date' };

export const ALL_TX_TEXT = {
  title: 'כל העסקאות',
  open: 'לכל עסקאות החודש',
  back: 'חזרה לחודש',
  allTypes: 'הכל',
  types: 'סינון לפי מחלקה',
  sort: 'סדר:',
  sortGroup: 'סדר העסקאות',
  byDate: 'תאריך',
  byAmount: 'סכום',
  search: 'חיפוש עסקה…',
  searchLabel: 'חיפוש בעסקאות החודש',
  none: 'לא נמצאו עסקאות תואמות',
} as const;

const attr = (row: ListRow, key: string) => row.attrs.find(([name]) => name === key)?.[1] ?? '';

/**
 * What a search looks through: the row's words as they are shown, and the
 * names of its category and project (the site's `data-search`), so "סופר"
 * finds "רמי לוי".
 */
export function searchText(row: ListRow): string {
  return [row.text, row.installment ?? row.recurring ?? '', attr(row, 'search')].join(' ').toLowerCase();
}

/** A row stays when it answers all three: the words, the type, the categories. */
export function matches(row: ListRow, filter: Filter): boolean {
  const q = filter.q.trim().toLowerCase();
  if (q && !searchText(row).includes(q)) return false;
  if (filter.type && attr(row, 'type') !== filter.type) return false;
  if (filter.cats.length && !filter.cats.includes(attr(row, 'cat-key'))) return false;
  return true;
}

export const isFiltering = (filter: Filter) => Boolean(filter.q.trim() || filter.type || filter.cats.length);

/**
 * The rows to show, in order. By date is the server's own order; by amount
 * is the largest first, and equal amounts keep the server's order.
 */
export function shownRows<R extends ListRow>(rows: R[], filter: Filter): R[] {
  const left = rows.filter((row) => matches(row, filter));
  if (filter.sort !== 'amount') return left;
  const amount = (row: R) => Number(attr(row, 'amount')) || 0;
  return left
    .map((row, order) => ({ row, order }))
    .sort((a, b) => amount(b.row) - amount(a.row) || a.order - b.order)
    .map((item) => item.row);
}

/**
 * The number beside the title: how many transactions the month has, how many
 * are left by a filter, and when categories are chosen also how much went on
 * them ("5 · ₪1,070").
 */
export function countText(total: number, shown: ListRow[], filter: Filter): string {
  if (!isFiltering(filter)) return String(total);
  if (!filter.cats.length) return String(shown.length);
  const sum = shown.reduce((all, row) => all + (Number(attr(row, 'amount')) || 0), 0);
  return `${shown.length} · ₪${money(Math.round(sum))}`;
}

/** A new type opens its own categories, with none of them chosen. */
export function pickType(filter: Filter, type: string): Filter {
  return { ...filter, type, cats: [] };
}

/** A tap on a category adds it, another takes it away; `''` ("כל ההוצאות") clears them all. */
export function toggleCat(filter: Filter, key: string): Filter {
  if (!key) return { ...filter, cats: [] };
  const cats = filter.cats.includes(key) ? filter.cats.filter((cat) => cat !== key) : [...filter.cats, key];
  return { ...filter, cats };
}

/**
 * The row of category chips that is open: the chosen type's, or, in a month
 * with one type only (and so no type chips), that type's.
 */
export function openCats(rows: CatRow[], filter: Filter): CatRow | null {
  if (filter.type) return rows.find((row) => row.type === filter.type) ?? null;
  return rows.find((row) => !row.hidden) ?? null;
}

/**
 * The filter as it stands after the month's data changed under it (an edit,
 * a delete): a type or a category that is no longer there is let go, so the
 * list is never empty for a reason the screen does not show.
 */
export function stillValid(filter: Filter, types: [string, string][], rows: CatRow[]): Filter {
  const type = filter.type && types.some(([key]) => key === filter.type) ? filter.type : '';
  const open = openCats(rows, { ...filter, type });
  const cats = filter.cats.filter((key) => open?.chips.some((chip) => chip.key === key));
  if (type === filter.type && cats.length === filter.cats.length) return filter;
  return { ...filter, type, cats };
}
