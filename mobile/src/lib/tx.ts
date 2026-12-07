/**
 * The rules of the transaction window, as plain code: what the site's
 * `frontend/static/js/transactions.js` decides in the browser, decided the
 * same way here. `docs/app-transaction-window.md` is the contract; every
 * sentence is the site's own.
 *
 * Nothing here knows about React, the phone or the network.
 */

export type Kind = 'expense' | 'income' | 'savings';

/** A transaction as the window knows it (the site's `buildTxFromRow`). */
export type Tx = {
  id: string;
  /** As the server wrote it: "87.0", "86.5" */
  amount: string;
  type: Kind;
  categoryId: string;
  projectCategoryId: string;
  description: string;
  date: string;
  userId: string;
  isRecurring: boolean;
  recurringFrequency: string;
  recurringEndDate: string;
  recurringParentId: string;
  projectId: string;
  installments: string;
  installmentNo: string;
};

export type Category = { id: string; name: string; icon: string; type: Kind };
export type Member = { id: string; name: string };
export type Project = {
  id: string;
  name: string;
  icon?: string | null;
  archived?: boolean;
  track_expense?: boolean;
  track_income?: boolean;
  track_savings?: boolean;
};

/** What `GET /api/frame` sends; only the parts the window uses. */
export type Frame = {
  attribution: Partial<Record<Kind, boolean>>;
  single_member: boolean;
  lists: { categories: Category[]; members: Member[]; projects: Project[] };
  notice: string | null;
};

/** What is on the form. Every field is what the person sees, not what is sent. */
export type Form = {
  type: Kind;
  /** As typed, with thousands separators: "48,000.5" */
  amount: string;
  categoryId: string;
  projectCategoryId: string;
  description: string;
  date: string;
  /** `shared`, or a member's id */
  owner: string;
  recurring: boolean;
  frequency: string;
  endDate: string;
  receiptPath: string;
  projectId: string;
  installments: boolean;
  installmentCount: string;
};

export const KINDS: Kind[] = ['expense', 'income', 'savings'];
export const KIND_WORDS: Record<Kind, string> = { expense: 'הוצאה', income: 'הכנסה', savings: 'חיסכון' };
export const SUBMIT_LABELS: Record<Kind, string> = {
  expense: 'הוספת הוצאה', income: 'הוספת הכנסה', savings: 'הוספת חיסכון',
};
/** The example in the empty description: one that fits what is being added (Matan, 7.12). */
export const DESCRIPTION_EXAMPLES: Record<Kind, string> = {
  expense: 'שופרסל, דלק…', income: 'משכורת, מתנה…', savings: 'קופת גמל, פיקדון…',
};
export const OWNER_LABELS: Record<Kind, string> = {
  expense: 'של מי ההוצאה?', income: 'של מי ההכנסה?', savings: 'של מי החיסכון?',
};
export const FREQUENCIES: { value: string; label: string }[] = [
  { value: 'monthly_same', label: 'כל חודש (באותו התאריך)' },
  { value: 'monthly_1', label: 'כל 1 לחודש' },
  { value: 'monthly_15', label: 'כל 15 לחודש' },
  { value: 'weekly', label: 'כל שבוע' },
  { value: 'biweekly', label: 'כל שבועיים' },
  { value: 'bimonthly', label: 'כל חודשיים (באותו התאריך)' },
  { value: 'yearly', label: 'כל שנה (באותו התאריך)' },
];
export const MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר',
];
const WEEKDAYS = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'יום שבת'];

export const TEXT = {
  badAmount: 'נא להזין סכום תקין',
  noCategory: 'נא לבחור קטגוריה',
  badInstallments: 'מספר התשלומים — בין 2 ל-60',
  // The request reached the server, and the save may have been written before
  // it fell over: "try again" would make a copy
  unsureAdd: 'השרת לא ענה כמו שצריך — ייתכן שהעסקה כבר נשמרה. בדקו ברשימה לפני שמנסים שוב.',
  unsureEdit: 'השרת לא ענה כמו שצריך — ייתכן שהשינוי כבר נשמר. רעננו ובדקו לפני שמנסים שוב.',
};

// ── Rows to transactions ──────────────────────────────────────────────────

