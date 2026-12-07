/**
 * What the home screen decides, as plain code: nothing here draws or talks to
 * the server. The amounts and the sentences arrive ready from
 * `/api/screens/home`; what is left to the screen is what the site's
 * `home.js`, `whats-new.js` and `core.js` do in the browser: which note shows,
 * what was closed on this phone, who joined since the last visit.
 */

export type Owner = { color: string | number; name: string };

/** The transaction itself, as the edit window reads it (`txFromHome`). */
export type TxData = { id: string; type: string } & Record<string, unknown>;

export type WeekRow = {
  /** `null`: a row with nothing to open. */
  data: TxData | null;
  icon: string;
  name: string;
  /** "קבועה", or "תשלום 3 מתוך 12": a row that is shown and not counted. */
  tag: string | null;
  owner: Owner | null;
  amount: string;
  aria: string;
};

export type WeekDay = {
  label: string;
  today: boolean;
  /** The day the card opens on. */
  selected: boolean;
  /** A day that has not come, with nothing entered for it: it cannot be opened. */
  ahead: boolean;
  zero: boolean;
  amount: string;
  /** The bar's height, out of `WEEK_BAR_MAX`. */
  height: number;
  aria: string;
  detail: { head: string; total: string | null; rows: WeekRow[]; empty: string | null } | null;
};

/** The "this week" card (`_week_payload` on the server). */
export type Week = {
  offset: number;
  title: string;
  range: string;
  older: boolean;
  newer: boolean;
  empty: { title: string; sub: string | null; add: boolean } | null;
  total: string;
  compare: { kind: 'same' | 'down' | 'up'; text: string } | null;
  fixed: string | null;
  days: WeekDay[];
};

export const WEEK_BAR_MAX = 52;

export type Recap = {
  key: string;
  aria: string;
  title: string;
  /** `2026-11`: the month the full summary is asked for. */
  month: string;
  income: string;
  expense: string;
  savings: string;
  diff: { good: boolean; amount: string; before: string } | null;
  top: { icon: string; name: string; total: string } | null;
};

export type Pinned = {
  id: string;
  icon: string;
  name: string;
  href: string;
  line: { kind: 'savings' | 'over' | 'spent'; amount: string; rest: string } | null;
  bar: { width: number; kind: '' | 'danger' | 'saving' } | null;
  add_label: string;
};

export type UpcomingPart = {
  title: string;
  kind: string;
  total: string;
  items: { href: string; soon: boolean; day: string; icon: string; name: string; amount: string }[];
};

export type Member = { id: string; name: string; color?: number | null };

/** What `/api/screens/home` sends. */
export type Home = {
  month_label: string;
  new_family: boolean;
  balance: {
    amount: string;
    label: string;
    sub: string;
    surplus: boolean;
    deficit: boolean;
    bar: { aria: string; spent?: number; saved?: number; spent_width: number; saved_width: number; spent_text: string; saved_text: string; danger: boolean } | null;
  } | null;
  cards: { income: string; expense: string; savings: string } | null;
  recap: Recap | null;
  year: { key: string; year: number; title: string } | null;
  alerts: { key: string; text: string; severity: string; href: string }[];
  pinned: Pinned | null;
  week: Week | null;
  upcoming: UpcomingPart[] | null;
  /** `null` for a family that has entered nothing yet. */
  recent: {
    data: TxData;
    icon: string;
    name: string;
    meta: string;
    amount: string;
    aria: string;
    receipt?: string | null;
    owner?: Owner | null;
  }[] | null;
  info: { new_family: boolean; me: string; family: string; members: Member[] };
};

export const HOME_TEXT = {
  start: {
    label: 'עדיין אין נתונים החודש',
    title: 'בואו נתחיל',
    sub: 'איך תרצו להכניס את ההוצאות הראשונות?',
    add: 'הוספת הוצאה ראשונה',
    import: 'ייבוא החודש מחברת האשראי',
    hint: 'בייבוא: קובץ האקסל או ה-PDF של דף החיוב, וכל החודש נכנס בכמה דקות',
  },
  recent: 'עסקאות אחרונות',
  allMonth: 'לכל החודש',
  noRecent: 'אין עסקאות עדיין החודש',
  noRecentSub: 'לחצו על + להוספת העסקה הראשונה',
  upcoming: 'צפוי השבוע',
  close: 'סגירה',
  closeAlert: 'הבנתי — להסתיר עד סוף החודש',
  weekOlder: 'שבוע קודם',
  weekNewer: 'שבוע הבא',
  weekBars: 'הוצאות לפי יום',
  weekAdd: '＋ הוספה',
  weekAddAria: 'הוספת הוצאה',
  weekFailed: 'לא הצלחנו לטעון את השבוע — נסו שוב',
} as const;

/**
 * A short mark standing for a longer text (FNV-1a, in base 36). What the
 * phone remembers about a note is this mark, not the note's words, and seven
 * letters instead of a sentence: forty of them fit in the Keychain easily.
 */
export function shortKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** How many closed notes are remembered: the site's number (`saveDismissed`). */
export const DISMISSED_MAX = 40;

/** The list with one more mark; the same list when it is already there. The oldest fall off the start. */
export function withDismissed(list: string[], mark: string): string[] {
  if (list.includes(mark)) return list;
  return [...list, mark].slice(-DISMISSED_MAX);
}

export const isDismissed = (gone: string[], key: string) => gone.includes(shortKey(key));

