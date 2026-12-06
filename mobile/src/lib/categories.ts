/**
 * The settings' categories (the site's group in `settings_view.html`, and the
 * category part of `settings.js` and `core.js`): what `/api/screens/settings`
 * sends for each, every sentence the group says, and the order's arithmetic.
 *
 * The deletion question is the same as a project's (`deletionTitle` and
 * `deletionMessage` in `projectEdit.ts`), as on the site.
 */
import { count } from './tx.ts';

export type CatType = 'expense' | 'income' | 'savings';

/** One category as the settings show it. `custom`: made by the family, so it can be renamed or deleted. */
export type CatView = {
  id: string; name: string; icon: string; custom: boolean;
  /** "בממוצע ₪… בחודש", when there is a history. */
  avg: string | null;
  /** Expenses only: the link to the budgets sheet, with what it says. */
  budget: { set: boolean; text: string; label: string } | null;
};

export type CatLists = Record<CatType, CatView[]>;

export const CAT_TYPES: { key: CatType; label: string }[] = [
  { key: 'expense', label: 'הוצאות' },
  { key: 'income', label: 'הכנסות' },
  { key: 'savings', label: 'חיסכון' },
];

export const CATEGORY_TEXT = {
  title: 'קטגוריות',
  tabs: 'מחלקה',
  manage: 'ניהול',
  done: 'סיום',
  icon: 'אייקון',
  newName: 'שם קטגוריה חדשה',
  name: 'שם קטגוריה',
  add: 'הוספה',
  save: 'שמירה',
  cancel: 'ביטול',
  needName: 'נא להזין שם קטגוריה',
  addFailed: 'הוספת הקטגוריה נכשלה — נסו שוב',
  updated: 'הקטגוריה עודכנה',
  updateFailed: 'העדכון נכשל — נסו שוב',
  edit: 'עריכת הקטגוריה',
  remove: 'מחיקת הקטגוריה',
  up: 'הזזה למעלה',
  down: 'הזזה למטה',
  orderFailed: 'שמירת הסדר נכשלה — נסו שוב',
  deleteFailed: 'המחיקה נכשלה — נסו שוב',
  restore: 'החזרת קטגוריות ברירת המחדל',
  restoreHint: 'מוסיף רק את מה שחסר. הקטגוריות הקיימות והעסקאות לא משתנות.',
  restoreTitle: 'להחזיר את קטגוריות ברירת המחדל?',
  restoreYes: 'הוספה',
  restoreNone: 'כל קטגוריות ברירת המחדל כבר קיימות',
  restoreFailed: 'ההוספה נכשלה — נסו שוב',
  empty: 'אין קטגוריות במחלקה הזו',
};

/** The restore question: what will be added, by name, so it is clear it is what was looked for. */
export function restoreMessage(missing: { icon: string; name: string }[]): string {
  const names = missing.map((c) => `${c.icon} ${c.name}`).join(' · ');
  return `יתווספו ${count(missing.length, 'קטגוריה אחת', 'קטגוריות')}: ${names}. הקטגוריות הקיימות והעסקאות לא ישתנו.`;
}

export function restoredToast(added: number): string {
  return count(added, 'נוספה קטגוריה אחת', 'קטגוריות נוספו');
}

/** After a deletion: where the transactions went, when there were any. */
export function deletedToast(moved: number, dest: string | null): string {
  if (!dest || !moved) return 'הקטגוריה נמחקה';
  return `הקטגוריה נמחקה — ${moved === 1 ? 'העסקה הועברה' : `${moved} עסקאות הועברו`} ל"${dest}"`;
}

/**
 * The order with one category moved a place up (-1) or down (+1); `null` when
 * it is already first or last, and nothing is sent.
 */
export function moved(ids: string[], id: string, step: -1 | 1): string[] | null {
  const at = ids.indexOf(id);
  const to = at + step;
  if (at < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** A category's row, in the order shown: the held order when one was moved, else the server's. */
export function ordered(cats: CatView[], order: string[] | undefined): CatView[] {
  if (!order) return cats;
  const at = new Map(order.map((id, i) => [id, i]));
  // One the held order does not know (added a moment ago) goes last
  return [...cats].sort((a, b) => (at.get(a.id) ?? order.length) - (at.get(b.id) ?? order.length));
}
