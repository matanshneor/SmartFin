/**
 * The calendar side of the month screen: which month is "now", its name, and
 * the months around it. The same rules as the server's `_month_calendar`.
 */

export type YearMonth = { year: number; month: number };

const HEBREW_MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר',
];

/** The current month in Israel, where the server's clock is, wherever the phone is. */
export function currentMonth(now: Date = new Date()): YearMonth {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric',
    }).formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    if (year && month) return { year, month };
  } catch {
    // A phone without time zone data: its own clock is the best there is
  }
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function monthLabel({ year, month }: YearMonth): string {
  return `${HEBREW_MONTHS[month - 1]} ${year}`;
}

export function addMonths({ year, month }: YearMonth, by: number): YearMonth {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12 + 12) % 12 + 1 };
}

export function sameMonth(a: YearMonth, b: YearMonth): boolean {
  return a.year === b.year && a.month === b.month;
}

/** The server serves 1970 to 2100 and answers anything else with the current month. */
export function inRange({ year }: YearMonth): boolean {
  return year >= 1970 && year <= 2100;
}

/** Where a month's screen is asked for; the month tab and its "all transactions" screen read the same answer. */
export function monthPath({ year, month }: YearMonth): string {
  return `/api/screens/month?year=${year}&month=${month}`;
}

/** The month an address names (`?year=2026&month=11`), or `null` when it names none the server serves. */
export function askedMonth(year: unknown, month: unknown): YearMonth | null {
  const asked = { year: Number(year), month: Number(month) };
  const whole = Number.isInteger(asked.year) && Number.isInteger(asked.month);
  return whole && asked.month >= 1 && asked.month <= 12 && inRange(asked) ? asked : null;
}
