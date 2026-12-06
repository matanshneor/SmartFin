/**
 * Editing a project (the site's `project_edit_view.html` and
 * `project-edit.js`): every change is recorded on the phone and marked, and
 * sent only on "שמירת השינויים"; "ביטול" really cancels.
 *
 * On save the order is fixed, as on the site: the details, the ownership, new
 * categories, renames, deletions. New ones come before deletions, so the
 * transactions of a deleted category can move to one added in the same edit.
 * A failed step stops the rest; what was saved leaves the list of changes,
 * and a second save goes on from there. Nothing here draws or calls.
 */
import { formatAmountInput, type Kind as TxType } from './tx.ts';
import type { ProjectForm, ProjectKind } from './projects.ts';

/** What `/api/screens/project/<id>/edit` answers. */
export type EditView = {
  id: string;
  name: string;
  detail_href: string;
  kind: ProjectKind;
  /** The project has transactions: its kind cannot change. */
  kind_locked: boolean;
  fields: {
    icon: string; name: string; description: string; budget: string;
    track_expense: boolean; track_income: boolean; track_savings: boolean;
  };
  ownership: {
    personal: boolean; label: string; hint: string;
    /** The one button this project has, or none (not its creator). */
    button: 'share' | 'unshare' | null;
    /** "2 עסקאות נרשמו כאן על ידי דניאל", or empty. */
    others_note: string;
  };
  tabs: { type: TxType; label: string }[];
  delete: { hint: string; warning: string };
};

/** A row of `GET /api/projects/<id>/categories`. */
export type CategoryRow = { id: string; type: TxType; name: string; icon: string | null };

/** What `GET …/categories/<id>/usage` answers. */
export type CategoryUsage = { count: number; alternatives: { id: string; name: string; icon: string }[]; blocked: string | null };

/**
 * A category as the edit holds it. `deleted.target`: where its transactions
 * move on save (`null` with none). A new one has a temporary id until saved.
 */
export type EditCat = {
  id: string; type: TxType; name: string; icon: string;
  origName: string; origIcon: string; isNew: boolean;
  deleted: { target: string | null } | null;
};

export type Ownership = 'share' | 'unshare' | null;

export const EDIT_TEXT = {
  title: 'עריכת פרויקט',
  back: 'חזרה לפרויקט',
  details: 'פרטי הפרויקט',
  hint: {
    expense: 'כמה תכננתם להוציא. בעמוד הפרויקט יופיע פס שמראה כמה מהסכום כבר נוצל — בלי לחסום כלום.',
    savings: 'לאיזה סכום אתם חוסכים. בעמוד הפרויקט יופיע פס שמתמלא ככל שהחיסכון גדל.',
  },
  kindLocked: 'אי אפשר להחליף בין הוצאות לחיסכון אחרי שיש בפרויקט עסקאות.',
  ownership: 'בעלות',
  share: 'הפיכה למשותף',
  unshare: 'החזרה לפרויקט אישי',
  undoOwnership: 'ביטול השינוי',
  pendingShare: 'הפרויקט יהפוך למשותף בשמירה',
  pendingUnshare: 'הפרויקט יחזור להיות אישי בשמירה',
  shareTitle: 'להפוך את הפרויקט למשותף?',
  shareMessage: 'כל בני המשפחה יראו את הפרויקט, וההוצאות/הכנסות שכבר נרשמו בו יהפכו לשיוך משותף. תמיד אפשר להחזיר אותו להיות אישי. השינוי ייכנס לתוקף בשמירה.',
  unshareTitle: 'להחזיר את הפרויקט להיות אישי?',
  categories: 'קטגוריות הפרויקט',
  loading: 'טוען…',
  newCatPlaceholder: 'שם קטגוריה חדשה',
  add: 'הוספה',
  editCat: 'עריכת הקטגוריה',
  deleteCat: 'מחיקת הקטגוריה',
  catName: 'שם קטגוריה',
  ok: 'אישור',
  cancel: 'ביטול',
  noCatName: 'נא להזין שם קטגוריה',
  catTaken: 'כבר יש קטגוריה בשם הזה',
  tagNew: 'חדשה',
  tagRenamed: 'שונתה',
  tagDeleted: 'תימחק בשמירה',
  moveAndDelete: 'העברה ומחיקה',
  noTransactions: 'אין בה עסקאות.',
  deleteFailed: 'המחיקה נכשלה — נסו שוב',
  save: 'שמירת השינויים',
  saving: 'שומר…',
  saveFailed: 'השמירה נכשלה — נסו שוב',
  editingOpen: 'יש קטגוריה בעריכה — אשרו או בטלו אותה קודם',
  saved: 'הפרויקט עודכן',
  leaveTitle: 'לצאת בלי לשמור?',
  leaveMessage: 'השינויים שעשיתם בעמוד הזה לא יישמרו.',
  leaveYes: 'יציאה בלי שמירה',
  leaveNo: 'המשך עריכה',
  deleteProject: 'מחיקת הפרויקט',
  deleted: 'הפרויקט נמחק',
} as const;

