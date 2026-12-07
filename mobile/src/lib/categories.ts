/**
 * The settings' categories (the site's group in `settings_view.html`, and the
 * category part of `settings.js` and `core.js`): what `/api/screens/settings`
 * sends for each, every sentence the group says, and the order's arithmetic.
 *
 * The deletion question is the same as a project's (`deletionTitle` and
 * `deletionMessage` in `projectEdit.ts`), as on the site.
 */
import { typedBudget } from './budgets.ts';
import { ICON_GROUPS, suggestIcon } from './icons.ts';
import { count } from './tx.ts';

export type CatType = 'expense' | 'income' | 'savings';

/** One category as the settings show it. `custom`: made by the family, so it can be renamed or deleted. */
export type CatView = {
  id: string; name: string; icon: string; custom: boolean;
  /** "בממוצע ₪… בחודש", when there is a history. */
  avg: string | null;
  /**
   * Expenses only: the budget, set on the category's own row (Matan, 7.12).
   * `amount`: whole shekels, `null` with none. `alert`: whether going over it is said.
   */
  budget: { set: boolean; text: string; label: string; amount?: number | null; alert?: boolean } | null;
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
  // The sheet: a new category, or the name and icon of an existing one
  newTitle: 'קטגוריה חדשה',
  editTitle: 'עריכת קטגוריה',
  name: 'שם',
  icon: 'אייקון',
  add: 'הוספה',
  save: 'שמירה',
  addTile: 'קטגוריה חדשה',
  needName: 'נא להזין שם קטגוריה',
  added: 'הקטגוריה נוספה',
  addFailed: 'הוספת הקטגוריה נכשלה — נסו שוב',
  updated: 'הקטגוריה עודכנה',
  updateFailed: 'העדכון נכשל — נסו שוב',
  edit: 'עריכת הקטגוריה',
  remove: 'מחיקת הקטגוריה',
  drag: 'גררו כדי לשנות את הסדר',
  up: 'הזזה למעלה',
  down: 'הזזה למטה',
  orderFailed: 'שמירת הסדר נכשלה — נסו שוב',
  deleteFailed: 'המחיקה נכשלה — נסו שוב',
  // The budget, on the category's own row
  budgetField: 'תקציב לחודש',
  budgetSaved: 'התקציב נשמר',
  budgetRemoved: 'התקציב הוסר',
  budgetFailed: 'לא הצלחנו לשמור את התקציב. נסו שוב',
  restore: 'החזרת קטגוריות ברירת המחדל',
  restoreTitle: 'להחזיר את קטגוריות ברירת המחדל?',
  restoreYes: 'הוספה',
  restoreNone: 'כל קטגוריות ברירת המחדל כבר קיימות',
  restoreFailed: 'ההוספה נכשלה — נסו שוב',
  empty: 'אין קטגוריות במחלקה הזו',
};

// ── The budget on a category's row (the site's `showBudget` and its panel) ──

const shekels = (amount: number) => amount.toLocaleString('en-US');

/** What the row says: "קביעת תקציב", or the amount once one is set; and what a screen reader hears. */
export function budgetLink(name: string, amount: number | null | undefined) {
  return amount
    ? { set: true, text: `תקציב ₪${shekels(amount)}`, label: `תקציב חודשי ל${name}: ${shekels(amount)} שקלים, שינוי` }
    : { set: false, text: 'קביעת תקציב', label: `קביעת תקציב חודשי ל${name}` };
}

/** What the opened field starts with: the budget with its thousands, or nothing. */
export const budgetStart = (amount: number | null | undefined) => (amount ? typedBudget(String(amount)) : '');

/**
 * What saving the row's field does. An empty field or a zero takes the budget
 * away, the same rule as the month's sheet; a field that holds what it
 * started with sends nothing. A budget keeps quiet only where the family had
 * asked it to.
 */
export function budgetSave(id: string, typed: string, held: { amount?: number | null; alert?: boolean } | null) {
  const amount = Number(typed.replace(/,/g, '')) || 0;
  if (amount === (held?.amount || 0)) return null;
  return {
    amount,
    body: { limits: { [id]: amount ? { amount, alert: held?.alert !== false } : null } },
    toast: amount ? CATEGORY_TEXT.budgetSaved : CATEGORY_TEXT.budgetRemoved,
  };
}

// ── The sheet's icons (the site's `catSheetIcons`) ──

/** The icon of a category nobody chose one for. */
export const NO_ICON = '🏷';

const GRID_ICONS = [NO_ICON, ...ICON_GROUPS.flatMap(([, icons]) => icons)];

/**
 * The grid: every icon the picker offers. One from outside it (typed once, or
 * an older default) gets a place of its own at the top, so editing never
 * swaps it silently.
 */
export function sheetIcons(current: string): string[] {
  return current && !GRID_ICONS.includes(current) ? [current, ...GRID_ICONS] : GRID_ICONS;
}

/** The name suggests an icon ("דלק" → ⛽), until one is picked by hand. */
export const iconWhileTyping = (name: string) => suggestIcon(name) ?? NO_ICON;

/** Editing: "save" waits for a change. Adding: a name is enough. */
export function sheetCanSave(form: { name: string; icon: string }, saved: { name: string; icon: string } | null): boolean {
  const name = form.name.trim();
  if (!name) return false;
  return !saved || name !== saved.name || form.icon !== saved.icon;
}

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

/**
 * The order with one category dragged to another place; `null` when it lands
 * where it was, and nothing is sent.
 */
export function movedTo(ids: string[], id: string, to: number): string[] | null {
  const at = ids.indexOf(id);
  const place = Math.max(0, Math.min(ids.length - 1, to));
  if (at < 0 || place === at) return null;
  const next = ids.filter((x) => x !== id);
  next.splice(place, 0, id);
  return next;
}

/** A category's row, in the order shown: the held order when one was moved, else the server's. */
export function ordered(cats: CatView[], order: string[] | undefined): CatView[] {
  if (!order) return cats;
  const at = new Map(order.map((id, i) => [id, i]));
  // One the held order does not know (added a moment ago) goes last
  return [...cats].sort((a, b) => (at.get(a.id) ?? order.length) - (at.get(b.id) ?? order.length));
}
