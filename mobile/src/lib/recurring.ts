/**
 * The settings' recurring transactions and installments ("עסקאות קבועות
 * ותשלומים"; the site's `fillRecurring` and `recurringRow` in `settings.js`):
 * what `/api/screens/settings` sends as `recurring`, and the lines under a
 * row's name. Every sentence comes from the server, ready; a tap on a row
 * opens the series for editing (`openSeries`), as on the site.
 */

export type RecurringKind = 'expense' | 'income' | 'savings';

export type RecurringRow = {
  name: string;
  icon: string;
  /** "₪5,400", in the type's colour. */
  amount: string;
  owner: { color: string | number; name: string } | null;
  /** "הבא: 1.1.27". */
  next: string | null;
  /** Installments: "שולמו 3 מתוך 12", with " · עד ספטמבר 2027" after it. */
  installment: { tag: string; until: string } | null;
  /** Installments: "נשארו ₪3,600". */
  left: string | null;
  /** The amount changed lately: a sentence saying from what to what. */
  change: string | null;
  /** The series' own fields; `id` is what opens it. */
  data: { id: string; type: RecurringKind };
};

export type RecurringSection = {
  /** A part's heading ("קבועות", "בתשלומים"); `line`: a rule above it. */
  part: { title: string; line: boolean } | null;
  /** The type's heading inside the part ("הכנסות"). */
  title: string | null;
  rows: RecurringRow[];
};

export type RecurringView = {
  /** "נכנס כל חודש ₪26,000", one box a type. */
  summary: { label: string; value: string; type: RecurringKind }[];
  sections: RecurringSection[];
} | null;

export const RECURRING_TEXT = {
  title: 'עסקאות קבועות ותשלומים',
  empty: 'אין עסקאות קבועות או תשלומים עדיין',
  emptySub: 'סמנו "עסקה קבועה" בהוספת עסקה כדי שתופיע כאן (משכורת, שכירות, מנויים…)',
};

/** One line under a row's name; `tag` is the installment's count, in gold, before the rest of its line. */
export type RecurringLine = { text: string; tag?: string; muted?: boolean };

/** The lines under a row's name, in the site's order: next, installments, what is left, a price change. */
export function recurringLines(row: RecurringRow): RecurringLine[] {
  const lines: RecurringLine[] = [];
  if (row.next) lines.push({ text: row.next });
  if (row.installment) lines.push({ tag: row.installment.tag, text: row.installment.until });
  if (row.left) lines.push({ text: row.left });
  if (row.change) lines.push({ text: row.change, muted: true });
  return lines;
}

/** What a screen reader says for a row: its name, whose, the amount, then its lines. */
export function recurringLabel(row: RecurringRow): string {
  const lines = recurringLines(row).map((l) => `${l.tag ?? ''}${l.text}`.trim());
  return [row.name, row.owner?.name, row.amount, ...lines].filter(Boolean).join(', ');
}
