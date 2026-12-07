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
import { Keyboard, Linking, Platform, ScrollView, TextInput } from 'react-native';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { done, refused, removed, tick } from '../lib/haptics';
import { lastCategory, loadPrefs, rememberCategory } from '../lib/prefs';
import { forgetPhoto, pickReceipt, receiptForm, type PickedReceipt } from '../lib/receipt';
import {
  buildPayload, dayIso, defaultCategory, defaultDate, DELETE_QUESTION, duplicateQuestion, emptyForm, formError,
  formFromTx, FREQUENCIES, lastTimeQuestion, NOT_FROM_RECEIPT, precheckKey, projectedQuestion, projectFirstType,
  projectsFor, restoreBody, retroQuestion, sameSnapshot, savedMessage, saveQuery, SCAN_TEXT, scanFailure, scanFill,
  scopeQuestion, seriesDeletedMessage, seriesDeleteQuestion, seriesScope, snapshot, STOP_SERIES_QUESTION,
  templateIdOf, TEXT, txFromSeries, undoBody, unmark, unusualQuestion,
  type Category, type Duplicate, type Form, type Frame, type FromReceipt, type Kind, type SavedRow, type Scan,
  type Tx, type Unusual,
} from '../lib/tx';
import { Calendar } from '../ui/Calendar';
import { useOverlays } from '../ui/overlays';
import { ReceiptViewer, type ReceiptState } from '../ui/ReceiptViewer';
import { categoriesOf, TxSheet, type Busy, type Field, type Opened, type Scanning } from './TxSheet';

const FRAME = '/api/frame';
const DESCRIPTIONS = '/api/descriptions';
/** A new transaction closed half-filled comes back as it was, for this long. */
const DRAFT_MS = 30 * 60_000;
const NO_SCAN: Scanning = { step: '', photo: '' };
// iOS shows one window at a time: the question has to be gone before the
// camera or the photos can come up over the screen
const AFTER_QUESTION_MS = Platform.OS === 'ios' ? 450 : 0;

const projectCatsPathOf = (form: Form) =>
  form.projectId ? `/api/projects/${encodeURIComponent(form.projectId)}/categories?type=${form.type}` : '';

type YearMonth = { year: number; month: number };