/** A month-screen row's `attrs` (`edit_attrs` in `_month_payload`). */
export function txFromAttrs(attrs: [string, string][]): Tx {
  const get = (key: string) => attrs.find(([name]) => name === key)?.[1] ?? '';
  // The server writes these with Python's `str()`: nothing is "None"
  const text = (key: string) => (get(key) === 'None' ? '' : get(key));
  return {
    id: get('id'), amount: get('amount'), type: get('type') as Kind,
    categoryId: text('category-id'), projectCategoryId: text('project-category-id'),
    description: text('description'), date: get('date'), userId: text('user-id'),
    isRecurring: get('is-recurring') === 'true',
    recurringFrequency: text('recurring-frequency'), recurringEndDate: text('recurring-end-date'),
    recurringParentId: text('recurring-parent-id'), projectId: text('project-id'),
    installments: text('installments'), installmentNo: text('installment-no'),
  };
}

/** A home-screen row's `data` (`recent` in `_home_payload`). */
export function txFromHome(data: Record<string, unknown>): Tx {
  const text = (key: string) => {
    const value = data[key];
    return value === null || value === undefined ? '' : String(value);
  };
  return {
    id: text('id'), amount: text('amount'), type: text('type') as Kind,
    categoryId: text('category_id'), projectCategoryId: text('project_category_id'),
    description: text('description'), date: text('date'), userId: text('user_id'),
    isRecurring: text('is_recurring') === 'true',
    recurringFrequency: text('recurring_frequency'), recurringEndDate: text('recurring_end_date'),
    recurringParentId: text('recurring_parent_id'), projectId: text('project_id'),
    installments: text('installments'), installmentNo: text('installment_no'),
  };
}

/** `GET /api/recurring/<id>` sends the series in this shape, with nulls for what is empty. */
export function txFromSeries(data: Record<string, unknown>): Tx {
  const text = (key: string) => {
    const value = data[key];
    return value === null || value === undefined ? '' : String(value);
  };
  return {
    id: text('id'), amount: text('amount'), type: text('type') as Kind,
    categoryId: text('categoryId'), projectCategoryId: text('projectCategoryId'),
    description: text('description'), date: text('date'), userId: text('userId'),
    isRecurring: data.isRecurring === true,
    recurringFrequency: text('recurringFrequency'), recurringEndDate: text('recurringEndDate'),
    recurringParentId: text('recurringParentId'), projectId: text('projectId'),
    installments: text('installments'), installmentNo: text('installmentNo'),
  };
}

/** `{no, total}` when the transaction is one payment of an installment purchase. */
export function installmentOf(tx: Pick<Tx, 'installments' | 'installmentNo'>): { no: number; total: number } | null {
  const no = parseInt(tx.installmentNo, 10);
  const total = parseInt(tx.installments, 10);
  return no > 0 && total > 0 ? { no, total } : null;
}

/** The series a charge belongs to: its parent, or itself when it is the series' first transaction. */
export function templateIdOf(tx: Tx): string {
  return tx.recurringParentId || (tx.isRecurring ? tx.id : '');
}

// ── Amounts ───────────────────────────────────────────────────────────────

/** The site's `sfMoney`: "1,234", and agorot only when there are any. */
export function money(value: number | string, withCents = false): string {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  const cents = withCents || amount !== Math.round(amount);
  const [whole, frac] = Math.abs(amount).toFixed(cents ? 2 : 0).split('.');
  return (amount < 0 ? '-' : '') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? '.' + frac : '');
}

/** The site's `sfCount`: "עסקה אחת נמחקה" / "3 עסקאות נמחקו". */
export function count(n: number, one: string, many: string): string {
  const whole = Math.trunc(Number(n)) || 0;
  return whole === 1 ? one : `${whole} ${many}`;
}

/**
 * The amount field as it is typed: digits and one period, two digits after
 * it at most, no leading zeros, and thousands separators ("48,000").
 */
export function formatAmountInput(raw: string): string {
  let clean = raw.replace(/[^\d.]/g, '');
  const dot = clean.indexOf('.');
  if (dot !== -1) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  const [whole, dec] = clean.split('.') as [string, string | undefined];
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return grouped + (dec !== undefined ? '.' + dec : '');
}

/** What the amount field holds, as a number; `NaN` when it holds none. */
export function amountValue(text: string): number {
  return parseFloat(text.replace(/,/g, ''));
}

/** "87.0" from the server is shown as "87"; "86.5" as "86.50". */
export function plainAmount(value: string | number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return n % 1 ? n.toFixed(2) : String(n);
}

