/**
 * Importing a month from the card company (the site's `/import`, `import.html`
 * and `import.js`; Matan 31.10), as plain code: what the server sends, every
 * sentence the screen says, and the arithmetic of the review. The server reads
 * the file (`POST /api/import/preview`) and saves only what is confirmed
 * (`POST /api/import/commit`); nothing here talks to it.
 *
 * A file the server does not know is read once its columns are named, and
 * that naming (a "layout") is kept on the phone and sent with every file, so
 * the next one of the same shape is read at once, as the site keeps it in
 * `localStorage` (`sf_import_layouts`).
 */
import { count, money } from './tx.ts';

export const IMPORT_TEXT = {
  title: 'ייבוא מהאשראי',
  sub: 'כל העסקאות של החודש מהקובץ של חברת האשראי — בלי להקליד',
  how: 'איך זה עובד',
  steps: [
    'באתר או באפליקציה של חברת האשראי (מקס, כאל, ישראכרט ועוד) — פירוט עסקאות ← ייצוא לאקסל, או דף החיוב החודשי כ-PDF',
    'בוחרים כאן את הקובץ שירד',
    'בודקים את הקטגוריות ומאשרים',
  ],
  choose: 'בחירת קובץ',
  reading: 'קורא את הקובץ…',
  privacy: 'הקובץ לא נשמר — נשמרות רק העסקאות שתאשרו. עסקה שכבר קיימת (אותו סכום ובית עסק, עד 3 ימים הפרש) מסומנת ולא תיכנס פעמיים. לזיהוי קובץ לא מוכר ולהצעת קטגוריה לבתי עסק חדשים, נשלחים ל-OpenAI כותרות הטבלה ושמות בתי העסק.',
  readFailed: 'שגיאה בקריאת הקובץ — נסו שוב',
  mapTitle: 'איזו עמודה היא מה?',
  mapHint: 'לא זיהינו את המבנה של הקובץ הזה. בחרו פעם אחת — ובפעם הבאה במכשיר הזה הוא ייקרא לבד.',
  ifAny: '(אם יש)',
  none: '—',
  go: 'המשך',
  another: 'קובץ אחר',
  found: 'מה נמצא בקובץ',
  whose: 'של מי הכרטיס?',
  shared: 'משותפת',
  all: 'סימון הכל',
  clear: 'ניקוי',
  nothingNew: 'אין עסקאות חדשות בקובץ — הכל כבר קיים',
  refundsHint: 'זיכויים והחזרות לא נכנסים כהוצאה. אם ההוצאה המקורית נרשמה — אפשר לערוך או למחוק אותה.',
  pickCategory: 'בחירת קטגוריה…',
  category: 'קטגוריה',
  recurringOffer: 'הוראת קבע · להוסיף כעסקה קבועה חודשית',
  alreadyRecurring: 'כבר מוגדרת כעסקה קבועה',
  noneChosen: 'לא נבחרו עסקאות',
  importing: 'מייבא…',
  commitFailed: 'הייבוא נכשל — נסו שוב',
  toMonth: 'לחודש',
  more: 'ייבוא קובץ נוסף',
  /** From the settings, as the site's link under its groups. */
  settingsLink: 'ייבוא עסקאות מחברת האשראי',
  /** Beside the month's export, as on the site. */
  monthLink: 'ייבוא מהאשראי',
} as const;

/** The columns a file is read by; date and merchant are required, and one amount. */
export const MAP_FIELDS = [
  { key: 'date', label: 'תאריך העסקה', required: true },
  { key: 'merchant', label: 'בית העסק / תיאור', required: true },
  { key: 'charge', label: 'סכום החיוב (₪)', required: false },
  { key: 'amount', label: 'סכום העסקה', required: false },
] as const;

export type MapKey = (typeof MAP_FIELDS)[number]['key'];
export type Mapping = Partial<Record<MapKey, number>>;
export type Layout = { signature: unknown; mapping: Mapping };

/** `GET /api/screens/import`. */
export type ImportScreen = {
  categories: { id: string; name: string; icon: string }[];
  members: { id: string; name: string }[];
  show_owner: boolean;
  me: string;
};

export type ImportStatus = 'new' | 'maybe' | 'exists' | 'refund';

