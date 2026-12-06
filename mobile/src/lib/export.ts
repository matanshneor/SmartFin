/**
 * The month's export to a spreadsheet, as plain code: where the file is asked
 * from, and what is written to the phone. The server makes the file
 * (`GET /api/month-csv`, the same one the site downloads from `/month.csv`);
 * nothing here writes, shares, or talks to the server.
 */
import type { YearMonth } from './month.ts';

export const EXPORT_TEXT = {
  open: 'ייצוא לאקסל',
  busy: 'מכין את הקובץ…',
  failed: 'לא הצלחנו לייצא את החודש — נסו שוב',
  unavailable: 'במכשיר הזה אי אפשר לשתף קבצים',
  /** The title of the phone's share window, where it shows one (Android). */
  title: 'עסקאות החודש',
} as const;

export const csvPath = ({ year, month }: YearMonth) => `/api/month-csv?year=${year}&month=${month}`;

// A name and nothing else: no folder in it, so the file lands where it is put
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}\.csv$/;

/**
 * The file to write, from the server's answer: its name and its text. `null`
 * when the answer holds no file. A name that is not a plain file name is
 * replaced by the month's own. The text starts with the mark Excel needs to
 * read Hebrew (a BOM); the server sends it, and it is put back if it was lost
 * on the way.
 */
export function csvFile(answer: unknown, month: YearMonth): { name: string; text: string } | null {
  const sent = (answer ?? {}) as { filename?: unknown; content?: unknown };
  if (typeof sent.content !== 'string' || !sent.content) return null;
  const name = typeof sent.filename === 'string' && NAME.test(sent.filename)
    ? sent.filename
    : `smartfin-${month.year}-${String(month.month).padStart(2, '0')}.csv`;
  return { name, text: sent.content.startsWith('\ufeff') ? sent.content : `\ufeff${sent.content}` };
}