// ── Dates ─────────────────────────────────────────────────────────────────

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Today on this phone, moved by whole days. */
export function dayIso(offsetDays = 0, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  return isoDate(d);
}

export function isIso(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parts(iso: string): { year: number; month: number; day: number } {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)) };
}

/** "5.12" */
export function shortDay(iso: string): string {
  const { month, day } = parts(iso);
  return `${day}.${month}`;
}

/** "30.6.2027" */
export function numericDate(iso: string): string {
  const { year, month, day } = parts(iso);
  return `${day}.${month}.${year}`;
}

/** "יום שבת, 5 בדצמבר 2026": the date of a transaction being edited. */
export function longDate(iso: string): string {
  const { year, month, day } = parts(iso);
  const weekday = new Date(year, month - 1, day).getDay();
  return `${WEEKDAYS[weekday]}, ${day} ב${MONTHS[month - 1]} ${year}`;
}

/** `היום` / `אתמול` / `05.12`, as the duplicate question says it. */
export function dayWord(iso: string, now: Date = new Date()): string {
  if (iso === dayIso(0, now)) return 'היום';
  if (iso === dayIso(-1, now)) return 'אתמול';
  return iso.slice(8, 10) + '.' + iso.slice(5, 7);
}

/**
 * The date a new transaction starts on: today, or the same day inside the
 * month on screen (the 31st in a shorter month is its last day).
 */
