/**
 * Editing a project (the site's `project_edit_view.html` and
 * `project-edit.js`): its details, its kind (locked once it has
 * transactions), family or personal, its own categories, and deleting it.
 *
 * Every change is held here and marked, and sent only on "שמירת השינויים";
 * leaving with changes asks first. The rules (what is sent, in which order,
 * what a row says) are in `lib/projectEdit.ts`; the sentences arrive ready
 * from `/api/screens/project/<id>/edit`. A project that is gone (404) says so
 * and goes back to the list.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { screens } from '../../lib/cache';
import { done, refused, removed, tick } from '../../lib/haptics';
import { iconForName, type IconField } from '../../lib/icons';
import {
  addCat, afterStep, catCount, catsChanged, catsFrom, catTag, deletedToast, deletionMessage, deletionPlan,
  deletionTitle, EDIT_TEXT, editForm, formChanged, markDeleted, pendingTargetOf, renameCat, saveSteps, targetHeld, trackedOf,
  undoDeleted, unshareMessage, type CategoryRow, type CategoryUsage, type EditCat, type EditView, type Ownership,
} from '../../lib/projectEdit';
import { NEW_TEXT, projectError, type ProjectForm, type ProjectKind } from '../../lib/projects';
import { formatAmountInput, type Kind } from '../../lib/tx';
import { useScreen } from '../../lib/useScreen';
import { font, useTheme, type Theme } from '../../theme';
import { IconInput, IconSheet } from '../../ui/IconPicker';
import { ErrorState, hebrewField, ScreenSkeleton } from '../../ui/kit';
import { useOverlays } from '../../ui/overlays';
import { T } from '../../ui/T';
import { Top } from '../../ui/Top';

/** Which icon field the picker is for. */
type IconTarget = 'project' | 'newCat' | 'editCat';

