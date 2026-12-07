/**
 * The two summaries, of a month and of a year, as plain code (the site's
 * `year-recap.js`): what the top says and what each card says. The server
 * sends the numbers (`/api/month-recap`, `/api/year-recap`); the sentences
 * around them are put together here, the same way the site does it in the
 * browser. Nothing here draws or talks to the server.
 */
import { currentMonth, monthName, today, type YearMonth } from './month.ts';
import { money } from './tx.ts';

type Totals = { income: number; expense: number; savings: number };

/** One person's part of what came in or went out. `color`: their colour's number, `null` for the shared one. */
export type Person = { color: number | null; name: string; share: number; total: number };
export type Split = { income?: Person[] | null; expense?: Person[] | null };

export type Ranked = {
  icon: string; name: string; share: number; total: number;
  /**
   * What the category is made of, which opens under it. In a month's summary:
   * its expenses one by one, each with its `day`. In a year's: the same
   * description as one row, with how many times it came (`count`).
   */
  rows?: { day?: number; count?: number; name: string; total: number }[] | null;
  /** A year's summary: the expenses left out of `rows`, in one sum. */
  more?: { count: number; total: number } | null;
};

/** `spent`: what went out on the project; `saved`: what was put aside in it. `total` is what older servers sent alone. */
export type Project = { icon: string; name: string; total: number; spent?: number; saved?: number };
type Changed = { icon: string; name: string; now: number; before: number; pct: number };
type Peak = { month: number; amount: number };

/** What `/api/month-recap` answers. */
export type MonthRecap = Totals & {
  year: number;
  month: number;
  /** The month is not over: the summary is of where it stands. */
  partial: boolean;
  count: number;
  remaining: number;
  savings_rate: number | null;
  top: Ranked[];
  biggest: { day: number; icon: string; name: string; total: number }[];
  members: Split | null;
  compare: {
    year: number; month: number; before: Totals;
    income_diff: number; expense_diff: number; savings_diff: number;
    up: Changed | null; down: Changed | null;
  } | null;
  projects: Project[];
};

/** What `/api/year-recap` answers. */
export type YearRecap = Totals & {
  year: number;
  partial: boolean;
  count: number;
  remaining: number;
  active_months: number;
  averages: Totals | null;
  top: Ranked[];
  members: Split | null;
  compare: {
    year: number; expense_diff: number; savings_diff: number;
    up: { name: string; pct: number } | null; down: { name: string; pct: number } | null;
  } | null;
  peaks: { income?: Peak | null; expense?: Peak | null; savings?: Peak | null; balance?: Peak | null } | null;
  projects: Project[];
};

export const RECAP_TEXT = {
  loading: 'מכינים את הסיכום…',
  close: 'סגירה',
  /** The button on a month that is over, and the title until the month is known. */
  month: 'סיכום החודש',
  /** The button on the home screen's "the month closed" card. */
  full: 'לסיכום החודש המלא',
  /** Under the year's name on the home screen's card. */
  yearReady: 'הסיכום השנתי מוכן — לצפייה',
  income: 'הכנסות',
  expense: 'הוצאות',
  savings: 'חיסכון',
  balance: 'מאזן',
} as const;

export type Tone = 'good' | 'bad';
export type Figure = { kind: 'income' | 'expense' | 'savings'; label: string; value: string };

/** One month against another: what is measured, both amounts with their months, and the difference in words. */
export type CompareRow = {
  name: string;
  both: { label: string; amount: string }[];
  diff: string;
  tone: Tone | null;
  arrow: 'up' | 'down' | null;
};

export type MemberPart = {
  label: string;
  people: { color: number | null; name: string; amount: string; share: string; grow: number }[];
  /** In a month's summary: the same split on the month's own screen. */
  more: { label: string; href: string } | null;
};