/** One transaction of the file, as the preview sends it. */
export type ImportRow = {
  id: number;
  date: string;
  amount: number;
  description: string;
  merchant: string;
  refund: boolean;
  status: ImportStatus;
  category_id: string | null;
  match?: { date: string; description: string | null } | null;
  recurring_offer: boolean;
  already_recurring: boolean;
};

/** The preview's answer when the file was read. */
export type Preview = {
  status: 'ok';
  transactions: ImportRow[];
  layouts: Layout[];
  counts: Partial<Record<'new' | 'maybe' | 'exists' | 'refund', number>>;
};

/** The preview's answer when the file was not recognised: its columns and a few rows. */
export type NeedsMapping = { status: 'needs_mapping'; signature: unknown; headers: string[]; samples: string[][] };

/** What the review holds of a row beside the server's: whether it goes in, its category, a standing order's choice. */
export type Choice = { checked: boolean; category: string | null; recurring: boolean };

/** A column's name, or "עמודה 3" for one with none. */
export const columnName = (headers: string[], i: number) => headers[i] || `עמודה ${i + 1}`;

/** The reason the chosen columns cannot be used, or `null` when they can. */
export function mappingError(mapping: Mapping): string | null {
  if (mapping.date === undefined || mapping.merchant === undefined) return 'נא לבחור לפחות תאריך ובית עסק';
  if (mapping.charge === undefined && mapping.amount === undefined) return 'נא לבחור את עמודת הסכום';
  const cols = Object.values(mapping);
  if (new Set(cols).size !== cols.length) return 'אותה עמודה נבחרה פעמיים';
  return null;
}

/** The kept layouts with the ones just used first, one for each shape of file, twenty at most. */
export function mergeLayouts(kept: Layout[], used: Layout[]): Layout[] {
  const all = [...kept];
  for (const layout of used) {
    const sig = JSON.stringify(layout.signature);
    const at = all.findIndex((l) => JSON.stringify(l.signature) === sig);
    if (at >= 0) all.splice(at, 1);
    all.unshift(layout);
  }
  return all.slice(0, 20);
}

/** Kept layouts read back: anything that is not a list of them is none. */
export function readLayouts(raw: string | null): Layout[] {
  try {
    const value = JSON.parse(raw || '[]');
    return Array.isArray(value) ? value.filter((l) => l && typeof l === 'object' && 'signature' in l) : [];
  } catch {
    return [];
  }
}