const TYPE_NOUN: Record<TxType, string> = { expense: 'הוצאות', income: 'הכנסות', savings: 'חיסכון' };

/** The form filled with the project as it is ("12000" shown as "12,000"). */
export function editForm(view: Pick<EditView, 'fields' | 'kind' | 'ownership'>): ProjectForm {
  const f = view.fields;
  return {
    kind: view.kind,
    icon: { value: f.icon, by: null },
    name: f.name,
    description: f.description,
    budget: formatAmountInput(f.budget),
    personal: view.ownership.personal,
  };
}

/** Whether the details differ from what the form opened with. */
export const formChanged = (form: ProjectForm, initial: ProjectForm) =>
  form.kind !== initial.kind || form.icon.value !== initial.icon.value || form.name !== initial.name
  || form.description !== initial.description || form.budget !== initial.budget;

/** What the project was opened with: its kind and what it tracks. */
export type Tracked = Pick<EditView, 'kind'> & Pick<EditView['fields'], 'track_expense' | 'track_income' | 'track_savings'>;

/**
 * What `PUT /api/projects/<id>` is sent: the details, and what it tracks. As
 * on the site, what it tracks stays as it was (an expense project may track
 * expenses only) unless its kind was changed here, which sets them anew.
 */
export function editBody(form: ProjectForm, was: Tracked) {
  const budget = form.budget.replace(/,/g, '').trim();
  const same = form.kind === was.kind;
  return {
    name: form.name.trim(),
    icon: form.icon.value.trim(),
    description: form.description.trim(),
    budget_target: budget ? parseFloat(budget) : null,
    track_expense: same ? was.track_expense : form.kind === 'expense',
    track_income: same ? was.track_income : form.kind === 'expense',
    track_savings: same ? was.track_savings : form.kind === 'savings',
  };
}

/** What a view says the project was opened with. */
export const trackedOf = (view: Pick<EditView, 'kind' | 'fields'>): Tracked => ({
  kind: view.kind, track_expense: view.fields.track_expense, track_income: view.fields.track_income, track_savings: view.fields.track_savings,
});

/** The unshare question's message: what the others recorded is said before, not found after. */
export function unshareMessage(othersNote: string): string {
  return (othersNote
    ? `${othersNote}. אחרי ההחזרה הפרויקט יהיה גלוי רק למי שיצר אותו — גם את העסקאות האלה, והן יסומנו "הוזנה ע״י".`
    : 'מעכשיו הפרויקט גלוי רק למי שיצר אותו. עסקאות שכבר נרשמו כמשותפות יישארו כך.')
    + ' השינוי ייכנס לתוקף בשמירה.';
}

// ── The project's categories ──────────────────────────────────────────────

export function catsFrom(rows: CategoryRow[]): EditCat[] {
  return rows.map((r) => {
    const icon = r.icon || '📦';
    return { id: r.id, type: r.type, name: r.name, icon, origName: r.name, origIcon: icon, isNew: false, deleted: null };
  });
}