/** A card of a summary: one subject each. */
export type Card =
  /** The balance, and in a year the average month over it. */
  | { kind: 'balance'; title: string; figures: Figure[]; lines: { label: string; value: string; tone?: Tone }[] }
  /** The biggest categories, ranked; `width` is against the first, not against everything. */
  | {
    kind: 'top'; title: string;
    rows: { rank: number; name: string; amount: string; share: string; width: number; items: Item[] }[];
  }
  /**
   * A plain list of names and amounts: the month's biggest expenses, the
   * projects. A project's row says what each amount is (`parts`).
   */
  | { kind: 'list'; icon: 'star' | 'target'; title: string; rows: { name: string; note: string; amount: string; parts?: Part[] }[] }
  | { kind: 'members'; title: string; parts: MemberPart[] }
  | { kind: 'compare'; title: string; rows: CompareRow[]; label: string; categories: CompareRow[] }
  /** A year against the one before: a sentence a line, its number at the end. */
  | { kind: 'versus'; title: string; lines: { tone: Tone; arrow: 'up' | 'down'; strong: string; text: string; amount: string }[] }
  /** The year's records: the kind and the question above, the answer below. */
  | {
    kind: 'peaks'; title: string;
    rows: { of: 'income' | 'expense' | 'savings' | 'balance'; kind: string; what: string; answer: string; amount: string; hint: string | null }[];
  };

/** A row under an open category. `note`: the day, or how many times. `soft`: the row that sums up the rest. */
export type Item = { name: string; note: string; amount: string; soft?: boolean };
/** One amount of a project, with the word that says what it is. */
export type Part = { label: string; amount: string; saved?: boolean };

/** A whole summary: the dark top with its three numbers, and the cards under it. */
export type Story = { kicker: string; title: string; sub: string; figures: Figure[]; cards: Card[] };

/** "₪1,234": whole shekels, never a sign. */
const shekels = (value: number) => `₪${money(Math.round(Math.abs(value)))}`;
/** A minus before the ₪, as everywhere. */
const signed = (value: number) => (Math.round(value) < 0 ? '-' : '') + shekels(value);

const figures = (of: Totals): Figure[] => [
  { kind: 'income', label: RECAP_TEXT.income, value: shekels(of.income) },
  { kind: 'expense', label: RECAP_TEXT.expense, value: shekels(of.expense) },
  { kind: 'savings', label: RECAP_TEXT.savings, value: shekels(of.savings) },
];

/** "נכון ל-6.12 · ", before the count of a summary that is not over. */
function asOf(partial: boolean, now: Date): string {
  if (!partial) return '';
  const { day, month } = today(now);
  return `נכון ל-${day}.${month} · `;
}

const times = (count: number) => (count === 2 ? 'פעמיים' : `${count} פעמים`);

/**
 * A category opens to what it is made of. `month`: a month's summary, its
 * expenses one by one with the day. A year's (Matan, 7.12): the same
 * description as one row with how many times it came, and whatever is left in
 * one last row.
 */
function topCard(top: Ranked[], month?: number): Card {
  const lead = top[0].total || 1;
  const items = (c: Ranked): Item[] => {
    const rows: Item[] = (c.rows ?? []).map((r) => ({
      name: r.name,
      note: month !== undefined ? `${r.day}.${month}` : (r.count ?? 0) > 1 ? times(r.count ?? 0) : '',
      amount: shekels(r.total),
    }));
    if (month === undefined && c.more) rows.push({ name: `עוד ${c.more.count} הוצאות`, note: '', amount: shekels(c.more.total), soft: true });
    return rows;
  };
  return {
    kind: 'top',
    title: 'על מה הוצאתם הכי הרבה',
    rows: top.map((c, i) => ({
      rank: i + 1,
      name: `${c.icon} ${c.name}`.trim(),
      amount: shekels(c.total),
      share: `${c.share}%`,
      width: Math.max(2, Math.round((c.total / lead) * 100)),
      items: items(c),
    })),
  };
}

