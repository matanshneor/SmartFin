/**
 * The transaction window: adding, editing and deleting a transaction, from
 * anywhere in the app (`useTx()`).
 *
 * What it decides is the site's own (`frontend/static/js/transactions.js`),
 * kept as plain code in `lib/tx.ts`; this file is the window's state and its
 * conversation with the server, and `TxSheet.tsx` is how it is drawn.
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore,
  type ComponentRef, type ReactNode,
} from 'react';
import { Keyboard, ScrollView, TextInput } from 'react-native';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { done, refused, tick } from '../lib/haptics';
import { lastCategory, loadPrefs, rememberCategory } from '../lib/prefs';
import {
  buildPayload, dayIso, defaultCategory, defaultDate, DELETE_QUESTION, duplicateQuestion, emptyForm, formError,
  formFromTx, FREQUENCIES, lastTimeQuestion, precheckKey, projectedQuestion, projectFirstType, projectsFor,
  restoreBody, retroQuestion, sameSnapshot, savedMessage, saveQuery, scopeQuestion, seriesDeletedMessage,
  seriesDeleteQuestion, seriesScope, snapshot, STOP_SERIES_QUESTION, templateIdOf, TEXT, txFromSeries, undoBody,
  unusualQuestion,
  type Category, type Duplicate, type Form, type Frame, type Kind, type SavedRow, type Tx, type Unusual,
} from '../lib/tx';
import { Calendar } from '../ui/Calendar';
import { useOverlays } from '../ui/overlays';
import { categoriesOf, TxSheet, type Busy, type Field, type Opened } from './TxSheet';

const FRAME = '/api/frame';
const DESCRIPTIONS = '/api/descriptions';
/** A new transaction closed half-filled comes back as it was, for this long. */
const DRAFT_MS = 30 * 60_000;

type YearMonth = { year: number; month: number };

type TxContext = {
  /** A new transaction: of this type, or straight into this project. */
  openAdd(preset?: { type?: Kind; projectId?: string }): void;
  /** `receipt`: the row says a receipt is attached to it. */
  openEdit(tx: Tx, options?: { receipt?: boolean }): void;
  /** The recurring transaction itself: a change applies from this month on. */
  openSeries(templateId: string): void;
  /** A charge that has not happened yet: skip it, or open its series. */
  openProjected(charge: { templateId: string; date: string; label: string }): void;
  /** The month a screen is showing: a new transaction starts inside it. `null` when it leaves. */
  showingMonth(month: YearMonth | null): void;
};

const Context = createContext<TxContext | null>(null);

export function useTx(): TxContext {
  const value = useContext(Context);
  if (!value) throw new Error('useTx outside TxProvider');
  return value;
}

const said = (e: unknown) => (e instanceof ApiError ? e.message : MESSAGES.server);