export default function EditProjectScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const overlays = useOverlays();
  const { api } = useAuth();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const path = `/api/screens/project/${encodeURIComponent(id)}/edit`;
  const { state, retry } = useScreen<EditView>(path);
  const view = state.kind === 'ready' ? state.data : null;

  // The form starts from the project as it was when the screen opened, once
  const [initial, setInitial] = useState<ProjectForm | null>(null);
  const [form, setForm] = useState<ProjectForm | null>(null);
  useEffect(() => {
    if (view && !initial) {
      const start = editForm(view);
      setInitial(start);
      setForm(start);
    }
  }, [view, initial]);

  const [ownership, setOwnership] = useState<Ownership>(null);
  const [cats, setCats] = useState<EditCat[] | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [tab, setTab] = useState<Kind | null>(null);
  const [newCat, setNewCat] = useState<{ icon: IconField; name: string }>({ icon: { value: '🏷', by: null }, name: '' });
  const [addError, setAddError] = useState('');
  const [editing, setEditing] = useState<{ id: string; icon: IconField; name: string; error: string } | null>(null);
  const [picking, setPicking] = useState<IconTarget | null>(null);
  const [typing, setTyping] = useState<IconTarget | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const seq = useRef(0);
  const asking = useRef(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const editRow = useRef<ComponentRef<typeof View>>(null);

  // A row opened for editing takes the keyboard: bring it up above it
  useEffect(() => {
    if (!editing?.id) return;
    const timer = setTimeout(() => {
      if (!editRow.current || !content.current) return;
      editRow.current.measureLayout(content.current, (_x, y) => scroller.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }));
    }, 350);
    return () => clearTimeout(timer);
  }, [editing?.id]);

  // The deletion warning opens at the very bottom: show it with its buttons
  useEffect(() => {
    if (!deleteOpen) return;
    const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(timer);
  }, [deleteOpen]);

  // The project's own categories, as the site loads them beside the form
  const loadCats = useCallback(async () => {
    try {
      const rows = await api.get<CategoryRow[]>(`/api/projects/${encodeURIComponent(id)}/categories`);
      setCats(catsFrom(rows));
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, EDIT_TEXT.saveFailed), { error: true });
    }
  }, [api, id, overlays]);
  useEffect(() => {
    if (view && cats === null) {
      setTab((held) => held ?? view.tabs[0]?.type ?? null);
      loadCats();
    }
    // Once the view is in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const dirty = Boolean(form && initial && (formChanged(form, initial) || ownership || (cats && catsChanged(cats))));
  const leaving = useRef(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/project/[id]', params: { id } }));
  const leave = useCallback(async () => {
    if (dirty && !leaving.current) {
      const ok = await overlays.confirm({
        title: EDIT_TEXT.leaveTitle, message: EDIT_TEXT.leaveMessage, yes: EDIT_TEXT.leaveYes, no: EDIT_TEXT.leaveNo,
      });
      if (!ok) return;
    }
    leaving.current = true;
    back();
    // `back` reads only the router and the id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, overlays]);

  // Android's back button asks too
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => sub.remove();
  }, [leave]);

  // Gone: to the list, with the server's sentence
  const gone = state.kind === 'error' && state.status === 404;
  useEffect(() => {
    if (!gone) return;
    overlays.toast(state.message);
    screens.invalidate();
    router.replace('/projects');
    // Once, when the answer says so
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  const set = (patch: Partial<ProjectForm>) => setForm((held) => (held ? { ...held, ...patch } : held));

  // ── Ownership: recorded now, sent on save ──
  const toggleOwnership = async () => {
    if (!view) return;
    tick();
    if (ownership) {
      setOwnership(null);
      return;
    }
    const share = view.ownership.button === 'share';
    const ok = await overlays.confirm(share
      ? { title: EDIT_TEXT.shareTitle, message: EDIT_TEXT.shareMessage, yes: EDIT_TEXT.share }
      : {
        title: EDIT_TEXT.unshareTitle, message: unshareMessage(view.ownership.others_note), yes: EDIT_TEXT.unshare,
        danger: Boolean(view.ownership.others_note),
      });
    if (ok) setOwnership(share ? 'share' : 'unshare');
  };

  // ── Categories ──
  const add = () => {
    if (!cats || !tab) return;
    setAddError('');
    const next = addCat(cats, tab, newCat.icon.value, newCat.name, ++seq.current);
    if ('error' in next) {
      setAddError(next.error);
      return;
    }
    tick();
    setCats(next.cats);
    setNewCat({ icon: { value: '🏷', by: null }, name: '' });
  };

  const remove = async (c: EditCat) => {
    if (!cats || asking.current) return;
    tick();
    const source = pendingTargetOf(cats, c.id);
    if (source) {
      overlays.toast(targetHeld(source), { error: true });
      return;
    }
    if (c.isNew) {
      setCats(markDeleted(cats, c.id, null));
      return;
    }
    // The server knows how many transactions it has; where they can go is
    // corrected by what is not saved yet
    asking.current = true;
    try {
      const usage = await api.get<CategoryUsage>(`/api/projects/${encodeURIComponent(id)}/categories/${encodeURIComponent(c.id)}/usage`);
      const plan = deletionPlan(cats, c, usage);
      if (plan.blocked) {
        overlays.toast(plan.blocked, { error: true });
        return;
      }
      let target: string | null = null;
      if (plan.count) {
        target = await overlays.choose({
          title: deletionTitle(c.name), message: deletionMessage(plan.count),
          choices: plan.alternatives.map((a) => ({ key: a.id, label: `${a.icon} ${a.name}` })),
        });
        if (!target) return;
      } else if (!(await overlays.confirm({
        title: deletionTitle(c.name), message: deletionMessage(0), yes: EDIT_TEXT.deleteCat, danger: true,
      }))) return;
      setCats((held) => (held ? markDeleted(held, c.id, target) : held));
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, EDIT_TEXT.deleteFailed), { error: true });
    } finally {
      asking.current = false;
    }
  };

  const confirmEdit = () => {
    if (!cats || !editing) return;
    const next = renameCat(cats, editing.id, editing.icon.value, editing.name);
    if (!next) return;
    if ('error' in next) {
      setEditing({ ...editing, error: next.error });
      return;
    }
    tick();
    setCats(next.cats);
    setEditing(null);
  };

  // ── Saving ──
  const save = async () => {
    if (!form || !view || !cats || saving) return;
    setSaveError('');
    const stop = projectError(form);
    if (stop) {
      setSaveError(stop);
      return;
    }
    if (editing) {
      setSaveError(EDIT_TEXT.editingOpen);
      return;
    }
    tick();
    setSaving(true);
    let held = cats;
    try {
      for (const step of saveSteps(view.id, form, trackedOf(view), ownership, held)) {
        const answer = step.method === 'DELETE'
          ? await api.delete(step.path)
          : step.method === 'POST'
            ? await api.post<{ id?: string }>(step.path, step.body)
            : await api.put(step.path, 'body' in step ? step.body : undefined);
        held = afterStep(held, step, (answer as { id?: string } | null)?.id);
        if (step.kind === 'ownership') setOwnership(null);
      }
      done();
      leaving.current = true;
      screens.invalidate();
      overlays.toast(EDIT_TEXT.saved);
      back();
    } catch (e) {
      refused();
      setSaveError(failureText(e instanceof ApiError ? e : null, EDIT_TEXT.saveFailed));
      setSaving(false);
    } finally {
      // What went through leaves the list of changes; a second save goes on from there
      setCats(held);
    }
  };

  const destroy = async () => {
    if (!view || deleting) return;
    tick();
    setDeleting(true);
    setDeleteError('');
    try {
      const answer = await api.delete<{ deleted?: number }>(`/api/projects/${encodeURIComponent(view.id)}`);
      removed();
      leaving.current = true;
      screens.invalidate();
      overlays.toast(deletedToast(answer?.deleted ?? 0));
      router.dismissTo('/projects');
    } catch (e) {
      refused();
      setDeleteError(failureText(e instanceof ApiError ? e : null, EDIT_TEXT.deleteFailed));
      setDeleting(false);
    }
  };

  const pick = (icon: string) => {
    const field: IconField = { value: icon, by: 'hand' };
    if (picking === 'project') set({ icon: field });
    if (picking === 'newCat') setNewCat((held) => ({ ...held, icon: field }));
    if (picking === 'editCat') setEditing((held) => (held ? { ...held, icon: field } : held));
    setPicking(null);
  };

  const field = [hebrewField, {
    fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
    borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
  }];
  const tracked = view?.tabs.map((t) => t.type) ?? [];
  const shown = cats && tab ? cats.filter((c) => c.type === tab) : [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <Top theme={theme} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: insets.top + 14, paddingHorizontal: 16 }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={EDIT_TEXT.back} onPress={leave} hitSlop={6}
          style={({ pressed }) => ({
            width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
            borderWidth: 1, borderColor: theme.topOutline, opacity: pressed ? 0.6 : 1,
          })}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="9 18 15 12 9 6" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1, paddingTop: 4 }}>
          <T weight="medium" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 20 }}>{EDIT_TEXT.title}</T>
          {view ? <T numberOfLines={1} style={{ color: theme.heroTextMuted, fontSize: 14, marginTop: 2 }}>{view.name}</T> : null}
        </View>
      </Top>

      {state.kind === 'loading' || (view && !form) ? <ScreenSkeleton theme={theme} /> : null}
      {state.kind === 'error' && !gone ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
      {view && form ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
            <View ref={content} style={{ padding: 16, gap: 14 }}>
              <View style={{ backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16 }}>
                {/* The details */}
                <View style={{ gap: 18 }}>
                  <T weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>{EDIT_TEXT.details}</T>
                  <View style={{ gap: 8 }}>
                    <Label theme={theme} text={NEW_TEXT.iconAndName} />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <IconInput
                        theme={theme} field={form.icon} typing={typing === 'project'}
                        onChange={(icon) => set({ icon })} onOpen={() => setPicking('project')} onTyped={() => setTyping(null)}
                      />
                      <TextInput
                        accessibilityLabel={NEW_TEXT.iconAndName} value={form.name} maxLength={50}
                        onChangeText={(name) => { setSaveError(''); setForm((held) => (held ? { ...held, name, icon: iconForName(held.icon, name) } : held)); }}
                        style={[...field, { flex: 1 }]}
                      />
                    </View>
                  </View>
                  <View style={{ gap: 8 }}>
                    <Label theme={theme} text={NEW_TEXT.description} />
                    <TextInput
                      accessibilityLabel={NEW_TEXT.description} value={form.description} maxLength={200} multiline
                      onChangeText={(description) => set({ description })}
                      placeholder={NEW_TEXT.descriptionPlaceholder} placeholderTextColor={theme.textMuted}
                      style={[...field, { minHeight: 64, textAlignVertical: 'top' }]}
                    />
                  </View>
                  <View style={{ gap: 8 }}>
                    <Label theme={theme} text={NEW_TEXT.budget[form.kind]} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        accessibilityLabel={NEW_TEXT.budget[form.kind]} value={form.budget} keyboardType="number-pad"
                        onChangeText={(text) => set({ budget: formatAmountInput(text.replace(/\./g, '')) })}
                        placeholder="0" placeholderTextColor={theme.textMuted}
                        style={[...field, { flex: 1, writingDirection: 'ltr', textAlign: 'right', fontVariant: ['tabular-nums'] }]}
                      />
                      <T weight="semibold" style={{ color: theme.textMuted, fontSize: 18 }}>₪</T>
                    </View>
                    <T style={{ color: theme.textMuted, fontSize: 13 }}>{EDIT_TEXT.hint[form.kind]}</T>
                  </View>
                  <View style={{ gap: 8 }}>
                    <Label theme={theme} text={NEW_TEXT.kind} />
                    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
                      {(['expense', 'savings'] as ProjectKind[]).map((kind) => (
                        <KindCard
                          key={kind} theme={theme} kind={kind} on={form.kind === kind} locked={view.kind_locked}
                          onPress={() => { tick(); set({ kind }); }}
                        />
                      ))}
                    </View>
                    {view.kind_locked ? <T style={{ color: theme.textMuted, fontSize: 13 }}>{EDIT_TEXT.kindLocked}</T> : null}
                  </View>
                </View>

                <Divider theme={theme} />

                {/* Family or personal */}
                <View style={{ gap: 10 }}>
                  <T weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>{EDIT_TEXT.ownership}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <T weight="semibold" style={{ fontSize: 15 }}>{view.ownership.personal ? `🔒 ${view.ownership.label}` : view.ownership.label}</T>
                      <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{view.ownership.hint}</T>
                    </View>
                    {view.ownership.button ? (
                      <Ghost
                        theme={theme} onPress={toggleOwnership}
                        label={ownership ? EDIT_TEXT.undoOwnership : view.ownership.button === 'share' ? EDIT_TEXT.share : EDIT_TEXT.unshare}
                      />
                    ) : null}
                  </View>
                  {ownership ? (
                    <T weight="semibold" style={{ color: theme.goldText, fontSize: 13 }}>
                      {ownership === 'share' ? EDIT_TEXT.pendingShare : EDIT_TEXT.pendingUnshare}
                    </T>
                  ) : null}
                </View>

                {tracked.length ? (
                  <>
                    <Divider theme={theme} />
                    {/* The project's own categories: edited rarely, so folded, with how many */}
                    <Pressable
                      accessibilityRole="button" accessibilityState={{ expanded: catsOpen }}
                      onPress={() => { tick(); setCatsOpen((open) => !open); }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
                      <T weight="bold" style={{ fontSize: 17 }}>{EDIT_TEXT.categories}</T>
                      {cats ? <T style={{ color: theme.textMuted, fontSize: 15 }}>({catCount(cats, tracked)})</T> : null}
                      <View style={{ flex: 1 }} />
                      <Svg
                        width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={theme.textMuted} strokeWidth={2.5}
                        strokeLinecap="round" strokeLinejoin="round" style={{ transform: [{ rotate: catsOpen ? '0deg' : '90deg' }] }}>
                        <Polyline points="6 9 12 15 18 9" />
                      </Svg>
                    </Pressable>
                    {catsOpen ? (
                      <View style={{ gap: 10, marginTop: 12 }}>
                        {view.tabs.length > 1 ? (
                          <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: theme.track, borderRadius: 12, padding: 3, gap: 3 }}>
                            {view.tabs.map((t) => (
                              <Pressable
                                key={t.type} accessibilityRole="tab" accessibilityState={{ selected: tab === t.type }}
                                onPress={() => { tick(); setTab(t.type); setEditing(null); setAddError(''); }}
                                style={{ flex: 1, minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t.type ? theme.card : 'transparent' }}>
                                <T weight={tab === t.type ? 'semibold' : 'regular'} style={{ fontSize: 14 }}>{t.label}</T>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                        {cats === null ? <T style={{ color: theme.textMuted, fontSize: 14 }}>{EDIT_TEXT.loading}</T> : null}
                        {shown.map((c) => (editing?.id === c.id ? (
                          <View key={c.id} ref={editRow} style={{ gap: 8, padding: 10, borderRadius: 12, backgroundColor: theme.track }}>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <IconInput
                                theme={theme} field={editing.icon} typing={typing === 'editCat'} placeholder="📦"
                                onChange={(icon) => setEditing({ ...editing, icon })} onOpen={() => setPicking('editCat')} onTyped={() => setTyping(null)}
                              />
                              <TextInput
                                accessibilityLabel={EDIT_TEXT.catName} value={editing.name} maxLength={30} autoFocus
                                onChangeText={(name) => setEditing({ ...editing, name, error: '' })}
                                onSubmitEditing={confirmEdit} returnKeyType="done"
                                style={[...field, { flex: 1 }]}
                              />
                            </View>
                            {editing.error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{editing.error}</T> : null}
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Small theme={theme} label={EDIT_TEXT.ok} primary onPress={confirmEdit} />
                              <Small theme={theme} label={EDIT_TEXT.cancel} onPress={() => setEditing(null)} />
                            </View>
                          </View>
                        ) : (
                          <CatRow
                            key={c.id} theme={theme} cat={c} tag={catTag(cats ?? [], c)}
                            onEdit={() => { tick(); setEditing({ id: c.id, icon: { value: c.icon, by: null }, name: c.name, error: '' }); }}
                            onDelete={() => remove(c)}
                            onUndo={() => { tick(); setCats((held) => (held ? undoDeleted(held, c.id) : held)); }}
                          />
                        )))}
                        {cats ? (
                          <View style={{ gap: 6 }}>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <IconInput
                                theme={theme} field={newCat.icon} typing={typing === 'newCat'} placeholder="🏷"
                                onChange={(icon) => setNewCat({ ...newCat, icon })} onOpen={() => setPicking('newCat')} onTyped={() => setTyping(null)}
                              />
                              <TextInput
                                accessibilityLabel={EDIT_TEXT.newCatPlaceholder} value={newCat.name} maxLength={30}
                                onChangeText={(name) => { setAddError(''); setNewCat((held) => ({ name, icon: iconForName(held.icon, name) })); }}
                                onSubmitEditing={add} returnKeyType="done"
                                placeholder={EDIT_TEXT.newCatPlaceholder} placeholderTextColor={theme.textMuted}
                                style={[...field, { flex: 1 }]}
                              />
                              <Small theme={theme} label={EDIT_TEXT.add} primary onPress={add} />
                            </View>
                            {addError ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{addError}</T> : null}
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </>
                ) : null}
              </View>

              {/* Deleting the project: opens here, and says what goes with it */}
              <View style={{ backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <T weight="semibold" style={{ fontSize: 15 }}>{EDIT_TEXT.deleteProject}</T>
                    <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{view.delete.hint}</T>
                  </View>
                  <Ghost
                    theme={theme} danger label={EDIT_TEXT.deleteProject} expanded={deleteOpen}
                    onPress={() => { tick(); setDeleteOpen((open) => !open); setDeleteError(''); }}
                  />
                </View>
                {deleteOpen ? (
                  <View style={{ gap: 10 }}>
                    <T style={{ color: theme.expense, fontSize: 14, lineHeight: 21 }}>{view.delete.warning}</T>
                    {deleteError ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{deleteError}</T> : null}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Small theme={theme} label={deleting ? EDIT_TEXT.saving : EDIT_TEXT.deleteProject} danger onPress={destroy} />
                      <Small theme={theme} label={EDIT_TEXT.cancel} onPress={() => { setDeleteOpen(false); setDeleteError(''); }} />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          </ScrollView>

          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.bg }}>
            {saveError ? <T center accessibilityRole="alert" style={{ color: theme.expense, fontSize: 14, marginBottom: 8 }}>{saveError}</T> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                accessibilityRole="button" accessibilityState={{ disabled: !dirty || saving }} disabled={!dirty || saving} onPress={save}
                style={({ pressed }) => ({
                  flex: 1, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: theme.button, opacity: !dirty || saving ? 0.45 : pressed ? 0.8 : 1,
                })}>
                <T weight="bold" style={{ color: theme.buttonText, fontSize: 16 }}>{saving ? EDIT_TEXT.saving : EDIT_TEXT.save}</T>
              </Pressable>
              <Pressable
                accessibilityRole="button" onPress={leave}
                style={({ pressed }) => ({
                  minWidth: 96, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: theme.track, opacity: pressed ? 0.6 : 1,
                })}>
                <T weight="semibold" style={{ fontSize: 16 }}>{EDIT_TEXT.cancel}</T>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : null}

      <IconSheet
        theme={theme} visible={picking !== null} onClose={() => setPicking(null)} onPick={pick}
        onOther={() => { setTyping(picking); setPicking(null); }}
      />
    </View>
  );
}

function Label({ theme, text }: { theme: Theme; text: string }) {
  return <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{text}</T>;
}

function Divider({ theme }: { theme: Theme }) {
  return <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 18 }} />;
}

function KindCard({ theme, kind, on, locked, onPress }: { theme: Theme; kind: ProjectKind; on: boolean; locked: boolean; onPress: () => void }) {
  const words = NEW_TEXT.kinds[kind];
  return (
    <Pressable
      accessibilityRole="radio" accessibilityState={{ checked: on, disabled: locked }} accessibilityLabel={`${words.name}. ${words.examples}`}
      disabled={locked} onPress={onPress}
      style={{
        flex: 1, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: on ? 1.5 : 1, opacity: locked && !on ? 0.5 : 1,
        borderColor: on ? theme.gold : theme.border, backgroundColor: theme.card,
      }}>
      <T weight="semibold" style={{ fontSize: 15, color: on ? theme.goldText : theme.text }}>{words.short}</T>
      <T style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{words.examples}</T>
    </Pressable>
  );
}

/** A category's row: its icon and name, what changes on save, and edit/delete (or undo). */
function CatRow({ theme, cat, tag, onEdit, onDelete, onUndo }: {
  theme: Theme; cat: EditCat; tag: string; onEdit: () => void; onDelete: () => void; onUndo: () => void;
}) {
  const gone = Boolean(cat.deleted);
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 12,
        backgroundColor: gone ? 'rgba(184, 58, 75, 0.07)' : cat.isNew || tag ? theme.goldDim : theme.track,
      }}>
      <T style={{ fontSize: 20, opacity: gone ? 0.5 : 1 }}>{cat.icon}</T>
      <View style={{ flex: 1, paddingVertical: 6 }}>
        <T numberOfLines={1} style={{ fontSize: 15, textDecorationLine: gone ? 'line-through' : 'none', opacity: gone ? 0.6 : 1 }}>{cat.name}</T>
        {tag ? <T weight="semibold" style={{ color: gone ? theme.expense : theme.goldText, fontSize: 12 }}>{tag}</T> : null}
      </View>
      {gone ? (
        <Small theme={theme} label={EDIT_TEXT.cancel} onPress={onUndo} />
      ) : (
        <>
          <Pressable
            accessibilityRole="button" accessibilityLabel={`${EDIT_TEXT.editCat}: ${cat.name}`} onPress={onEdit} hitSlop={4}
            style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={theme.textSoft} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
            </Svg>
          </Pressable>
          <Pressable
            accessibilityRole="button" accessibilityLabel={`${EDIT_TEXT.deleteCat}: ${cat.name}`} onPress={onDelete} hitSlop={4}
            style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
            <T weight="semibold" style={{ color: theme.expense, fontSize: 16 }}>✕</T>
          </Pressable>
        </>
      )}
    </View>
  );
}

function Ghost({ theme, label, danger, expanded, onPress }: {
  theme: Theme; label: string; danger?: boolean; expanded?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 38, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center', borderWidth: 1,
        borderColor: danger ? 'rgba(184, 58, 75, 0.35)' : theme.border, opacity: pressed ? 0.6 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 13, color: danger ? theme.expense : theme.text }}>{label}</T>
    </Pressable>
  );
}

function Small({ theme, label, primary, danger, onPress }: {
  theme: Theme; label: string; primary?: boolean; danger?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 40, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center', alignItems: 'center',
        backgroundColor: danger ? theme.expense : primary ? theme.button : theme.card,
        borderWidth: primary || danger ? 0 : 1, borderColor: theme.border, opacity: pressed ? 0.7 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 14, color: danger ? '#FFFFFF' : primary ? theme.buttonText : theme.text }}>{label}</T>
    </Pressable>
  );
}