/**
 * Who brought in and who spent: only the kinds the family has a split for.
 * `to` (a month's summary): each split leads to the same split on the month's
 * screen, where a touch on a person opens their transactions.
 */
function membersCard(members: Split, to?: string): Card | null {
  const income = members.income ?? null;
  const expense = members.expense ?? null;
  if (!income && !expense) return null;
  const part = (label: string, people: Person[], type: 'income' | 'expense'): MemberPart => ({
    label,
    people: people.map((m) => ({
      color: m.color ?? null, name: m.name, amount: shekels(m.total), share: `${m.share}%`,
      // Whoever has almost nothing still shows as a sliver of the bar
      grow: Math.max(m.share, 1),
    })),
    more: to ? { label: `לפירוט ה${label} בעמוד החודש`, href: `${to}#members-${type}` } : null,
  });
  return {
    kind: 'members',
    title: income && expense ? 'מי הכניס ומי הוציא' : income ? 'מי הכניס יותר' : 'מי הוציא יותר',
    parts: [
      ...(income ? [part(RECAP_TEXT.income, income, 'income')] : []),
      ...(expense ? [part(RECAP_TEXT.expense, expense, 'expense')] : []),
    ],
  };
}

function compareMonthCard(d: MonthRecap, k: NonNullable<MonthRecap['compare']>): Card {
  const now = monthName(d.month);
  const then = monthName(k.month);
  const both = (a: number, b: number) => [
    { label: `ב${now}`, amount: shekels(a) },
    { label: `ב${then}`, amount: shekels(b) },
  ];
  // `moreIsGood`: more income or savings is good news, more expenses is not
  const row = (name: string, diff: number, a: number, b: number, moreIsGood: boolean): CompareRow => {
    const same = !Math.round(diff);
    const more = diff > 0;
    return {
      name,
      both: both(a, b),
      diff: same ? 'ללא שינוי' : `${shekels(diff)} ${more ? 'יותר' : 'פחות'}`,
      tone: same ? null : more === moreIsGood ? 'good' : 'bad',
      arrow: same ? null : more ? 'up' : 'down',
    };
  };
  const category = (c: Changed, rose: boolean): CompareRow => ({
    name: `${c.icon} ${c.name}`.trim(),
    both: both(c.now, c.before),
    diff: `${rose ? 'עלה ב-' : 'ירד ב-'}${Math.abs(c.pct)}%`,
    tone: rose ? 'bad' : 'good',
    arrow: rose ? 'up' : 'down',
  });
  return {
    kind: 'compare',
    title: `${d.partial ? 'בהשוואה לאותם ימים ב' : 'בהשוואה ל'}${then}`,
    rows: [
      row(RECAP_TEXT.income, k.income_diff, d.income, k.before.income, true),
      row(RECAP_TEXT.expense, k.expense_diff, d.expense, k.before.expense, false),
      row(RECAP_TEXT.savings, k.savings_diff, d.savings, k.before.savings, true),
    ],
    label: 'הקטגוריות שהשתנו הכי הרבה',
    categories: [...(k.up ? [category(k.up, true)] : []), ...(k.down ? [category(k.down, false)] : [])],
  };
}

/** A year against the one before; `null` when nothing changed enough to say. */
function versusCard(k: NonNullable<YearRecap['compare']>, title: string): Card | null {
  const lines: Extract<Card, { kind: 'versus' }>['lines'] = [];
  if (Math.round(k.expense_diff)) {
    lines.push(k.expense_diff < 0
      ? { tone: 'good', arrow: 'down', strong: '', text: 'הוצאתם פחות', amount: shekels(k.expense_diff) }
      : { tone: 'bad', arrow: 'up', strong: '', text: 'הוצאתם יותר', amount: shekels(k.expense_diff) });
  }
  if (Math.round(k.savings_diff)) {
    lines.push(k.savings_diff > 0
      ? { tone: 'good', arrow: 'up', strong: '', text: 'חסכתם יותר', amount: shekels(k.savings_diff) }
      : { tone: 'bad', arrow: 'down', strong: '', text: 'חסכתם פחות', amount: shekels(k.savings_diff) });
  }
  if (k.up) lines.push({ tone: 'bad', arrow: 'up', strong: k.up.name, text: ' עלה', amount: `${k.up.pct}%` });
  if (k.down) lines.push({ tone: 'good', arrow: 'down', strong: k.down.name, text: ' ירד', amount: `${Math.abs(k.down.pct)}%` });
  return lines.length ? { kind: 'versus', title, lines } : null;
}