type TxContext = {
  /** A new transaction: of this type, or straight into this project. */
  openAdd(preset?: { type?: Kind; projectId?: string }): void;
  /** `receipt`: the row says a receipt is attached to it. */
  openEdit(tx: Tx, options?: { receipt?: boolean }): void;
  /** Deleting a transaction straight from its row: the same questions and the same "ביטול" as in its window. */
  remove(tx: Tx, options?: { receipt?: boolean }): void;
  /** The recurring transaction itself: a change applies from this month on. */
  openSeries(templateId: string): void;
  /** A charge that has not happened yet: skip it, or open its series. */
  openProjected(charge: { templateId: string; date: string; label: string }): void;
  /** The receipt attached to a transaction, on a screen of its own. */
  openReceipt(txId: string): void;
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
  const [scan, setScan] = useState<Scanning>(NO_SCAN);
  const [marked, setMarked] = useState<FromReceipt>(NOT_FROM_RECEIPT);
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);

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
  // A scan takes a few seconds, and the form can be closed and another opened
  // meanwhile. `scanSeq` goes up on every scan and on every close and opening:
  // an answer whose number is no longer the current one touches no form.
  const scanSeq = useRef(0);
  const choosing = useRef(false);
  // The receipt a save has taken: closing the window while it is being saved
  // does not delete it
  const claimed = useRef<string | null>(null);
  const receiptSeq = useRef(0);
  const receiptOf = useRef('');

  /**
   * A photo that was uploaded for a scan and not saved with a transaction. The
   * server deletes only what no transaction points at, and a failure here is
   * nobody's concern: at worst a file is left.
   */
  const discard = useCallback((path: string | null | undefined) => {
    if (!path || path === claimed.current) return;
    api.post('/api/receipts/discard', { path }).catch(() => {});
  }, [api]);

  const loadFrame = useCallback(
    (force = false) => screens.load<Frame>(FRAME, async () => {
      const got = await api.get<Frame>(FRAME);
      // A message the server kept for whatever is shown next (`sf_notice`): it
      // is handed over once, with the lists, and said once
      if (got?.notice) overlays.toast(got.notice);
      return got;
    }, force),
    [api, overlays],
  );

  /** The lists the window is built from: what is held, brought up to date behind. */
  const frameNow = useCallback(async () => {
    const held = screens.peek<Frame>(FRAME);
    if (!held) return loadFrame();
    if (!screens.isFresh(FRAME)) loadFrame().catch(() => {});
    return held;
  }, [loadFrame]);

  /**
   * The lists for adding into a project: the held ones when they have it
   * open, else asked again first. A project reopened or made a moment ago is
   * not in what was held, and the window would open without it.
   */
  const frameWith = useCallback(async (projectId: string) => {
    const held = screens.peek<Frame>(FRAME);
    if (held?.lists.projects.some((p) => p.id === projectId && !p.archived)) return frameNow();
    return loadFrame(true);
  }, [frameNow, loadFrame]);

  useEffect(() => {
    if (status === 'signed-in') {
      // Before the first tap on +, so the window opens at once
      loadPrefs();
      loadFrame().catch(() => {});
      return;
    }
    // Nobody is signed in: nothing of the last form stays
    seq.current++;
    scanSeq.current++;
    receiptSeq.current++;
    draftAt.current = 0;
    setVisible(false);
    setOpened(null);
    setCalendar(null);
    setScan(NO_SCAN);
    setMarked(NOT_FROM_RECEIPT);
    setReceipt(null);
  }, [status, loadFrame]);

  const show = useCallback((next: Opened, nextForm: Form) => {
    picked.current = {};
    prechecked.current = null;
    places.current = {};
    // A scan still on its way is no longer any form's, and a receipt scanned
    // into the form this one replaces was not saved
    scanSeq.current++;
    discard(live.current.form.receiptPath);
    setScan(NO_SCAN);
    setMarked(NOT_FROM_RECEIPT);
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
  }, [api, discard]);

  const close = useCallback((keepDraft = false) => {
    Keyboard.dismiss();
    draftAt.current = keepDraft ? Date.now() : 0;
    // A scanned receipt is not kept, not even with a draft: its photo is
    // deleted on every close, unless a save has taken it
    scanSeq.current++;
    const scanned = live.current.form.receiptPath;
    if (scanned) {
      discard(scanned);
      setForm((held) => (held.receiptPath === scanned ? { ...held, receiptPath: '' } : held));
    }
    setScan(NO_SCAN);
    setMarked(NOT_FROM_RECEIPT);
    setVisible(false);
    setCalendar(null);
    setError('');
    setTyping('');
  }, [discard]);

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
    (preset?.projectId ? frameWith(preset.projectId) : frameNow()).then(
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
  }, [frameNow, frameWith, overlays, show]);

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

  const closeReceipt = useCallback(() => {
    receiptSeq.current++;
    setReceipt(null);
  }, []);

  /** A receipt's address lasts a few minutes, so it is asked for on every opening. */
  const openReceipt = useCallback<TxContext['openReceipt']>((txId) => {
    if (!txId) return;
    const mine = ++receiptSeq.current;
    receiptOf.current = txId;
    Keyboard.dismiss();
    setReceipt({ kind: 'loading' });
    api.get<{ url?: string } | null>(`/api/transactions/${encodeURIComponent(txId)}/receipt`).then(
      (got) => {
        if (mine !== receiptSeq.current) return;
        setReceipt(got?.url ? { kind: 'ready', url: got.url } : { kind: 'error', message: SCAN_TEXT.viewFailed });
      },
      (e) => {
        if (mine !== receiptSeq.current) return;
        // The session ended: the sign-in screen is already on its way
        if (e instanceof ApiError && e.kind === 'signed-out') {
          setReceipt(null);
          return;
        }
        // The server's own sentence, or that there is no connection; anything else says nothing of use
        const own = e instanceof ApiError && (e.kind === 'network' || e.data !== null);
        setReceipt({ kind: 'error', message: own ? e.message : SCAN_TEXT.viewFailed });
      },
    );
  }, [api]);

  // The deleting below reads what the window holds this moment: reached through a ref, the context stays the same
  const removeNow = useRef(remove);
  removeNow.current = remove;
  const removeDirect = useCallback<TxContext['remove']>((tx, options) => {
    void removeNow.current({ tx, receipt: Boolean(options?.receipt) });
  }, []);

  const value = useMemo<TxContext>(
    () => ({
      openAdd, openEdit, remove: removeDirect, openSeries, openProjected, openReceipt,
      showingMonth(month) {
        shownMonth.current = month;
      },
    }),
    [openAdd, openEdit, removeDirect, openSeries, openProjected, openReceipt],
  );

  // ── The lists behind the form ──

  const frame = screens.peek<Frame>(FRAME);
  const projectCatsPath = projectCatsPathOf(form);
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
    // What is changed by hand is no longer "from the receipt"
    setMarked((held) => unmark(held, patch));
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

  /**
   * A project chosen in the row above the categories (Matan, 7.12): the grid
   * right under it becomes the project's, so there is nowhere to scroll to.
   */
  const chooseProject = (id: string) => {
    if (!frame || !opened || id === form.projectId) return;
    const cats = frame.lists.categories.filter((c) => c.type === form.type);
    change({
      projectId: id, projectCategoryId: '',
      categoryId: id ? '' : defaultCategory(cats, form.type, '', lastCategory(form.type), false),
    });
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
    // From here the receipt is this save's: closing the window does not delete
    // it. Every failure below lets go of it again.
    claimed.current = payload.receipt_path || null;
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
          claimed.current = null;
          if (!replaced()) setBusy('');
          return;
        }
        answer = await send(true);
      }
      // An answer that isn't JSON: the request arrived, and what became of it isn't known
      if (!answer) throw new ApiError(MESSAGES.server, 0, 'server', null);
    } catch (e) {
      claimed.current = null;
      // The session ended: the sign-in screen is already on its way
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      // The request reached the server and the answer wasn't its own: the save
      // may have been written before it fell over, and "try again" would make a copy
      const unsure = e instanceof ApiError && e.kind !== 'network' && e.data === null;
      const reason = unsure ? (original ? TEXT.unsureEdit : TEXT.unsureAdd) : said(e);
      refused();
      if (replaced() || !live.current.visible) {
        // Another form is open, or none: say which transaction wasn't saved.
        // Its receipt will not be saved any more.
        discard(payload.receipt_path);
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
    claimed.current = null;
    screens.invalidate();
    overlays.toast(note.text, { error: note.error, action: undo ? { label: 'ביטול', run: undo } : undefined });
  }

  // ── Deleting ──

  const gone = () => {
    screens.invalidate();
    overlays.toast('העסקה כבר נמחקה');
  };

  /**
   * Deleting the transaction of the open window, or `direct`: one deleted
   * straight from its row, with no window open.
   */
  async function remove(direct?: { tx: Tx; receipt: boolean }) {
    const on = direct ? null : live.current.opened;
    if (!direct && (!on?.original || busy || working)) return;
    const tx = direct ? direct.tx : on!.original!;
    const hasReceipt = direct ? direct.receipt : on!.hasReceipt;
    /** The window this began in closes, unless another has opened since. */
    const shut = () => {
      if (on && seq.current === on.seq) close();
    };
    const address = `/api/transactions/${encodeURIComponent(tx.id)}`;

    // The series itself: stopped, not deleted. Its first transaction is real
    // money already recorded, and stays.
    if (on?.series) {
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
      if (on) close();
    } else if (on) {
      setWorking(true);
    }

    try {
      await api.delete(address);
    } catch (e) {
      if (on) setWorking(false);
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
        shut();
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
      shut();
      if (e instanceof ApiError && e.status === 404) gone();
      else overlays.toast(said(e), { error: true });
      return;
    }

    removed();
    if (on) setWorking(false);
    shut();
    screens.invalidate();
    // The receipt's picture is deleted with the transaction: "undo" brings
    // back the transaction alone, and says so before, not after
    overlays.toast(hasReceipt ? 'העסקה נמחקה. הקבלה המצורפת נמחקה איתה ולא תחזור' : 'העסקה נמחקה', {
      action: {
        label: 'ביטול',
        run: () => {
          api.post('/api/transactions', restoreBody(tx)).then(
            () => {
              screens.invalidate();
              overlays.toast(hasReceipt ? 'העסקה שוחזרה — בלי הקבלה' : 'העסקה שוחזרה');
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
    scanSeq.current++;
    setScan(NO_SCAN);
    setMarked(NOT_FROM_RECEIPT);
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

  // ── A receipt: scanned into a new expense, shown on a saved one ──

  async function scanReceipt() {
    const on = live.current.opened;
    if (!on || on.original || live.current.form.type !== 'expense') return;
    if (choosing.current || scan.step === 'scanning' || busy || working) return;
    const left = () => seq.current !== on.seq || !live.current.visible;

    choosing.current = true;
    let photo: PickedReceipt = null;
    try {
      Keyboard.dismiss();
      const source = await overlays.choose<'camera' | 'library'>({
        title: SCAN_TEXT.button,
        choices: [{ key: 'camera', label: SCAN_TEXT.camera, primary: true }, { key: 'library', label: SCAN_TEXT.library }],
      });
      if (!source || left()) return;
      await new Promise((resolve) => setTimeout(resolve, AFTER_QUESTION_MS));
      try {
        photo = await pickReceipt(source);
      } catch {
        // A phone with no camera (a simulator), or a photo that cannot be read
        overlays.toast(source === 'camera' ? SCAN_TEXT.noCamera : SCAN_TEXT.noPhoto, { error: true });
        return;
      }
    } finally {
      choosing.current = false;
    }
    if (photo === 'denied') {
      if (await overlays.confirm(SCAN_TEXT.denied)) Linking.openSettings().catch(() => {});
      return;
    }
    if (!photo || left()) return;

    // The form is not held back meanwhile: it can be filled in by hand while the server reads
    const mine = ++scanSeq.current;
    setError('');
    setScan({ step: 'scanning', photo: photo.uri });
    scroll.current?.scrollTo({ y: 0, animated: true });

    let got: Scan | null;
    try {
      got = await api.upload<Scan | null>('/api/receipts/scan', receiptForm(photo.uri));
    } catch (e) {
      forgetPhoto(photo.uri);
      if (mine !== scanSeq.current) return;
      setScan(NO_SCAN);
      // The session ended: the sign-in screen is already on its way
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      refused();
      setError(scanFailure(e instanceof ApiError ? e : null));
      return;
    }
    forgetPhoto(photo.uri);
    // The form was closed or replaced while the receipt was read: it is not
    // touched, and the photo that was uploaded for it is deleted
    if (mine !== scanSeq.current) {
      discard(got?.receipt_path);
      return;
    }
    const lists = screens.peek<Frame>(FRAME);
    if (!got || !lists) {
      setScan(NO_SCAN);
      setError(SCAN_TEXT.failed);
      return;
    }
    // Into the form as it is now, not as it was when the photo was taken
    const now = live.current.form;
    const catsPath = projectCatsPathOf(now);
    const shown = categoriesOf(lists, now, null, catsPath ? screens.peek<Category[]>(catsPath) : undefined).cats;
    const { patch, marked: filled } = scanFill(got, shown, Boolean(now.projectId));
    // A second scan in the same form: the first receipt will not be saved
    if (now.receiptPath && now.receiptPath !== patch.receiptPath) discard(now.receiptPath);
    setForm((held) => ({ ...held, ...patch }));
    setMarked(filled);
    setScan({ step: 'done', photo: '' });
    tick();
    overlays.toast(SCAN_TEXT.filled);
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
          switchType={switchType} chooseProject={chooseProject} pickFrequency={pickFrequency}
          loadProjectCats={loadProjectCats} clearDraft={() => { draftAt.current = 0; openAdd(); }}
          openSeries={openSeries} stopAfterThisMonth={stopAfterThisMonth} duplicate={duplicate} remove={() => remove()}
          submit={submit} dismiss={dismiss}
          scan={scan} marked={marked} scanReceipt={scanReceipt}
          viewReceipt={() => openReceipt(live.current.opened?.original?.id ?? '')}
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
      <ReceiptViewer
        state={receipt} failedText={SCAN_TEXT.viewFailed} onClose={closeReceipt}
        onRetry={() => openReceipt(receiptOf.current)}
      />
    </Context.Provider>
  );
}