/** "1.12", with the year only when it is not this one ("1.12.25"). */
export function shortDate(iso: string, thisYear: number): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}.${Number(m)}${y !== String(thisYear) ? `.${y.slice(2)}` : ''}`;
}

/** Under a row: what it matched among the transactions already entered. */
export function matchNote(row: ImportRow, thisYear: number): string {
  if (!row.match) return '';
  const what = row.match.description || 'ללא תיאור';
  const when = shortDate(row.match.date, thisYear);
  if (row.status === 'exists') return `כבר קיים: ${what} ב-${when}`;
  if (row.status === 'maybe') return `ייתכן שכבר הוזן: "${what}" ב-${when} באותו סכום`;
  return '';
}

/** "+₪18" for a refund, "₪245.90" for a charge. */
export const rowAmount = (row: ImportRow) => `${row.refund ? '+' : ''}₪${money(row.amount)}`;

/** The first choices: the new ones go in, with the category the server suggests; a standing order becomes recurring. */
export function firstChoices(rows: ImportRow[]): Record<number, Choice> {
  return Object.fromEntries(rows.map((r) => [r.id, { checked: r.status === 'new', category: r.category_id, recurring: r.recurring_offer }]));
}

/** The three lists of the review: to import (new and to check), already there, refunds. */
export function groups(rows: ImportRow[]) {
  return {
    main: rows.filter((r) => r.status === 'new' || r.status === 'maybe'),
    exists: rows.filter((r) => r.status === 'exists'),
    refunds: rows.filter((r) => r.status === 'refund'),
  };
}

/** "3 עסקאות חדשות · אחת לבדיקה · 2 כבר קיימות". */
export function summaryText(counts: Preview['counts']): string {
  const parts = [count(counts.new || 0, 'עסקה חדשה אחת', 'עסקאות חדשות')];
  if (counts.maybe) parts.push(count(counts.maybe, 'אחת לבדיקה', 'לבדיקה'));
  if (counts.exists) parts.push(`${counts.exists} כבר קיימות`);
  return parts.join(' · ');
}

export const existsTitle = (n: number) => `${count(n, 'עסקה אחת כבר קיימת', 'עסקאות כבר קיימות')} — לא ייובאו`;
export const refundsTitle = (n: number) => count(n, 'זיכוי אחד', 'זיכויים');

/** The rows that go in: ticked, and never a refund. */
export function selected(rows: ImportRow[], choices: Record<number, Choice>): ImportRow[] {
  return rows.filter((r) => choices[r.id]?.checked && r.status !== 'refund');
}

/** The button: "ייבוא 3 עסקאות · ₪610.80", or that nothing is chosen. */
export function commitLabel(rows: ImportRow[], choices: Record<number, Choice>): string {
  const chosen = selected(rows, choices);
  if (!chosen.length) return IMPORT_TEXT.noneChosen;
  const total = chosen.reduce((sum, r) => sum + r.amount, 0);
  return `ייבוא ${count(chosen.length, 'עסקה אחת', 'עסקאות')} · ₪${money(total)}`;
}

/** The ticked rows with no category; the import waits for them. */
export function missingCategory(rows: ImportRow[], choices: Record<number, Choice>): ImportRow[] {
  return selected(rows, choices).filter((r) => !choices[r.id].category);
}

export const missingText = (n: number) =>
  `חסרה קטגוריה ל${count(n, 'עסקה אחת', 'עסקאות')} — נא לבחור קטגוריה, או להוריד את הסימון`;

/**
 * A category chosen for a row; the same business on rows with none yet gets
 * it too (the next month's file has the same supermarket ten times).
 */
export function withCategory(rows: ImportRow[], choices: Record<number, Choice>, id: number, category: string | null): Record<number, Choice> {
  const next = { ...choices, [id]: { ...choices[id], category } };
  const merchant = rows.find((r) => r.id === id)?.merchant;
  // Only rows still without a category: the chosen one has its own, and clearing one gives nothing
  for (const r of rows) {
    if (r.merchant === merchant && r.status !== 'refund' && !next[r.id]?.category) {
      next[r.id] = { ...next[r.id], category };
    }
  }
  return next;
}

/** "סימון הכל" and "ניקוי": every row that can go in, except the ones already there. */
export function withAll(rows: ImportRow[], choices: Record<number, Choice>, on: boolean): Record<number, Choice> {
  const next = { ...choices };
  for (const r of rows) {
    if (r.status === 'exists' || r.status === 'refund') continue;
    next[r.id] = { ...next[r.id], checked: on };
  }
  return next;
}

/** What `POST /api/import/commit` is sent; `owner` only when the screen asks whose the card is. */
export function commitBody(rows: ImportRow[], choices: Record<number, Choice>, owner: string | null) {
  return {
    transactions: selected(rows, choices).map((r) => ({
      date: r.date, amount: r.amount, description: r.description, category_id: choices[r.id].category,
      recurring: Boolean(r.recurring_offer && choices[r.id].recurring),
    })),
    ...(owner ? { owner } : {}),
  };
}

/** The done screen's title: "12 עסקאות נוספו · עסקה קבועה אחת". */
export function doneTitle(created: number, recurring: number): string {
  const added = count(created, 'עסקה אחת נוספה', 'עסקאות נוספו');
  return recurring ? `${added} · ${count(recurring, 'עסקה קבועה אחת', 'עסקאות קבועות')}` : added;
}

/** The month most of the imported transactions are in: where "לחודש" leads. */
export function topMonth(rows: ImportRow[]): { year: number; month: number } | null {
  const months: Record<string, number> = {};
  for (const r of rows) months[r.date.slice(0, 7)] = (months[r.date.slice(0, 7)] || 0) + 1;
  const top = Object.keys(months).sort((a, b) => months[b] - months[a])[0];
  return top ? { year: Number(top.slice(0, 4)), month: Number(top.slice(5, 7)) } : null;
}

/** A file name the phone gave, plain: no folder, and something when it gave nothing. */
export function plainName(name: string | null | undefined): string {
  const last = (name || '').split(/[\\/]/).pop() || '';
  return last.trim() || 'file';
}