function projectsCard(projects: Project[], title: string): Card {
  return {
    kind: 'list', icon: 'target', title,
    rows: projects.map((p) => {
      // Says what the amount is (Matan, 7.12): what went out on the project,
      // what was put aside in it, or each on a line of its own
      const parts: Part[] = [];
      if (p.spent) parts.push({ label: 'יצאו', amount: shekels(p.spent) });
      if (p.saved) parts.push({ label: 'נחסכו', amount: shekels(p.saved), saved: true });
      // A server that sends the one total alone: it is what went out
      if (!parts.length) parts.push({ label: 'יצאו', amount: shekels(p.total) });
      return { name: `${p.icon} ${p.name}`.trim(), note: '', amount: parts.map((part) => `${part.label} ${part.amount}`).join(', '), parts };
    }),
  };
}

const present = (card: Card | null): Card[] => (card ? [card] : []);

/** A month's summary: "נובמבר 2026", or "דצמבר 2026 עד עכשיו" while it is not over. */
export function monthStory(d: MonthRecap, now: Date = new Date()): Story {
  const cards: Card[] = [{
    kind: 'balance',
    title: 'המאזן',
    figures: [],
    lines: [
      { label: 'מאזן החודש', value: signed(d.remaining), tone: Math.round(d.remaining) < 0 ? 'bad' : 'good' },
      ...(d.savings_rate ? [{ label: 'חסכתם מההכנסות', value: `${d.savings_rate}%` }] : []),
    ],
  }];
  if (d.top.length) cards.push(topCard(d.top, d.month));
  if (d.biggest.length) {
    cards.push({
      kind: 'list', icon: 'star', title: 'ההוצאות הגדולות של החודש',
      rows: d.biggest.map((b) => ({ name: `${b.icon} ${b.name}`.trim(), note: `${b.day}.${d.month}`, amount: shekels(b.total) })),
    });
  }
  if (d.members) cards.push(...present(membersCard(d.members, `/month?year=${d.year}&month=${d.month}`)));
  if (d.compare) cards.push(compareMonthCard(d, d.compare));
  if (d.projects.length) cards.push(projectsCard(d.projects, 'הפרויקטים של החודש'));
  return {
    kicker: d.partial ? 'איפה אתם עומדים החודש' : RECAP_TEXT.month,
    title: `${monthName(d.month)} ${d.year}${d.partial ? ' עד עכשיו' : ''}`,
    sub: `${asOf(d.partial, now)}${money(d.count)} עסקאות נרשמו החודש`,
    figures: figures(d),
    cards,
  };
}