/** A new one keeps its original name in step with its name, so it is never "renamed". */
export const isRenamed = (c: EditCat) => c.name !== c.origName || c.icon !== c.origIcon;
export const catsChanged = (cats: EditCat[]) => cats.some((c) => c.isNew || c.deleted !== null || isRenamed(c));

/** The categories of a kind that will still be there after the save. */
export const live = (cats: EditCat[], type: TxType) => cats.filter((c) => c.type === type && !c.deleted);

export const nameTaken = (cats: EditCat[], name: string, type: TxType, exceptId?: string) =>
  live(cats, type).some((c) => c.id !== exceptId && c.name === name);

/** How many categories the heading counts: of the kinds tracked, not marked for deletion. */
export const catCount = (cats: EditCat[], tracked: TxType[]) => cats.filter((c) => tracked.includes(c.type) && !c.deleted).length;

/** A new category, or why not. `seq` makes its temporary id. */
export function addCat(cats: EditCat[], type: TxType, icon: string, name: string, seq: number): { cats: EditCat[] } | { error: string } {
  const n = name.trim();
  const i = icon.trim() || '🏷';
  if (!n) return { error: EDIT_TEXT.noCatName };
  if (nameTaken(cats, n, type)) return { error: EDIT_TEXT.catTaken };
  return { cats: [...cats, { id: `new-${seq}`, type, name: n, icon: i, origName: n, origIcon: i, isNew: true, deleted: null }] };
}

/** A category renamed or re-iconed in its row, or why not; `null` with no name (nothing happens). */
export function renameCat(cats: EditCat[], id: string, icon: string, name: string): { cats: EditCat[] } | { error: string } | null {
  const n = name.trim();
  if (!n) return null;
  const c = cats.find((x) => x.id === id);
  if (!c) return null;
  if (nameTaken(cats, n, c.type, id)) return { error: EDIT_TEXT.catTaken };
  const i = icon.trim() || '📦';
  return { cats: cats.map((x) => (x.id !== id ? x : { ...x, name: n, icon: i, ...(x.isNew ? { origName: n, origIcon: i } : {}) })) };
}

/** The category whose transactions are meant to move to this one, if any: then this one stays. */
export const pendingTargetOf = (cats: EditCat[], id: string) => cats.find((c) => c.deleted?.target === id) ?? null;

/** The sentence when a category can't be deleted because another's transactions move to it. */
export const targetHeld = (source: EditCat) => `העסקאות של "${source.name}" עוברות לכאן. בטלו קודם את המחיקה שלה.`;

/**
 * The server's answer about a category to delete, corrected by what is not
 * saved yet: the targets without categories marked for deletion, with their
 * new names, and with the new ones added. With nowhere left to move to it is
 * blocked, as the last category of its kind is.
 */
export function deletionPlan(cats: EditCat[], c: EditCat, usage: CategoryUsage): CategoryUsage {
  const known = usage.alternatives ?? [];
  const alternatives = live(cats, c.type)
    .filter((x) => x.id !== c.id && (x.isNew || known.some((a) => a.id === x.id)))
    .map((x) => ({ id: x.id, name: x.name, icon: x.icon }));
  let blocked: string | null = null;
  if (!alternatives.length && (usage.blocked || known.length)) {
    blocked = usage.blocked
      || `זו קטגוריית ה${TYPE_NOUN[c.type]} האחרונה — בלעדיה אי אפשר לרשום עסקאות במחלקה הזאת. אפשר לשנות לה את השם במקום למחוק.`;
  }
  return { count: usage.count, alternatives, blocked };
}

/** The deletion question's sentence: how many transactions, and where they go. */
export function deletionMessage(count: number): string {
  if (!count) return EDIT_TEXT.noTransactions;
  return count === 1
    ? 'יש בקטגוריה הזו עסקה אחת. לאיזו קטגוריה להעביר אותה?'
    : `יש בקטגוריה הזו ${count} עסקאות. לאיזו קטגוריה להעביר אותן?`;
}

export const deletionTitle = (name: string) => `למחוק את "${name}"?`;