/** The budget alerts still to show: the ones not closed on this phone. They are not announcements, and all of them show. */
export function alertsShown<A extends { key: string }>(alerts: A[], gone: string[]): A[] {
  return alerts.filter((alert) => !isDismissed(gone, alert.key));
}

export type Announcement = 'joined' | 'recap' | 'year';

/**
 * One announcement a visit (`oneAnnouncement` in `core.js`): "a family member
 * joined" first, since it shows only once; then the month that closed; then
 * the year. Closing the one showing lets the next one in.
 */
export function announcement(
  home: Pick<Home, 'recap' | 'year'>, gone: string[], joined: boolean,
): Announcement | null {
  if (joined) return 'joined';
  if (home.recap && !isDismissed(gone, home.recap.key)) return 'recap';
  if (home.year && !isDismissed(gone, home.year.key)) return 'year';
  return null;
}

/**
 * Who joined the family since this phone last saw it (`whats-new.js`).
 * `before`: the marks kept at the last visit, `null` on the first one, when
 * everyone would be "new" and so nobody is announced. `marks` is what to keep
 * now.
 */
export function joinedSince(info: Home['info'], before: string[] | null): { joined: Member | null; marks: string[] } {
  const marks = info.members.map((member) => shortKey(member.id));
  if (before === null) return { joined: null, marks };
  const joined = info.members.find((member) => member.id !== info.me && !before.includes(shortKey(member.id)));
  return { joined: joined ?? null, marks };
}

export const joinedText = (name: string) => `${name} במשפחה! מעכשיו גם ההוצאות של ${name} כאן`;

/** A piece of a sentence: `strong` is the number, `tone` its colour. */
export type Piece = { text: string; strong?: boolean; tone?: 'good' | 'bad' };

/** The pinned project's sentence, as `pinnedCard` in `home.js` builds it. */
export function pinnedLine(line: Pinned['line']): Piece[] {
  if (!line) return [];
  if (line.kind === 'over') {
    return [{ text: line.amount, strong: true, tone: 'bad' }, { text: ' מעל התקציב', tone: 'bad' }, { text: line.rest }];
  }
  return [{ text: line.kind === 'savings' ? 'נחסכו ' : 'יצאו ' }, { text: line.amount, strong: true }, { text: line.rest }];
}

/** The lines of "the month closed", as `recapCard` in `home.js` builds them. */
export function recapLines(recap: Pick<Recap, 'diff' | 'top'>): { icon: 'down' | 'up' | string; tone?: 'good' | 'bad'; pieces: Piece[] }[] {
  const lines: { icon: string; tone?: 'good' | 'bad'; pieces: Piece[] }[] = [];
  if (recap.diff) {
    const tone = recap.diff.good ? 'good' : 'bad';
    lines.push({
      icon: recap.diff.good ? 'down' : 'up', tone,
      pieces: [{ text: 'הוצאתם ' }, { text: recap.diff.amount, tone }, { text: ` ${recap.diff.before}` }],
    });
  }
  if (recap.top) {
    lines.push({
      icon: recap.top.icon,
      pieces: [{ text: 'הכי הרבה הלך על ' }, { text: recap.top.name, strong: true }, { text: recap.top.total }],
    });
  }
  return lines;
}

export const weekPath = (offset: number) => `/api/screens/week?offset=${offset}`;

/** The day a week opens on: the one the server marked, else the last that can be opened. */
export function openDay(week: Week): number {
  const marked = week.days.findIndex((day) => day.selected && !day.ahead);
  if (marked >= 0) return marked;
  for (let i = week.days.length - 1; i >= 0; i--) if (!week.days[i].ahead) return i;
  return -1;
}

/** A part of the balance's bar: how wide it is drawn, and the words under it. */
export type BalancePart = { kind: 'spent' | 'saved' | 'left'; width: number; text: string };

/**
 * The balance as the home screen draws it (Matan, 7.12): words a first-time
 * visitor understands. With income: what is left, and a bar in three parts,
 * each with its word and share. In the red: the overrun, with no "left" part.
 * With no income yet: what went out, and no bar, as there is nothing to
 * measure it against.
 */
export function balanceView(balance: NonNullable<Home['balance']>): {
  title: string; amount: string; red: boolean; sub: string; parts: BalancePart[] | null; aria: string;
} {
  const { bar } = balance;
  const red = balance.deficit;
  // The title says the amount is an overrun, so the minus sign goes
  const amount = red ? balance.amount.replace(/^-/, '') : balance.amount;
  const title = red ? 'חריגה החודש' : bar ? 'נשאר החודש' : balance.label;
  let parts: BalancePart[] | null = null;
  if (bar) {
    const spent = bar.spent ?? bar.spent_width;
    const saved = bar.saved ?? bar.saved_width;
    const left = Math.max(0, 100 - bar.spent_width - bar.saved_width);
    parts = [
      { kind: 'spent', width: bar.spent_width, text: `הוצאות ${spent}%` },
      { kind: 'saved', width: bar.saved_width, text: `חיסכון ${saved}%` },
    ];
    if (!red) parts.push({ kind: 'left', width: left, text: `נשאר ${left}%` });
  }
  const said = [`${title}: ${amount}`, balance.sub, ...(parts ?? []).map((part) => part.text)];
  return { title, amount, red, sub: balance.sub, parts, aria: said.join('. ') };
}