export function defaultDate(shown: { year: number; month: number } | null, now: Date = new Date()): string {
  if (!shown) return dayIso(0, now);
  const lastDay = new Date(shown.year, shown.month, 0).getDate();
  const day = Math.min(now.getDate(), lastDay);
  return `${shown.year}-${String(shown.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The last day of the current month. */
export function monthEndIso(now: Date = new Date()): string {
  return isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
}

// ── The form ──────────────────────────────────────────────────────────────

export function emptyForm(type: Kind, date: string): Form {
  return {
    type, amount: '', categoryId: '', projectCategoryId: '', description: '', date, owner: 'shared',
    recurring: false, frequency: FREQUENCIES[0].value, endDate: '', receiptPath: '', projectId: '',
    installments: false, installmentCount: '',
  };
}

/** The form an edit opens on. */
export function formFromTx(tx: Tx): Form {
  return {
    type: tx.type,
    amount: formatAmountInput(plainAmount(tx.amount)),
    categoryId: tx.projectId ? '' : tx.categoryId,
    projectCategoryId: tx.projectId ? tx.projectCategoryId : '',
    description: tx.description,
    date: tx.date,
    owner: tx.userId || 'shared',
    recurring: tx.isRecurring,
    frequency: tx.isRecurring ? tx.recurringFrequency || 'monthly_1' : FREQUENCIES[0].value,
    endDate: tx.isRecurring ? tx.recurringEndDate : '',
    receiptPath: '',
    projectId: tx.projectId,
    installments: false,
    installmentCount: '',
  };
}

/**
 * What "nothing changed" compares (the site's `formSnapshot`). The order of
 * the fields matters: `seriesScope` reads them by place.
 */
export function snapshot(form: Form): (string | number | boolean)[] {
  return [
    amountValue(form.amount) || 0, form.type, form.categoryId, form.projectCategoryId,
    form.description.trim(), form.date, form.owner, form.recurring,
    form.recurring ? form.frequency : '', form.recurring ? form.endDate : '',
    form.receiptPath, form.projectId,
  ];
}

export function sameSnapshot(a: (string | number | boolean)[], b: (string | number | boolean)[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** The projects a transaction of this type can be put in. */
export function projectsFor(projects: Project[], type: Kind, keepId = ''): Project[] {
  const key = { expense: 'track_expense', income: 'track_income', savings: 'track_savings' }[type] as keyof Project;
  // A finished project, or one that stopped tracking the type, isn't offered
  // for a new transaction; a transaction already in it stays in it
  return projects.filter((p) => (p[key] && !p.archived) || (keepId !== '' && p.id === keepId));
}

/** The words of the project row above the categories: "ללא", then the projects offered. */
export function projectChoices(offered: Project[]): { key: string; label: string }[] {
  return [{ key: '', label: 'ללא' }, ...offered.map((p) => ({ key: p.id, label: p.name }))];
}

/** The type a new transaction in this project opens on: the first one the project tracks. */
export function projectFirstType(project: Project): Kind {
  return project.track_expense ? 'expense' : project.track_income ? 'income' : 'savings';
}

/**
 * The category a list opens on (the site's `renderCategoryGrid`): the one
 * asked for when it is in the list; otherwise, for a household list, the one
 * used last for this type on this phone, and for income with no history,
 * "משכורת". Otherwise none: saving then asks for one.
 */
export function defaultCategory(
  cats: Category[], type: Kind, wanted: string, last: string | null, isProject: boolean,
): string {
  if (wanted && cats.some((c) => c.id === wanted)) return wanted;
  if (wanted) return '';
  if (!isProject && last && cats.some((c) => c.id === last)) return last;
  if (type === 'income') {
    const salary = cats.find((c) => c.name && c.name.indexOf('משכורת') !== -1);
    if (salary) return salary.id;
  }
  return '';
}

/** Earlier descriptions that fit what is being typed: three at most, from two characters on. */
export function descriptionMatches(past: string[], typed: string): string[] {
  const needle = typed.trim().toLowerCase();
  if (needle.length < 2) return [];
  return past.filter((text) => {
    const low = text.toLowerCase();
    if (low === needle) return false; // already typed in full
    return low.split(/\s+/).some((word) => word.startsWith(needle)) || low.startsWith(needle);
  }).slice(0, 3);
}

/** A whole number of payments between 2 and 60, or `null`. */
export function installmentCount(text: string): number | null {
  const n = parseInt(text, 10);
  return n >= 2 && n <= 60 ? n : null;
}

/**
 * "₪400 בחודש · עד ספטמבר 2027", before the server splits the price the same
 * way (`db.installment_plan`).
 */
export function installmentHint(amount: number, countText: string, startIso: string, now: Date = new Date()): string {
  const n = installmentCount(countText);
  if (!n || !amount) return n ? '' : 'בין 2 ל-60 תשלומים';
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / n);
  const first = cents - base * (n - 1);
  if (base <= 0) return 'הסכום קטן מדי לחלוקה';
  const start = isIso(startIso) ? parts(startIso) : { year: now.getFullYear(), month: now.getMonth() + 1 };
  const end = new Date(start.year, start.month - 1 + n - 1, 1);
  const say = (c: number) => '₪' + money(c / 100);
  return (first !== base ? say(first) + ' ואז ' : '') + say(base) + ' בחודש · עד '
    + MONTHS[end.getMonth()] + ' ' + end.getFullYear();
}

/** "תשלום 3 מתוך 12 · נשארו ₪3,600" on a payment being edited. */
export function installmentLine(inst: { no: number; total: number }, left?: number): string {
  let line = `תשלום ${inst.no} מתוך ${inst.total}`;
  if (typeof left === 'number') line += left > 0 ? ' · נשארו ₪' + money(left) : ' · התשלום האחרון';
  return line;
}

// ── Saving ────────────────────────────────────────────────────────────────

export type Payload = {
  amount: number;
  type: Kind;
  category_id: string | null;
  project_category_id: string | null;
  description: string;
  date: string;
  owner: string | null;
  is_recurring: boolean;
  recurring_frequency: string | null;
  recurring_end_date: string | null;
  receipt_path: string | null;
  project_id: string | null;
  installments?: number;
};

/** What the form refuses before anything is sent, or `null`. */
export function formError(form: Form, editing: boolean): string | null {
  const amount = amountValue(form.amount);
  if (!amount || amount <= 0 || !Number.isFinite(amount)) return TEXT.badAmount;
  if (!(form.projectId ? form.projectCategoryId : form.categoryId)) return TEXT.noCategory;
  if (!editing && form.installments && form.type === 'expense' && !installmentCount(form.installmentCount)) {
    return TEXT.badInstallments;
  }
  return null;
}

/**
 * What is sent to the server. `original` is the transaction being edited,
 * when one is.
 */
export function buildPayload(form: Form, attribution: Frame['attribution'], original: Tx | null): Payload {
  const payload: Payload = {
    amount: amountValue(form.amount),
    type: form.type,
    category_id: form.projectId ? null : form.categoryId || null,
    project_category_id: form.projectId ? form.projectCategoryId || null : null,
    description: form.description.trim(),
    date: form.date,
    // Hidden or shown, the choice is sent: without it the server would put a
    // shared transaction under whoever is signed in
    owner: attribution[form.type] ? form.owner || null : null,
    is_recurring: form.recurring,
    recurring_frequency: form.recurring ? form.frequency : null,
    recurring_end_date: form.recurring ? form.endDate || null : null,
    receipt_path: form.type === 'expense' ? form.receiptPath || null : null,
    project_id: form.projectId || null,
  };
  // A payment keeps its series as it is: its recurring switch is hidden, and
  // "off" must not end the series
  if (original && installmentOf(original)) {
    payload.is_recurring = original.isRecurring;
    payload.recurring_frequency = original.isRecurring ? original.recurringFrequency || null : null;
    payload.recurring_end_date = original.isRecurring ? original.recurringEndDate || null : null;
  }
  if (!original && form.installments && form.type === 'expense') {
    const n = installmentCount(form.installmentCount);
    if (n) {
      payload.installments = n;
      // The server makes it a recurring transaction with an end
      payload.is_recurring = false;
      payload.recurring_frequency = null;
      payload.recurring_end_date = null;
    }
  }
  return payload;
}

/** Two sends of the same new transaction are checked for a duplicate once. */
export function precheckKey(p: Payload): string {
  return [p.amount, p.type, p.category_id, p.project_category_id, p.date].join('|');
}

/**
 * What saving an edit of a series' charge should ask: `ask`, a scope already
 * known, or `''` for an ordinary save (the site's `seriesScope`).
 *
 * Asked only when what changed belongs to the charge (amount, type, category,
 * description, whose, project) and the charge is this month's or later. A
 * past month is history and changes alone; the series' own first transaction
 * still has to be told "alone", or the change would run on into every month
 * after it.
 */
export function seriesScope(
  original: Tx, before: (string | number | boolean)[], now: (string | number | boolean)[],
  mode: { series: boolean }, today: Date = new Date(),
): '' | 'ask' | 'one' {
  if (mode.series || installmentOf(original)) return '';
  const isTemplate = original.isRecurring;
  if (!isTemplate && !original.recurringParentId) return '';
  const differs = (fields: number[]) => fields.some((i) => before[i] !== now[i]);
  if (!differs([0, 1, 2, 3, 4, 6, 11])) return ''; // only the date or the receipt: this row
  if (differs([7, 8, 9])) return '';               // the series' own definition: an edit of the series
  if (isTemplate && differs([5])) return '';       // its start date: a correction of the series
  const thisMonth = isoDate(today).slice(0, 7);
  if (original.date.slice(0, 7) < thisMonth) return isTemplate ? 'one' : '';
  return 'ask';
}

/** The address a save is sent to, with what it was asked to do. */
export function saveQuery(options: { series: boolean; scope: string; confirmed: boolean }): string {
  const query = [
    options.series ? 'from_now=1' : '', options.scope ? 'scope=' + options.scope : '',
    options.confirmed ? 'confirm=1' : '',
  ].filter(Boolean).join('&');
  return query ? '?' + query : '';
}

/** A saved row as the server returns it; only what "undo" compares. */
export type SavedRow = {
  id: string;
  amount: number | string;
  type: string;
  date: string;
  description?: string | null;
  category_id?: string | null;
  project_category_id?: string | null;
  user_id?: string | null;
};

/**
 * "Undo" after an edit: the values to put back, and what the row must still
 * look like for that to be safe (`if_match`).
 */
export function undoBody(before: Tx, after: SavedRow) {
  return {
    amount: parseFloat(before.amount), type: before.type,
    category_id: before.projectId ? null : before.categoryId || null,
    project_category_id: before.projectId ? before.projectCategoryId || null : null,
    description: before.description || '', date: before.date,
    owner: before.userId || 'shared',
    is_recurring: before.isRecurring,
    recurring_frequency: before.isRecurring ? before.recurringFrequency || null : null,
    recurring_end_date: before.isRecurring ? before.recurringEndDate || null : null,
    project_id: before.projectId || null,
    if_match: {
      amount: after.amount, type: after.type, date: after.date,
      description: after.description || '', category_id: after.category_id || null,
      project_category_id: after.project_category_id || null, user_id: after.user_id || null,
    },
  };
}

/** A deleted transaction, sent again; its receipt's file is already gone. */
export function restoreBody(tx: Tx) {
  return {
    amount: parseFloat(tx.amount), type: tx.type,
    category_id: tx.categoryId || null, project_category_id: tx.projectCategoryId || null,
    // "shared" said in so many words: with no owner at all the server makes
    // the transaction the signed-in person's, and a shared one would come back as theirs
    description: tx.description || '', date: tx.date, owner: tx.userId || 'shared',
    is_recurring: tx.isRecurring,
    recurring_frequency: tx.isRecurring ? tx.recurringFrequency : null,
    recurring_end_date: tx.isRecurring ? tx.recurringEndDate : null,
    receipt_path: null, project_id: tx.projectId || null,
  };
}

/** The message after a save, and whether "undo" belongs beside it. */
export function savedMessage(
  answer: { budget_note?: string; series_error?: string; series_from?: string },
  how: { isNew: boolean; series: boolean },
): { text: string; error: boolean; undo: boolean } {
  if (answer.series_from) {
    const d = answer.series_from;
    return {
      text: `העסקה הקבועה עודכנה — מ-${d.slice(8, 10)}.${d.slice(5, 7)} והלאה. החודשים הקודמים לא השתנו`,
      error: false, undo: false,
    };
  }
  if (answer.series_error) return { text: answer.series_error, error: true, undo: false };
  if (how.isNew && answer.budget_note) return { text: 'העסקה נוספה. ' + answer.budget_note, error: false, undo: true };
  return {
    text: how.series ? 'העסקה הקבועה עודכנה' : how.isNew ? 'העסקה נוספה' : 'העסקה עודכנה',
    error: false, undo: true,
  };
}

// ── Questions ─────────────────────────────────────────────────────────────

export type Duplicate = { amount: number; date: string; description?: string | null; by?: string | null; time?: string | null };
export type Unusual = { min: number; max: number };

export function duplicateQuestion(d: Duplicate, categoryName: string, now: Date = new Date()) {
  return {
    title: 'נראה שהעסקה הזאת כבר קיימת',
    message: categoryName + ' · ₪' + money(d.amount) + ' · ' + dayWord(d.date, now)
      + (d.description ? ' · ' + d.description : '')
      + (d.by ? '\nהוזנה ע״י ' + d.by + (d.time ? ' ב-' + d.time : '') : ''),
    yes: 'להוסיף בכל זאת',
    no: 'ביטול',
  };
}

export function unusualQuestion(u: Unusual, amount: number, type: Kind, categoryName: string) {
  return {
    title: '₪' + money(amount) + ' על ' + categoryName + '?',
    message: 'בדרך כלל אתם ' + (type === 'savings' ? 'מפרישים' : 'מוציאים')
      + ' שם בין ₪' + money(u.min) + ' ל-₪' + money(u.max),
    yes: 'כן, זה נכון',
    no: 'לתקן',
  };
}

export function scopeQuestion(original: Tx) {
  const month = MONTHS[Number(original.date.slice(5, 7)) - 1];
  return {
    title: 'לשנות גם את החודשים הבאים?',
    message: `זו עסקה קבועה. אפשר לשנות רק את ${month}, או גם את החודשים שאחריו. מה שכבר נרשם לפני כן לא ישתנה.`,
    one: 'רק את ' + month,
    following: 'גם את החודשים הבאים',
  };
}

export function retroQuestion(answer: { will_create: number; error: string }) {
  return { title: `ליצור ${answer.will_create} עסקאות אחורה?`, message: answer.error, yes: 'כן, ליצור' };
}

export const DELETE_QUESTION = {
  title: 'למחוק את העסקה?',
  message: 'הפעולה תסיר את העסקה מכל הדוחות והגרפים.',
  yes: 'מחיקת העסקה',
};

export const STOP_SERIES_QUESTION = {
  title: 'להסיר את העסקה הקבועה?',
  message: 'מופעים חדשים יפסיקו להיווצר. כל מה שכבר נרשם — כולל העסקה הראשונה — יישאר בהיסטוריה.',
  yes: 'הסרה',
};

/**
 * Deleting a charge of a series: one question, with "only this one" first and
 * the button that deletes more saying exactly what it deletes. `later` counts
 * the charges from this one on, this one included. `all` is absent on the
 * last payment, where there is nothing after it.
 */
export function seriesDeleteQuestion(tx: Tx, later: number): { title: string; message: string; one: string; all?: string } {
  const inst = installmentOf(tx);
  if (inst) {
    // Counted from the payment numbers, not from `later`: the payments ahead
    // aren't recorded yet, and stopping the series means they never will be
    const left = inst.total - inst.no + 1;
    if (left === 1) {
      return {
        title: 'למחוק את התשלום האחרון?', message: `זה תשלום ${inst.no} מתוך ${inst.total}.`,
        one: 'מחיקת התשלום',
      };
    }
    return {
      title: 'זו עסקה בתשלומים',
      message: `זה תשלום ${inst.no} מתוך ${inst.total}. `
        + (inst.no === 1 ? 'מחיקת כל התשלומים מוחקת את העסקה כולה.'
          : inst.no === 2 ? 'תשלום 1 יישאר בכל מקרה.'
            : `תשלומים 1 עד ${inst.no - 1} יישארו בכל מקרה.`),
      one: 'רק את התשלום הזה',
      all: `מחיקת ${left} תשלומים (${inst.no} עד ${inst.total})`,
    };
  }
  const after = later - 1;
  return {
    title: 'זו עסקה קבועה',
    message: 'אפשר למחוק רק את זו, או למחוק אותה'
      + (after === 1 ? ' ואת זו שנרשמה אחריה' : after > 1 ? ` ואת ${after} שנרשמו אחריה` : '')
      + ' ולעצור את העסקה הקבועה. מה שנרשם לפני כן יישאר.',
    one: 'רק את זו',
    all: later > 1 ? `מחיקת ${later} ועצירת העסקה הקבועה` : 'מחיקה ועצירת העסקה הקבועה',
  };
}

/** The message after a charge of a series was deleted. `deleted` is the server's count. */
export function seriesDeletedMessage(tx: Tx, mode: 'one' | 'later', deleted: number): string {
  const inst = installmentOf(tx);
  if (inst) {
    return mode === 'one'
      ? 'התשלום נמחק. שאר התשלומים נשארו'
      : count(inst.total - inst.no + 1, 'תשלום אחד נמחק', 'תשלומים נמחקו') + ', והעסקה בתשלומים נעצרה';
  }
  return mode === 'one'
    ? 'העסקה נמחקה. שאר החודשים של העסקה הקבועה נשארו'
    : count(deleted, 'עסקה אחת נמחקה', 'עסקאות נמחקו') + ', והעסקה הקבועה נעצרה';
}

/** "This month is the last time", on this month's charge of a series. */
export function lastTimeQuestion(label: string, now: Date = new Date()) {
  const month = MONTHS[now.getMonth()];
  const next = MONTHS[(now.getMonth() + 1) % 12];
  return {
    title: 'החודש זו הפעם האחרונה?',
    message: (label ? label + ': ' : '') + `העסקה של ${month} תישאר, ומ${next} העסקה הקבועה תיעצר.`,
    yes: 'כן, לעצור אחרי ' + month,
    done: 'העסקה הקבועה תיעצר אחרי ' + month,
  };
}

/** Whether "this month is the last time" says something true about this charge. */
export function canStopAfterThisMonth(tx: Tx, mode: { series: boolean }, now: Date = new Date()): boolean {
  return Boolean(templateIdOf(tx)) && !mode.series && !installmentOf(tx)
    && tx.date.slice(0, 7) === isoDate(now).slice(0, 7);
}

/**
 * On the series itself: whether "this month is the last time" may fill the
 * last date. Only for a series that has started and is charged at least once
 * a month; every two months or once a year, this month may have no charge.
 */
export function canFillLastTime(form: Form, now: Date = new Date()): boolean {
  const monthly = ['monthly_same', 'monthly_1', 'monthly_15', 'weekly', 'biweekly'].includes(form.frequency);
  return form.recurring && monthly && isIso(form.date) && form.date <= monthEndIso(now);
}

/**
 * A charge that has not happened yet, in a month ahead (the site's
 * `projected.js`): skip this one date, or open the series itself.
 */
export function projectedQuestion(label: string, date: string) {
  const month = MONTHS[Number(date.slice(5, 7)) - 1];
  return {
    title: label,
    message: `עסקה קבועה שצפויה ב-${Number(date.slice(8, 10))} ב${month}.`,
    skip: 'דילוג על ' + month,
    edit: 'עריכת העסקה הקבועה',
    skipped: `דילגנו על ${label} ב${month}`,
  };
}

/** How long a message stays: longer when it is long, longest when it can be undone. */
export function toastMs(text: string, withAction: boolean): number {
  if (withAction) return 6000;
  return text.length > 40 ? 4500 : 2600;
}

// ── A scanned receipt ─────────────────────────────────────────────────────

/** What `POST /api/receipts/scan` answers. */
export type Scan = {
  amount?: number | string | null;
  merchant?: string | null;
  date?: string | null;
  category_id?: string | null;
  receipt_path?: string | null;
};

export const SCAN_TEXT = {
  button: 'סריקת קבלה',
  scanning: 'סורק…',
  done: '✓ סריקה הושלמה',
  reading: 'מפענח נתונים…',
  tag: 'מהקבלה',
  filled: 'הנתונים פוענחו מהקבלה — בדקו את מה שמסומן',
  failed: 'לא הצלחנו לקרוא את הקבלה — נסו שוב או הזינו ידנית',
  byHand: 'אפשר גם להזין ידנית.',
  view: 'צפייה בקבלה',
  viewFailed: 'לא הצלחנו להציג את הקבלה — נסו שוב',
  frame: 'סורק קבלה…',
  camera: 'צילום קבלה',
  library: 'בחירה מהתמונות',
  noCamera: 'לא הצלחנו לפתוח את המצלמה — אפשר לבחור תמונה קיימת',
  noPhoto: 'לא הצלחנו לפתוח את התמונה — נסו תמונה אחרת',
  denied: {
    title: 'אין גישה למצלמה',
    message: 'כדי לצלם קבלה צריך לאפשר לאפליקציה להשתמש במצלמה, בהגדרות המכשיר. אפשר גם לבחור תמונה קיימת.',
    yes: 'פתיחת ההגדרות',
  },
};

/**
 * What to say when a scan failed. The server words its own refusals ("הגעתם
 * למכסת הסריקות החודשית…"); an answer that is not the server's own says
 * nothing of use, and with no answer at all typing by hand is the way on.
 */
export function scanFailure(e: { kind: string; message: string; data: unknown } | null): string {
  if (!e) return SCAN_TEXT.failed;
  if (e.kind === 'network') return `${e.message} ${SCAN_TEXT.byHand}`;
  return e.data ? e.message : SCAN_TEXT.failed;
}

/** The fields a scan filled: each stays marked until it is changed by hand. */
export type FromReceipt = { amount: boolean; description: boolean; date: boolean };
export const NOT_FROM_RECEIPT: FromReceipt = { amount: false, description: false, date: false };

/**
 * What a scan writes into the form (the site's `receiptInput` handler): the
 * amount always, the shop's name and the date when it read them, and the
 * category only when it is one of those the grid is showing.
 */
export function scanFill(scan: Scan, shown: Category[], inProject: boolean): { patch: Partial<Form>; marked: FromReceipt } {
  const patch: Partial<Form> = {
    amount: formatAmountInput(plainAmount(scan.amount ?? '')),
    receiptPath: scan.receipt_path || '',
  };
  if (scan.merchant) patch.description = scan.merchant.slice(0, 80);
  if (scan.date && isIso(scan.date)) patch.date = scan.date;
  const cat = scan.category_id;
  if (cat && shown.some((c) => c.id === cat)) {
    Object.assign(patch, inProject ? { projectCategoryId: cat, categoryId: '' } : { categoryId: cat, projectCategoryId: '' });
  }
  return { patch, marked: { amount: true, description: Boolean(patch.description), date: Boolean(patch.date) } };
}

/** A field changed by hand is no longer "from the receipt". */
export function unmark(marked: FromReceipt, patch: Partial<Form>): FromReceipt {
  const next = {
    amount: marked.amount && !('amount' in patch),
    description: marked.description && !('description' in patch),
    date: marked.date && !('date' in patch),
  };
  return next.amount === marked.amount && next.description === marked.description && next.date === marked.date ? marked : next;
}

/**
 * How a photo is made smaller before it is sent: its long side comes down to
 * `max` and the other follows. `null`: small enough as it is.
 */
export function shrinkTo(width: number, height: number, max = 1200): { width: number } | { height: number } | null {
  if (!(width > max || height > max)) return null;
  return width >= height ? { width: max } : { height: max };
}
