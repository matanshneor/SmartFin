/**
 * The projects: the list and one project's screen, as plain code (the site's
 * `projects-list.js` and `project-detail.js`). The server sends every amount
 * and sentence ready (`/api/screens/projects`, `/api/screens/project/<id>`);
 * what is left here is what the site decides in the browser: a row as the
 * transaction window reads it, how many rows show before "show all", and
 * whether "project finished?" was put off on this phone. Nothing here draws
 * or talks to the server.
 */
import type { IconField } from './icons.ts';
import type { Kind, Row } from './monthview.ts';

/** A project's tile in the list. */
export type ProjectTile = {
  id: string;
  /** Its tint, 0 to 3: on the icon only. */
  tint: number;
  icon: string;
  name: string;
  href: string;
  description: string | null;
  pct: number | null;
  over: boolean;
  /** "יצאו ₪8,200 מתוך ₪12,000", the amount strong. */
  numbers: { lead: string; amount: string; tail: string } | null;
  bar: { width: number; kind: '' | 'danger' | 'saving' } | null;
  over_tag: string | null;
  personal: boolean;
  savings: boolean;
  last: string | null;
  add_label: string;
};

/** What `/api/screens/projects` answers. */
export type ProjectsList = {
  hero: {
    new_button: boolean;
    /** Several projects: only how many. */
    count: string | null;
    /** One project: its own numbers. */
    summary: { name: string; main: string; sub: string | null; over: boolean } | null;
  };
  tiles: ProjectTile[];
  finished: { icon: string; name: string; sum: string | null; href: string }[];
  /** The one active project: + adds into it. */
  single_id: string | null;
};

/** A transaction as a project's screen lists it. `data` is what the edit window opens with. */
export type ProjectRow = {
  data: Record<string, string | number | null> & { id: string; type: string };
  day: string;
  text: string;
  installment: string | null;
  recurring: string | null;
  /** On a personal project: who else entered it ("הוזנה ע״י דניאל"). */
  entered_by: string | null;
  owner: { color: string | number; name: string } | null;
  receipt: string | null;
  amount: string;
};

export type ProjectChart = {
  type: Kind;
  title: string;
  total: string;
  label: string;
  items: { color: number; icon: string; name: string; pct: number; amount: string; rows: ProjectRow[] }[];
};

/** What `/api/screens/project/<id>` answers. */
export type ProjectDetail = {
  id: string;
  name: string;
  archived: boolean;
  hero: {
    heading: string;
    personal: boolean;
    subtitle: string;
    /** `null` on a finished project: it cannot be pinned. */
    pin: { pinned: boolean } | null;
    edit_href: string;
    net: { kind: '' | 'surplus' | 'deficit'; text: string } | null;
    chips: { label: string; value: string; kind: '' | Kind | 'surplus' | 'deficit'; countup: number | null }[];
    columns: number;
    bar: { pct: number; width: number; text: string; kind: '' | 'danger' | 'saving' } | null;
  };
  /** "לא נוספו כאן עסקאות מאז אוגוסט. לסמן שהפרויקט הסתיים?" */
  quiet_since: string | null;
  charts: ProjectChart[];
  transactions: ProjectRow[];
  count_title: string;
  show_all: string;
  empty_sub: string;
};

export const PROJECTS_PATH = '/api/screens/projects';
export const projectPath = (id: string) => `/api/screens/project/${encodeURIComponent(id)}`;

export const PROJECTS_TEXT = {
  edit: 'עריכת פרויקט',
  title: 'פרויקטים',
  note: 'העסקאות של הפרויקטים לא נכללות במאזן החודש',
  active: 'פרויקטים פעילים',
  finished: 'הסתיימו',
  personal: 'אישי',
  savings: 'חיסכון',
  back: 'חזרה לפרויקטים',
  pin: 'הצמדה לבית',
  unpin: 'הסרה מהבית',
  pinned: 'הפרויקט יופיע בבית, מתחת למאזן',
  unpinned: 'הפרויקט הוסר מהבית',
  net: 'עלות / שווי הפרויקט',
  done: 'הפרויקט הסתיים',
  reopen: 'פתיחה מחדש',
  quietYes: 'הסתיים',
  quietLater: 'לא עכשיו',
  finishTitle: 'סיום הפרויקט',
  finishHint: 'יוצא מהרשימה ומטופס ההוספה. העסקאות והסכומים נשמרים, ואפשר להחזיר אותו.',
  finishButton: 'הפרויקט הסתיים',
  finishAsk: (name: string) => `לסמן את "${name}" כפרויקט שהסתיים?`,
  finishMessage: 'הוא לא יופיע יותר בטופס ההוספה וברשימת הפרויקטים, אבל כל העסקאות והסכומים נשמרים, ואפשר להחזיר אותו בכל רגע.',
  finishConfirm: 'סיום הפרויקט',
  finishedToast: 'הפרויקט סומן כפרויקט שהסתיים',
  reopenedToast: 'הפרויקט נפתח מחדש',
  empty: 'עדיין אין עסקאות בפרויקט הזה',
  less: 'הצגה מקוצרת',
  add: 'הוספת עסקה לפרויקט',
  saveFailed: 'השמירה נכשלה — נסו שוב',
} as const;

/** How many of a project's transactions show before "show all". */
export const FIRST_SHOWN = 5;
/** Up to this many rows, the whole list is shown. */
export const FOLD_OVER = 10;

/** How long "לא עכשיו" puts off "project finished?": a month, as on the site. */
export const QUIET_LATER_MS = 30 * 24 * 3600 * 1000;

/**
 * A project's row as the app's lists read it: the window opens with the same
 * fields the month screen's rows carry (`attrs`, the site's `data-*`).
 * "Entered by" stands where a month's row has its project.
 */