export function TxProvider({ children }: { children: ReactNode }) {
  const { api, status } = useAuth();
  const overlays = useOverlays();
  // The lists come through the screens' cache: drawn again when they arrive
  useSyncExternalStore(screens.subscribe, screens.revision, screens.revision);

  const [opened, setOpened] = useState<Opened | null>(null);
  const [form, setForm] = useState<Form>(() => emptyForm('expense', dayIso()));
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState<Busy>('');
  const [error, setError] = useState('');
  const [meta, setMeta] = useState<{ text: string; left?: number } | null>(null);
  const [calendar, setCalendar] = useState<'date' | 'end' | null>(null);
  const [typing, setTyping] = useState<Field>('');
  const [working, setWorking] = useState(false);

  const seq = useRef(0);
  // What a step that waited for the server, or for an answer, finds when it comes back
  const live = useRef({ visible, opened, form });
  live.current = { visible, opened, form };
  const draftAt = useRef(0);
  const picked = useRef<Partial<Record<Kind, string>>>({});
  const prechecked = useRef<string | null>(null);
  const shownMonth = useRef<YearMonth | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const amountInput = useRef<ComponentRef<typeof TextInput>>(null);
  const countInput = useRef<ComponentRef<typeof TextInput>>(null);
  const places = useRef<Record<string, number>>({});

  const loadFrame = useCallback(
    () => screens.load<Frame>(FRAME, async () => {
      const got = await api.get<Frame>(FRAME);
      // A message the server kept for whatever is shown next (`sf_notice`): it
      // is handed over once, with the lists, and said once
      if (got?.notice) overlays.toast(got.notice);
      return got;
    }),
    [api, overlays],
  );

  /** The lists the window is built from: what is held, brought up to date behind. */
  const frameNow = useCallback(async () => {
    const held = screens.peek<Frame>(FRAME);
    if (!held) return loadFrame();
    if (!screens.isFresh(FRAME)) loadFrame().catch(() => {});
    return held;
  }, [loadFrame]);

  useEffect(() => {
    if (status === 'signed-in') {
      // Before the first tap on +, so the window opens at once
      loadPrefs();
      loadFrame().catch(() => {});
      return;
    }
    // Nobody is signed in: nothing of the last form stays
    seq.current++;
    draftAt.current = 0;
    setVisible(false);
    setOpened(null);
    setCalendar(null);
  }, [status, loadFrame]);

  const show = useCallback((next: Opened, nextForm: Form) => {
    picked.current = {};
    prechecked.current = null;
    places.current = {};
    setOpened(next);
    setForm(nextForm);
    setError('');
    setBusy('');
    setWorking(false);
    setMeta(null);
    setTyping('');
    setCalendar(null);
    setVisible(true);
    scroll.current?.scrollTo({ y: 0, animated: false });
    screens.load(DESCRIPTIONS, () => api.get(DESCRIPTIONS)).catch(() => {});
  }, [api]);

  const close = useCallback((keepDraft = false) => {
    Keyboard.dismiss();
    draftAt.current = keepDraft ? Date.now() : 0;
    setVisible(false);
    setCalendar(null);
    setError('');
    setTyping('');
  }, []);

  /** The ✕, the backdrop, the pull down: a new transaction half-filled is kept for the next +. */
  const dismiss = useCallback(() => {
    const { opened: on, form: held } = live.current;
    close(Boolean(on && !on.original && (held.amount.trim() !== '' || held.description.trim() !== '')));
  }, [close]);

  const openAdd = useCallback<TxContext['openAdd']>((preset) => {
    const { opened: on, form: held } = live.current;
    if (
      draftAt.current && Date.now() - draftAt.current < DRAFT_MS && on && !on.original
      && !preset?.projectId && (!preset?.type || preset.type === held.type)
    ) {
      draftAt.current = 0;
      setOpened({ ...on, restored: true });
      setVisible(true);
      return;
    }
    draftAt.current = 0;
    const mine = ++seq.current;
    frameNow().then(
      (frame) => {
        if (mine !== seq.current) return; // a transaction was tapped meanwhile: it decides
        const project = preset?.projectId
          ? frame.lists.projects.find((p) => p.id === preset.projectId && !p.archived)
          : undefined;
        const type = preset?.type ?? (project ? projectFirstType(project) : 'expense');
        const fresh = emptyForm(type, defaultDate(shownMonth.current));
        if (project && projectsFor(frame.lists.projects, type).some((p) => p.id === project.id)) {
          fresh.projectId = project.id;
        } else {
          const cats = frame.lists.categories.filter((c) => c.type === type);
          fresh.categoryId = defaultCategory(cats, type, '', lastCategory(type), false);
        }
        show({ seq: mine, original: null, series: false, hasReceipt: false, before: null, restored: false }, fresh);
      },
      (e) => {
        if (mine === seq.current) overlays.toast(said(e), { error: true });
      },
    );
  }, [frameNow, overlays, show]);

  const edit = useCallback((tx: Tx, options: { receipt?: boolean; series?: boolean }) => {
    draftAt.current = 0;
    const mine = ++seq.current;
    frameNow().then(
      () => {
        if (mine !== seq.current) return; // the last tap decides
        const filled = formFromTx(tx);
        show({
          seq: mine, original: tx, series: Boolean(options.series), hasReceipt: Boolean(options.receipt),
          before: snapshot(filled), restored: false,
        }, filled);
        // "הוזנה ע״י אור · אתמול 18:32": a line of information; without it the window works as usual
        api.get<{ text?: string; installment_left?: number }>(`/api/transactions/${encodeURIComponent(tx.id)}/meta`).then(
          (got) => {
            if (mine === seq.current && got) setMeta({ text: got.text ?? '', left: got.installment_left });
          },
          () => {},
        );
      },
      (e) => {
        if (mine === seq.current) overlays.toast(said(e), { error: true });
      },
    );
  }, [api, frameNow, overlays, show]);

  const openEdit = useCallback<TxContext['openEdit']>((tx, options) => edit(tx, { receipt: options?.receipt }), [edit]);

  const openSeries = useCallback<TxContext['openSeries']>((templateId) => {
    if (!templateId) return;
    api.get<{ active?: boolean; transaction?: Record<string, unknown> }>(`/api/recurring/${encodeURIComponent(templateId)}`).then(
      (got) => {
        if (!got?.transaction) {
          overlays.toast('לא הצלחנו לטעון את העסקה הקבועה — נסו שוב', { error: true });
          return;
        }
        // Last year's charges point at a series that an "update from now on"
        // already ended: editing it would change nothing going forward
        if (!got.active) {
          overlays.toast('העסקה הקבועה הזו כבר הסתיימה. הפעילות נמצאות בהגדרות ← עסקאות קבועות', { error: true });
          return;
        }
        edit(txFromSeries(got.transaction), { series: true });
      },
      (e) => overlays.toast(e instanceof ApiError && e.kind !== 'server' ? e.message : 'לא הצלחנו לטעון את העסקה הקבועה — נסו שוב', { error: true }),
    );
  }, [api, edit, overlays]);

  const openProjected = useCallback<TxContext['openProjected']>(async ({ templateId, date, label }) => {
    const q = projectedQuestion(label, date);
    const answer = await overlays.choose({
      title: q.title, message: q.message,
      choices: [{ key: 'skip', label: q.skip, primary: true }, { key: 'edit', label: q.edit }],
    });
    if (answer === 'edit') {
      openSeries(templateId);
      return;
    }
    if (answer !== 'skip') return;
    const send = (skip: boolean) =>
      api.put(`/api/recurring/${encodeURIComponent(templateId)}/skip`, { date, skip }).then(() => screens.invalidate());
    try {
      await send(true);
      overlays.toast(q.skipped, {
        action: { label: 'ביטול', run: () => send(false).catch((e) => overlays.toast(said(e), { error: true })) },
      });
    } catch (e) {
      overlays.toast(said(e), { error: true });
    }
  }, [api, openSeries, overlays]);

  const value = useMemo<TxContext>(
    () => ({
      openAdd, openEdit, openSeries, openProjected,
      showingMonth(month) {
        shownMonth.current = month;
      },
    }),
    [openAdd, openEdit, openSeries, openProjected],
  );

  // ── The lists behind the form ──

  const frame = screens.peek<Frame>(FRAME);
  const projectCatsPath = form.projectId
    ? `/api/projects/${encodeURIComponent(form.projectId)}/categories?type=${form.type}`
    : '';
  const projectCats = projectCatsPath ? screens.peek<Category[]>(projectCatsPath) : undefined;
  const [catsFailed, setCatsFailed] = useState('');

  const loadProjectCats = useCallback((path: string) => {
    setCatsFailed('');
    screens.load(path, () => api.get<Category[]>(path)).catch((e) => {
      if (!(e instanceof ApiError && e.kind === 'signed-out')) setCatsFailed(path);
    });
  }, [api]);

  useEffect(() => {
    if (visible && projectCatsPath) loadProjectCats(projectCatsPath);
  }, [visible, projectCatsPath, loadProjectCats]);

  // A new transaction in a project: the category its list opens on, once the list is here
  useEffect(() => {
    if (!projectCats || !opened || opened.original || !form.projectId || form.projectCategoryId) return;
    const id = defaultCategory(projectCats, form.type, '', null, true);
    if (id) setForm((held) => (held.projectId === form.projectId && held.type === form.type && !held.projectCategoryId ? { ...held, projectCategoryId: id } : held));
  }, [projectCats, opened, form.projectId, form.projectCategoryId, form.type]);

  // ── Changing the form ──

  const change = (patch: Partial<Form>) => {
    setError('');
    setForm((held) => ({ ...held, ...patch }));
  };

  const reveal = (...keys: string[]) => {
    const y = keys.reduce((sum, key) => sum + (places.current[key] ?? 0), 0);
    // After the keyboard is up and the sheet has taken its new height
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - 14), animated: true }), 320);
  };

  const switchType = (type: Kind) => {
    if (!frame || type === form.type) return;
    tick();
    picked.current[form.type] = form.categoryId;
    // A project that doesn't track the new type isn't kept
    const projectId = projectsFor(frame.lists.projects, type).some((p) => p.id === form.projectId) ? form.projectId : '';
    const cats = frame.lists.categories.filter((c) => c.type === type);
    change({
      type, projectId, projectCategoryId: '',
      categoryId: projectId ? '' : defaultCategory(cats, type, picked.current[type] ?? '', lastCategory(type), false),
      // "Whose" starts on "shared" for a type that asks it
      owner: frame.attribution[type] ? 'shared' : form.owner,
      // Installments are for an expense only
      installments: type === 'expense' ? form.installments : false,
    });
  };

  const pickProject = async () => {
    if (!frame || !opened) return;
    const offered = projectsFor(
      frame.lists.projects, form.type,
      opened.original && opened.original.type === form.type ? opened.original.projectId : '',
    );
    const id = await overlays.pick({
      title: 'שייך לפרויקט',
      options: [{ key: '', label: 'ללא' }, ...offered.map((p) => ({ key: p.id, label: p.name }))],
      selected: form.projectId,
    });
    if (id === null || id === form.projectId) return;
    const cats = frame.lists.categories.filter((c) => c.type === form.type);
    change({
      projectId: id, projectCategoryId: '',
      categoryId: id ? '' : defaultCategory(cats, form.type, '', lastCategory(form.type), false),
    });
    // The categories above just became the project's: bring them into sight
    scroll.current?.scrollTo({ y: Math.max(0, (places.current.category ?? 0) - 14), animated: true });
  };

  const pickFrequency = async () => {
    const key = await overlays.pick({
      title: 'תדירות', options: FREQUENCIES.map((f) => ({ key: f.value, label: f.label })), selected: form.frequency,
    });
    if (key) change({ frequency: key });
  };

  // ── Saving ──

  async function submit() {
    const on = live.current.opened;
    const sent = live.current.form;
    if (!on || !frame || busy || working) return;
    const original = on.original;
    const before = on.before;
    if (original && before && sameSnapshot(before, snapshot(sent))) return; // nothing changed: nothing to save
    const replaced = () => seq.current !== on.seq;

    setError('');
    const problem = formError(sent, Boolean(original));
    if (problem) {
      setError(problem);
      refused();
      if (problem === TEXT.badAmount) amountInput.current?.focus();
      if (problem === TEXT.badInstallments) countInput.current?.focus();
      return;
    }
    Keyboard.dismiss();

    // A charge of a recurring transaction: "only this month, or the following months too?"
    let scope = '';
    if (original && before) {
      const need = seriesScope(original, before, snapshot(sent), { series: on.series });
      if (need === 'ask') {
        const q = scopeQuestion(original);
        const answer = await overlays.choose({
          title: q.title, message: q.message,
          choices: [{ key: 'one', label: q.one, primary: true }, { key: 'following', label: q.following }],
        });
        if (!answer || replaced()) return; // changed their mind: the form stays open
        scope = answer;
      } else {
        scope = need;
      }
    }

    const payload = buildPayload(sent, frame.attribution, original);
    // Remembered for the next new transaction of this type
    if (!original && payload.category_id) rememberCategory(sent.type, payload.category_id);

    // Before a new transaction is saved: is it already there? is the amount unusual?
    // Questions, not blocks: a check that fails doesn't stop the save.
    if (!original && prechecked.current !== precheckKey(payload)) {
      setBusy('checking');
      let found: { duplicate?: Duplicate | null; unusual?: Unusual | null } = {};
      try {
        found = (await api.post<typeof found>('/api/transactions/precheck', payload)) ?? {};
      } catch {
        // No warning, then
      }
      if (replaced()) return;
      setBusy('');
      // Closed while it was being checked: they gave up
      if (!live.current.visible) return;
      const name = categoriesOf(frame, sent, original, projectCats).cats.find(
        (c) => c.id === (sent.projectId ? sent.projectCategoryId : sent.categoryId),
      )?.name ?? 'הקטגוריה';
      if (found.duplicate) {
        const ok = await overlays.confirm(duplicateQuestion(found.duplicate, name));
        if (!ok || replaced()) return;
      }
      if (found.unusual) {
        const ok = await overlays.confirm(unusualQuestion(found.unusual, payload.amount, payload.type, name));
        if (replaced()) return;
        if (!ok) {
          amountInput.current?.focus();
          return;
        }
      }
      prechecked.current = precheckKey(payload);
    }
    prechecked.current = null;

    setBusy('saving');
    const path = original ? `/api/transactions/${encodeURIComponent(original.id)}` : '/api/transactions';
    const send = (confirmed: boolean) => {
      const address = path + saveQuery({ series: on.series, scope, confirmed });
      type Answer = { transaction?: SavedRow; budget_note?: string; series_error?: string; series_from?: string } | null;
      return original ? api.put<Answer>(address, payload) : api.post<Answer>(address, payload);
    };

    let answer: Awaited<ReturnType<typeof send>>;
    try {
      try {
        answer = await send(false);
      } catch (e) {
        // A series that would record dozens of charges back is almost always
        // a slip in the date. The server says how many, and we ask.
        if (!(e instanceof ApiError && e.status === 409 && e.data?.needs_confirm)) throw e;
        const q = retroQuestion({ will_create: Number(e.data.will_create) || 0, error: e.message });
        const ok = await overlays.confirm({ title: q.title, message: q.message, yes: q.yes });
        if (!ok) {
          if (!replaced()) setBusy('');
          return;
        }
        answer = await send(true);
      }
      // An answer that isn't JSON: the request arrived, and what became of it isn't known
      if (!answer) throw new ApiError(MESSAGES.server, 0, 'server', null);
    } catch (e) {
      // The session ended: the sign-in screen is already on its way
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      // The request reached the server and the answer wasn't its own: the save
      // may have been written before it fell over, and "try again" would make a copy
      const unsure = e instanceof ApiError && e.kind !== 'network' && e.data === null;
      const reason = unsure ? (original ? TEXT.unsureEdit : TEXT.unsureAdd) : said(e);
      refused();
      if (replaced() || !live.current.visible) {
        // Another form is open, or none: say which transaction wasn't saved
        const label = '₪' + payload.amount + (payload.description ? ` (${payload.description})` : '');
        overlays.toast(`העסקה של ${label} לא נשמרה — ${reason}`, { error: true });
        if (!replaced()) setBusy('');
        return;
      }
      setBusy('');
      setError(reason);
      return;
    }

    const isNew = !original;
    if (isNew) done();
    const note = savedMessage(answer, { isNew, series: on.series });
    const row = answer.transaction;
    let undo: (() => void) | undefined;
    if (note.undo && row) {
      if (original) {
        undo = () => {
          api.put(path, undoBody(original, row)).then(
            () => {
              screens.invalidate();
              overlays.toast('השינוי בוטל');
            },
            (e) => overlays.toast(said(e), { error: true }),
          );
        };
      } else if (row.id && !payload.is_recurring && !payload.installments) {
        // A new single transaction can be taken back; one that starts a series cannot
        undo = () => {
          api.delete(`/api/transactions/${encodeURIComponent(row.id)}`).then(
            () => {
              screens.invalidate();
              overlays.toast('העסקה בוטלה');
            },
            (e) => overlays.toast(said(e), { error: true }),
          );
        };
      }
    }
    // If another form opened meanwhile, it is the person's, not this save's
    if (!replaced()) {
      setBusy('');
      close();
    }
    screens.invalidate();
    overlays.toast(note.text, { error: note.error, action: undo ? { label: 'ביטול', run: undo } : undefined });
  }

  // ── Deleting ──

  const gone = () => {
    screens.invalidate();
    overlays.toast('העסקה כבר נמחקה');
  };

  async function remove() {
    const on = live.current.opened;
    if (!on?.original || busy || working) return;
    const tx = on.original;
    const address = `/api/transactions/${encodeURIComponent(tx.id)}`;

    // The series itself: stopped, not deleted. Its first transaction is real
    // money already recorded, and stays.
    if (on.series) {
      const ok = await overlays.confirm({ ...STOP_SERIES_QUESTION, danger: true });
      if (!ok) return;
      close();
      api.delete(`/api/recurring/${encodeURIComponent(tx.id)}`).then(
        () => {
          screens.invalidate();
          overlays.toast('העסקה הקבועה הוסרה');
        },
        (e) => overlays.toast(e instanceof ApiError && e.kind === 'network' ? e.message : 'ההסרה נכשלה — נסו שוב', { error: true }),
      );
      return;
    }

    // A charge of a series is not asked "delete?" here: the server answers
    // that it is one, and then the real question is asked, once
    const inSeries = tx.isRecurring || Boolean(tx.recurringParentId);
    if (!inSeries) {
      const ok = await overlays.confirm({ ...DELETE_QUESTION, danger: true });
      if (!ok) return;
      close();
    } else {
      setWorking(true);
    }

    try {
      await api.delete(address);
    } catch (e) {
      setWorking(false);
      if (e instanceof ApiError && e.status === 409 && e.data?.needs_choice) {
        const later = Number(e.data.later) || 1;
        const q = seriesDeleteQuestion(tx, later);
        const mode = await overlays.choose<'one' | 'later'>({
          title: q.title, message: q.message,
          choices: q.all
            ? [{ key: 'one', label: q.one, primary: true }, { key: 'later', label: q.all, danger: true }]
            : [{ key: 'one', label: q.one, danger: true }],
        });
        if (!mode) return;
        if (seq.current === on.seq) close();
        // No "undo" here: bringing back one charge would bring back its skip
        // too, and a whole series is dozens of rows
        api.delete<{ deleted?: number }>(`${address}?mode=${mode}`).then(
          (d) => {
            screens.invalidate();
            overlays.toast(seriesDeletedMessage(tx, mode, d?.deleted || later));
          },
          (failure) => (failure instanceof ApiError && failure.status === 404 ? gone() : overlays.toast(said(failure), { error: true })),
        );
        return;
      }
      if (seq.current === on.seq) close();
      if (e instanceof ApiError && e.status === 404) gone();
      else overlays.toast(said(e), { error: true });
      return;
    }

    setWorking(false);
    if (seq.current === on.seq) close();
    screens.invalidate();
    // The receipt's picture is deleted with the transaction: "undo" brings
    // back the transaction alone, and says so before, not after
    overlays.toast(on.hasReceipt ? 'העסקה נמחקה. הקבלה המצורפת נמחקה איתה ולא תחזור' : 'העסקה נמחקה', {
      action: {
        label: 'ביטול',
        run: () => {
          api.post('/api/transactions', restoreBody(tx)).then(
            () => {
              screens.invalidate();
              overlays.toast(on.hasReceipt ? 'העסקה שוחזרה — בלי הקבלה' : 'העסקה שוחזרה');
            },
            (e) => overlays.toast(e instanceof ApiError && e.kind !== 'network' ? e.message : 'שחזור נכשל — נסו שוב', { error: true }),
          );
        },
      },
    });
  }

  /** "Add again": the open edit becomes a new transaction with the same values, today. */
  function duplicate() {
    const on = live.current.opened;
    if (!on?.original || !frame) return;
    const type = form.type;
    // Offered again as for any new transaction: a finished project isn't
    const projectId = projectsFor(frame.lists.projects, type).some((p) => p.id === form.projectId) ? form.projectId : '';
    setOpened({ seq: ++seq.current, original: null, series: false, hasReceipt: false, before: null, restored: false });
    setMeta(null);
    setError('');
    setForm({
      ...form, date: dayIso(), recurring: false, endDate: '', frequency: FREQUENCIES[0].value,
      projectId, projectCategoryId: projectId ? form.projectCategoryId : '', receiptPath: '',
    });
    prechecked.current = null;
    amountInput.current?.focus();
    overlays.toast('שכפול — עדכנו ושמרו');
  }

  /** "This month is the last time", on this month's charge: one question, and the series ends with it. */
  async function stopAfterThisMonth() {
    const on = live.current.opened;
    if (!on?.original || working) return;
    const q = lastTimeQuestion(on.original.description);
    const ok = await overlays.confirm({ title: q.title, message: q.message, yes: q.yes });
    if (!ok) return;
    setWorking(true);
    try {
      await api.put(`/api/recurring/${encodeURIComponent(templateIdOf(on.original))}/last-month`);
    } catch (e) {
      setWorking(false);
      overlays.toast(e instanceof ApiError && e.kind !== 'server' ? e.message : 'העצירה נכשלה — נסו שוב', { error: true });
      return;
    }
    setWorking(false);
    if (seq.current === on.seq) close();
    screens.invalidate();
    overlays.toast(q.done);
  }

  // ── Drawing ──

  return (
    <Context.Provider value={value}>
      {children}
      {opened && frame ? (
        <TxSheet
          visible={visible} opened={opened} form={form} frame={frame} meta={meta} error={error} busy={busy}
          working={working} typing={typing} projectCats={projectCats} projectCatsPath={projectCatsPath}
          catsFailed={catsFailed}
          descriptions={screens.peek<{ descriptions?: string[] }>(DESCRIPTIONS)?.descriptions ?? []}
          scroll={scroll} amountInput={amountInput} countInput={countInput} places={places}
          change={change} reveal={reveal} setTyping={setTyping} setCalendar={setCalendar}
          switchType={switchType} pickProject={pickProject} pickFrequency={pickFrequency}
          loadProjectCats={loadProjectCats} clearDraft={() => { draftAt.current = 0; openAdd(); }}
          openSeries={openSeries} stopAfterThisMonth={stopAfterThisMonth} duplicate={duplicate} remove={remove}
          submit={submit} dismiss={dismiss}
        />
      ) : null}
      <Calendar
        visible={calendar !== null}
        title={calendar === 'end' ? 'בחירת מועד אחרון' : 'בחירת תאריך'}
        value={calendar === 'end' ? form.endDate : form.date}
        opensOn={form.date}
        // The series' last date can't come before the transaction's own
        min={calendar === 'end' ? form.date : ''}
        optional={calendar === 'end'}
        onPick={(picked) => {
          change(calendar === 'end' ? { endDate: picked } : { date: picked });
          setCalendar(null);
        }}
        onClose={() => setCalendar(null)}
      />
    </Context.Provider>
  );
}