/** A year's summary: "2026 שלכם" once it is over, "2026 עד עכשיו" during it. */
export function yearStory(d: YearRecap, now: Date = new Date()): Story {
  // "The month with the most…" and an average month say nothing of a single month
  const many = d.active_months > 1;
  const net = { label: 'מאזן השנה', value: signed(d.remaining), tone: Math.round(d.remaining) < 0 ? 'bad' as const : 'good' as const };
  const cards: Card[] = [many && d.averages
    ? { kind: 'balance', title: 'בממוצע לחודש', figures: figures(d.averages), lines: [net] }
    : { kind: 'balance', title: 'המאזן', figures: [], lines: [net] }];
  if (d.top.length) cards.push(topCard(d.top));
  if (d.members) cards.push(...present(membersCard(d.members)));
  if (d.compare) cards.push(...present(versusCard(d.compare, d.partial ? `מול אותה תקופה ב-${d.compare.year}` : `מול ${d.compare.year}`)));

  const peaks = d.peaks ?? {};
  const rows: Extract<Card, { kind: 'peaks' }>['rows'] = [];
  if (many && peaks.income) {
    rows.push({ of: 'income', kind: RECAP_TEXT.income, what: 'החודש עם הכי הרבה הכנסות', answer: monthName(peaks.income.month), amount: shekels(peaks.income.amount), hint: null });
  }
  if (many && peaks.expense) {
    rows.push({ of: 'expense', kind: RECAP_TEXT.expense, what: 'החודש עם הכי הרבה הוצאות', answer: monthName(peaks.expense.month), amount: shekels(peaks.expense.amount), hint: null });
  }
  if (many && peaks.savings) {
    rows.push({ of: 'savings', kind: RECAP_TEXT.savings, what: 'החודש שבו חסכתם הכי הרבה', answer: monthName(peaks.savings.month), amount: shekels(peaks.savings.amount), hint: null });
  }
  if (many && peaks.balance) {
    rows.push({
      of: 'balance', kind: RECAP_TEXT.balance, what: 'החודש עם המאזן הכי טוב', answer: monthName(peaks.balance.month),
      amount: signed(peaks.balance.amount), hint: 'מאזן הוא מה שנשאר מההכנסות אחרי ההוצאות והחיסכון',
    });
  }
  if (rows.length) cards.push({ kind: 'peaks', title: d.partial ? 'שיאי השנה עד עכשיו' : 'שיאי השנה', rows });

  if (d.projects.length) cards.push(projectsCard(d.projects, 'הפרויקטים של השנה'));
  return {
    kicker: d.partial ? 'איפה אתם עומדים השנה' : 'הסיכום השנתי',
    title: `${d.year}${d.partial ? ' עד עכשיו' : ' שלכם'}`,
    sub: `${asOf(d.partial, now)}${money(d.count)} עסקאות נרשמו השנה`,
    figures: figures(d),
    cards,
  };
}

/** What a month's summary is asked for by: "2026-11". */
export const monthKey = ({ year, month }: YearMonth) => `${year}-${month}`;

/**
 * What a summary's address asks for: `?year=2026` is the year's, `?month=2026-11`
 * a month's. A `month` that names none is the month that just closed: the
 * server knows which. `title` is what the top says until the answer arrives.
 */
export function recapAsked(asked: { year?: unknown; month?: unknown }): { kind: 'month' | 'year'; path: string; title: string } | null {
  if (typeof asked.month === 'string' && asked.month) {
    const found = /^(\d{4})-(\d{1,2})$/.exec(asked.month);
    const year = found ? Number(found[1]) : 0;
    const month = found ? Number(found[2]) : 0;
    return year && month >= 1 && month <= 12
      ? { kind: 'month', path: `/api/month-recap?year=${year}&month=${month}`, title: `${monthName(month)} ${year}` }
      : { kind: 'month', path: '/api/month-recap', title: RECAP_TEXT.month };
  }
  if (typeof asked.year === 'string' && /^\d{4}$/.test(asked.year)) {
    return { kind: 'year', path: `/api/year-recap?year=${asked.year}`, title: asked.year };
  }
  return null;
}

/**
 * Whether the month screen offers "סיכום החודש": on a month that is over and
 * has something in it. Not on the current month, which is not over, and not
 * on a month with nothing entered.
 */
export function recapOffered(shown: YearMonth, chips: { countup?: number | null }[], now: Date = new Date()): boolean {
  const current = currentMonth(now);
  const over = shown.year * 12 + shown.month < current.year * 12 + current.month;
  return over && chips.some((chip) => Number(chip.countup) > 0);
}
