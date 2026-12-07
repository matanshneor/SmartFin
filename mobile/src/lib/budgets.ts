/**
 * The budgets sheet, as plain code (the site's sheet in `month.js`): one field
 * for every expense category, and one save that sends only what changed.
 * Nothing here draws or talks to the server.
 */
import { failureText, type ApiError } from './api.ts';
import { money } from './tx.ts';

/**
 * A category of the sheet: a row of the month's expense breakdown, as the
 * server keeps it (`expense.budgets` in `/api/screens/month`; the current
 * month only).
 */
export type BudgetRow = {
  category_id: string;
  icon?: string | null;
  name: string;
  /** What went on it this month. */
  total?: number | null;
  /** Its monthly budget, when it has one. */
  budget?: number | null;
  /** `false`: the family asked not to be told when this one is crossed. */
  budget_alert?: boolean | null;
};

export const BUDGET_TEXT = {
  open: 'קביעת תקציבים',
  // Says what the amount is and that it holds for every month, with a heading
  // over each column (Matan, 7.12: "it has to be clearer"). An empty field
  // shows nothing: "אין" read as a value someone had typed
  title: 'תקציבים חודשיים',
  hint: 'כמה אתם מתכננים להוציא על כל קטגוריה בחודש. הסכום חל על כל חודש, עד שתשנו אותו.',
  colName: 'קטגוריה',
  colBudget: 'תקציב לחודש',
  save: 'שמירה',
  saving: 'שומר…',
  failed: 'שמירת התקציבים נכשלה — נסו שוב',
  saved: 'התקציבים נשמרו',
} as const;

export const rowTitle = (row: BudgetRow) => `${row.icon || '📦'} ${row.name}`;
/** What went on the category this month, in whole shekels like the budget beside it. */
export const spentLine = (row: BudgetRow) => `יצא החודש: ₪${money(Math.round(row.total || 0))}`;
export const fieldLabel = (row: BudgetRow) => `תקציב חודשי ל${row.name}`;

/**
 * A field as it is typed: whole shekels with thousands separators ("12,000").
 * It holds digits and nothing else, so there is no amount it can hold that a
 * budget cannot be.
 */
export function typedBudget(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** What a field starts with: the budget in whole shekels, or nothing. */
export const startValue = (row: BudgetRow) => (row.budget ? typedBudget(String(Math.round(row.budget))) : '');

/** What to say when a save failed (`failureText`): the reason when there is one, otherwise that the budgets were not saved. */
export const saveFailure = (e: Pick<ApiError, 'kind' | 'message' | 'data'> | null) => failureText(e, BUDGET_TEXT.failed);

export type Limits = Record<string, { amount: number; alert: boolean } | null>;

/**
 * What a save sends (`PUT /api/family/settings {limits}`): only the fields
 * that no longer hold what they started with; `typed` has the fields that
 * were touched. An empty field, or a zero, takes the budget away (`null`). A
 * budget keeps quiet only where the family had asked it to.
 */
export function changedLimits(rows: BudgetRow[], typed: Record<string, string | undefined>): Limits {
  const limits: Limits = {};
  for (const row of rows) {
    const held = typed[row.category_id];
    if (held === undefined || held === startValue(row)) continue;
    const amount = Number(held.replace(/,/g, ''));
    limits[row.category_id] = amount > 0 ? { amount, alert: row.budget_alert !== false } : null;
  }
  return limits;
}