/** Marks a category for deletion; a new one simply leaves the list. */
export function markDeleted(cats: EditCat[], id: string, target: string | null): EditCat[] {
  const c = cats.find((x) => x.id === id);
  if (c?.isNew) return cats.filter((x) => x !== c);
  return cats.map((x) => (x.id === id ? { ...x, deleted: { target } } : x));
}

export const undoDeleted = (cats: EditCat[], id: string) => cats.map((x) => (x.id === id ? { ...x, deleted: null } : x));

/** What a row says beside its name: deleted (and where to), new, or renamed. */
export function catTag(cats: EditCat[], c: EditCat): string {
  if (c.deleted) {
    const dest = c.deleted.target ? cats.find((x) => x.id === c.deleted?.target) : null;
    return EDIT_TEXT.tagDeleted + (dest ? ` · העסקאות יעברו ל"${dest.name}"` : '');
  }
  if (c.isNew) return EDIT_TEXT.tagNew;
  return isRenamed(c) ? EDIT_TEXT.tagRenamed : '';
}

// ── Saving ────────────────────────────────────────────────────────────────

export type SaveStep =
  | { kind: 'details'; method: 'PUT'; path: string; body: ReturnType<typeof editBody> }
  | { kind: 'ownership'; method: 'PUT'; path: string }
  | { kind: 'add'; method: 'POST'; path: string; body: { name: string; icon: string; type: TxType }; cat: string }
  | { kind: 'rename'; method: 'PUT'; path: string; body: { name: string; icon: string }; cat: string }
  | { kind: 'delete'; method: 'DELETE'; path: string; cat: string };

/**
 * Every call a save makes, in order. The details are always sent, as on the
 * site. A new category is never marked for deletion (it leaves the list).
 */
export function saveSteps(projectId: string, form: ProjectForm, was: Tracked, ownership: Ownership, cats: EditCat[]): SaveStep[] {
  const base = `/api/projects/${encodeURIComponent(projectId)}`;
  const cat = (id: string) => `${base}/categories/${encodeURIComponent(id)}`;
  const steps: SaveStep[] = [{ kind: 'details', method: 'PUT', path: base, body: editBody(form, was) }];
  if (ownership) steps.push({ kind: 'ownership', method: 'PUT', path: `${base}/${ownership}` });
  for (const c of cats) {
    if (c.isNew) steps.push({ kind: 'add', method: 'POST', path: `${base}/categories`, body: { name: c.name, icon: c.icon, type: c.type }, cat: c.id });
  }
  for (const c of cats) {
    if (!c.deleted && isRenamed(c)) steps.push({ kind: 'rename', method: 'PUT', path: cat(c.id), body: { name: c.name, icon: c.icon }, cat: c.id });
  }
  for (const c of cats) {
    if (c.deleted) {
      const target = c.deleted.target;
      steps.push({ kind: 'delete', method: 'DELETE', path: cat(c.id) + (target ? `?move_to=${encodeURIComponent(target)}` : ''), cat: c.id });
    }
  }
  return steps;
}

/**
 * The categories after a step succeeded: a new one takes its real id (and a
 * deletion meant to move to it follows), a rename is no longer pending, a
 * deleted one leaves. So a failed save, tried again, sends only what is left.
 */
export function afterStep(cats: EditCat[], step: SaveStep, savedId?: string): EditCat[] {
  if (step.kind === 'add' && savedId) {
    return cats.map((x) => {
      if (x.id === step.cat) return { ...x, id: savedId, isNew: false, origName: x.name, origIcon: x.icon };
      if (x.deleted?.target === step.cat) return { ...x, deleted: { target: savedId } };
      return x;
    });
  }
  if (step.kind === 'rename') return cats.map((x) => (x.id === step.cat ? { ...x, origName: x.name, origIcon: x.icon } : x));
  if (step.kind === 'delete') return cats.filter((x) => x.id !== step.cat);
  return cats;
}

/** What shows after the project was deleted: how many transactions went with it. */
export const deletedToast = (wiped: number) =>
  !wiped ? EDIT_TEXT.deleted : `הפרויקט נמחק, ואיתו ${wiped === 1 ? 'עסקה אחת' : `${wiped} עסקאות`}`;