export function projectRow(r: ProjectRow): Row {
  const attrs = Object.entries(r.data).map(([key, value]): [string, string] => [
    key.replace(/_/g, '-'),
    value === null || value === undefined ? '' : String(value),
  ]);
  const kind: Kind = r.data.type === 'income' || r.data.type === 'savings' ? r.data.type : 'expense';
  return {
    projected: false,
    attrs,
    day: r.day,
    text: r.text,
    installment: r.installment,
    recurring: r.recurring,
    project_tag: r.entered_by,
    owner: r.owner ? { color: String(r.owner.color), name: r.owner.name } : null,
    receipt: r.receipt,
    amount: r.amount,
    kind,
  };
}

/**
 * The rows shown: all of them once asked, and all of a short list anyway
 * (Matan, 7.12: five rows and a button for two more was a tap for nothing).
 * Only a list longer than `FOLD_OVER` folds to the first few.
 */
export function shownRows<T>(rows: T[], all: boolean): T[] {
  return all || rows.length <= FOLD_OVER ? rows : rows.slice(0, FIRST_SHOWN);
}

/** Whether "show all" is offered at all. */
export const hasMore = (rows: unknown[]) => rows.length > FOLD_OVER;

/** Whether "project finished?" shows: due, and not put off on this phone in the last month. */
export function quietShown(quietSince: string | null, putOffAt: number | null, now: number = Date.now()): boolean {
  if (!quietSince) return false;
  return !(putOffAt !== null && now - putOffAt < QUIET_LATER_MS);
}

/** What + adds into on the projects list: its one active project, or none. */
export const addTarget = (list: Pick<ProjectsList, 'single_id'> | undefined | null) => list?.single_id ?? null;

// ── A new project (the site's `project_new.html` and `projects.js`) ──────────

export type ProjectKind = 'expense' | 'savings';

/** The new-project form, as it is filled in. `budget` is the field's text ("12,000"). */
export type ProjectForm = {
  kind: ProjectKind;
  icon: IconField;
  name: string;
  description: string;
  budget: string;
  personal: boolean;
};

export const NEW_TEXT = {
  title: 'פרויקט חדש',
  subtitle: 'תקציב נפרד לדבר אחד גדול — טיול, שיפוץ, אירוע ועוד',
  kind: 'איזה פרויקט זה?',
  kinds: {
    // `short` and `examples` are what the choice shows: a word, and what such a project is for
    expense: { name: 'פרויקט הוצאות', short: 'הוצאות', examples: 'להוצאה גדולה שרוצים לעקוב אחריה' },
    savings: { name: 'פרויקט חיסכון', short: 'חיסכון', examples: 'ליעד גדול שחוסכים אליו' },
  },
  iconAndName: 'אייקון ושם',
  namePlaceholder: { expense: 'לדוגמה: טיול ליפן', savings: 'לדוגמה: קרן לרכב' },
  description: 'תיאור (אופציונלי)',
  descriptionPlaceholder: 'למשל: טיול משפחתי ליפן, קיץ 2026',
  budget: { expense: 'תקציב (אופציונלי)', savings: 'יעד חיסכון (אופציונלי)' },
  ownership: 'בעלות',
  shared: 'משותף — כל המשפחה',
  personal: 'אישי — רק אני',
  ownershipHint: 'פרויקט אישי גלוי רק למי שיצר אותו — בלי תיוג "של מי", ובלי גישה לשאר בני המשפחה. תמיד אפשר להפוך אותו למשותף מאוחר יותר',
  create: 'יצירת הפרויקט',
  creating: 'יוצר…',
  cancel: 'ביטול',
  noName: 'נא להזין שם לפרויקט',
  failed: 'יצירת הפרויקט נכשלה — נסו שוב',
  /** The list with no active project: an invitation, and ideas to start from. */
  first: 'הפרויקט הראשון שלכם',
  another: 'פרויקט חדש',
  inviteSub: 'תקציב נפרד לדבר אחד גדול — בלי לבלבל את החודש',
  ideas: 'רעיונות להתחלה',
  ideaSub: 'התחלה מכאן',
  newButton: '＋ פרויקט חדש',
} as const;

/** The four ideas the list offers to start from: the same for everyone. */
export const IDEAS: [string, string][] = [['✈️', 'טיול'], ['🔨', 'שיפוץ'], ['🎉', 'אירוע'], ['🚗', 'רכב']];

const cut = (text: unknown, n: number) => (typeof text === 'string' ? Array.from(text.trim()).slice(0, n).join('') : '');

/**
 * An empty form, or one an idea filled ("✈️ טיול"): trimmed and cut to 16
 * and 50 characters, as the site does. An icon from an idea counts as a
 * suggestion: renaming the project may replace it.
 */
export function newForm(prefill: { icon?: unknown; name?: unknown } = {}): ProjectForm {
  const icon = cut(prefill.icon, 16);
  return { kind: 'expense', icon: { value: icon, by: icon ? 'auto' : null }, name: cut(prefill.name, 50), description: '', budget: '', personal: false };
}

/** What stops the form from being sent, or `null`. */
export const projectError = (form: Pick<ProjectForm, 'name'>) => (form.name.trim() ? null : NEW_TEXT.noName);

/** What `POST /api/projects` is sent. The kind decides what belongs to the project. */
export function projectBody(form: ProjectForm) {
  const budget = form.budget.replace(/,/g, '').trim();
  return {
    name: form.name.trim(),
    icon: form.icon.value.trim(),
    description: form.description.trim(),
    budget_target: budget ? parseFloat(budget) : null,
    is_personal: form.personal,
    kind: form.kind,
    track_expense: form.kind === 'expense',
    track_income: form.kind === 'expense',
    track_savings: form.kind === 'savings',
  };
}
