/**
 * Settings (the site's `settings_view.html` and `settings.js`). The top says
 * who is signed in and to which family; under it the groups, each opening in
 * place, as on the site.
 *
 * "המשפחה שלי": the family's name, its members, the invite code (sent through
 * the phone's share window, a new one by the manager), joining another family
 * or leaving this one, and under "advanced" resetting the transactions and
 * (the manager) removing a member. Every step asks what the site asks, and a
 * retreat from any question sends nothing. Moving family, or a reset, goes
 * back to the home screen with everything asked again.
 *
 * "קטגוריות": the three tabs of categories, with managing them
 * (`settings/Categories.tsx`).
 *
 * "עסקאות קבועות ותשלומים": what comes in, goes out and is saved every month,
 * and every recurring transaction and installment purchase; a tap opens one
 * for editing (`settings/Recurring.tsx`).
 *
 * "שיוך עסקאות": three switches, whether a transaction of each type asks
 * whose it is; each saves at once (shown at once, put back if it fails), and
 * the add window learns it with everything asked again.
 *
 * "תצוגה": the look (light, dark, as the phone is) and the text size, kept on
 * this phone and applied at once (`lib/useDisplay.ts`).
 *
 * "החשבון שלי": name and workplace (a changed workplace asks whether the
 * salary history changes too), my colour, the email (a confirmation link, the
 * change waits for it), the phone, the password, and deleting the account
 * (Apple requires it inside the app). One form is open at a time; the colour
 * is chosen over the screen (`app/member-color.tsx`). Under the
 * groups: signing out, and writing to us.
 *
 * Every check and sentence is `lib/settings.ts`; the server checks again.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { ApiError, failureText } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { screens } from '../../lib/cache';
import { tick } from '../../lib/haptics';
import {
  ATTRIBUTION_TEXT, attributionBody, attributionRows, type AttributionType,
  emailFormProblem, FAMILY_TEXT as F, inviteHint, inviteMessage, joinMessage, moveRow, projectsMessage,
  removeTexts, resetQuestion, type ResetScope, passwordFormProblem, profileBody, profileChanged, profileForm, profileProblem,
  SETTINGS_PATH, SETTINGS_TEXT as S, workplaceChanged, type PasswordForm, type ProfileForm, type SettingsView,
} from '../../lib/settings';
import { CATEGORY_TEXT } from '../../lib/categories';
import { DISPLAY_TEXT as D } from '../../lib/display';
import { chooseTextSize, chooseTheme, useDisplay } from '../../lib/useDisplay';
import { useScreen } from '../../lib/useScreen';
import { IMPORT_TEXT } from '../../lib/importing';
import { RECURRING_TEXT } from '../../lib/recurring';
import { Categories } from '../../settings/Categories';
import { Recurring } from '../../settings/Recurring';
import { useInvite } from '../../lib/invite';
import { useGo } from '../../ui/go';
import { PushProblem, pushIsOn, pushSupported, turnPushOff, turnPushOn } from '../../lib/notifications';
import { PUSH_TEXT } from '../../lib/push';
import { Segments, SwitchRow } from '../../tx/fields';
import { font, useTheme, type Theme } from '../../theme';
import { Chevron, ErrorState, hebrewField, OfflineNote, Onward, ScreenSkeleton, useDockSpace } from '../../ui/kit';
import { LegalLinks } from '../../ui/LegalLinks';
import { useOverlays } from '../../ui/overlays';
import { T } from '../../ui/T';

type Open = 'familyName' | 'move' | 'reset' | 'profile' | 'email' | 'phone' | 'password' | 'delete' | null;
const NO_PASSWORD: PasswordForm = { current: '', next: '', confirm: '' };

export default function SettingsScreen() {
  const theme = useTheme();
  const go = useGo();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const { api, signOut } = useAuth();
  const overlays = useOverlays();
  const router = useRouter();
  const { state, refreshing, refresh, retry, offline } = useScreen<SettingsView>(SETTINGS_PATH);
  const view = state.kind === 'ready' ? state.data : null;

  const [familyOpen, setFamilyOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [pushOpen, setPushOpen] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState('');
  // Notifications on this phone: the switch shows what the phone itself says
  useEffect(() => {
    let alive = true;
    pushIsOn().then((on) => { if (alive) setPushOn(on); });
    return () => { alive = false; };
  }, []);
  const display = useDisplay();
  // A switch moved and not yet in what the server sent: shown as moved
  const [moved, setMoved] = useState<Partial<Record<AttributionType, boolean>>>({});
  const [familyAdvanced, setFamilyAdvanced] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const [profile, setProfile] = useState<ProfileForm>({ first: '', last: '', workplace: '' });
  const [email, setEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState<PasswordForm>(NO_PASSWORD);
  const [deletePassword, setDeletePassword] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetScope, setResetScope] = useState<ResetScope>('family');

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const form = useRef<ComponentRef<typeof View>>(null);

  // An opened form takes the keyboard: bring it up above it
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (!form.current || !content.current) return;
      form.current.measureLayout(content.current, (_x, y) => scroller.current?.scrollTo({ y: Math.max(0, y - 60), animated: true }));
    }, 350);
    return () => clearTimeout(timer);
  }, [open]);

  // What the server sent is the truth again once it arrives
  useEffect(() => setMoved({}), [view]);

  // An invitation link: "join another family" open, the code filled in; the tap is theirs
  useInvite(Boolean(view), (code) => {
    setFamilyOpen(true);
    setError('');
    setDone('');
    setJoinCode(code);
    setOpen('move');
  });

  // No family yet (a new account that opened a link): its first screen, which takes the code
  const redirect = state.kind === 'error' ? state.redirect : null;
  useEffect(() => {
    if (redirect) go(redirect);
    // `go` only navigates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redirect]);

  if (!view) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar style="light" />
        <Hero theme={theme} top={insets.top} view={null} />
        {offline ? <OfflineNote theme={theme} /> : null}
        {state.kind === 'error' ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : <ScreenSkeleton theme={theme} cards={2} />}
      </View>
    );
  }

  const saved = profileForm(view.account);

  /** Opens one form (closing another, and forgetting what was typed in it); a second touch closes it. */
  const toggle = (which: Exclude<Open, null>) => {
    tick();
    setError('');
    setDone('');
    setPassword(NO_PASSWORD);
    setEmail('');
    setEmailPassword('');
    setDeletePassword('');
    setFamilyName(view.family.name);
    setJoinCode('');
    setResetPassword('');
    // Deleting the whole family's history is the manager's only
    setResetScope(view.family.manager ? 'family' : 'mine');
    setProfile(saved);
    setPhone(view.account.phone);
    setOpen((held) => (held === which ? null : which));
  };
  const close = () => { setOpen(null); setError(''); };

  /** Sends one change; on success the screens that show it are asked again. */
  const send = async (run: () => Promise<unknown>, fallback: string, after: () => void) => {
    if (busy) return;
    tick();
    setError('');
    setDone('');
    setBusy(true);
    try {
      await run();
      screens.invalidate();
      after();
      refresh();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, fallback));
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async () => {
    const stop = profileProblem(profile);
    if (stop) { setError(stop); return; }
    let scope: 'all' | 'future' | null = null;
    if (workplaceChanged(profile, saved)) {
      // Dismissing the question saves nothing: no one chose "only from now"
      scope = await overlays.choose({
        title: S.workplaceTitle, message: S.workplaceMessage,
        choices: [{ key: 'all', label: S.workplaceAll, primary: true }, { key: 'future', label: S.workplaceFuture }],
      });
      if (!scope) return;
    }
    await send(() => api.put('/api/profile', profileBody(profile, scope)), S.profileFailed, close);
  };

  const saveEmail = async () => {
    const stop = emailFormProblem(email, emailPassword);
    if (stop) { setError(stop); return; }
    await send(
      () => api.put('/api/profile/email', { email: email.trim(), current_password: emailPassword }),
      S.emailFailed, () => { close(); overlays.toast(S.emailSent); },
    );
  };

  const savePhone = () => send(
    () => api.put('/api/profile/phone', { phone: phone.trim() }),
    S.phoneFailed, () => { close(); overlays.toast(S.phoneSaved); },
  );

  const savePassword = async () => {
    const stop = passwordFormProblem(password);
    if (stop) { setError(stop); return; }
    await send(
      () => api.put('/api/profile/password', { current_password: password.current, password: password.next, password_confirm: password.confirm }),
      S.passwordFailed, () => { setPassword(NO_PASSWORD); setDone(S.passwordDone); },
    );
  };

  const deleteAccount = async () => {
    setError('');
    if (!deletePassword) { setError(S.needPassword); return; }
    const sure = await overlays.confirm({ title: S.deleteTitle, message: S.deleteMessage, yes: S.deleteForever, danger: true });
    if (!sure || busy) return;
    setBusy(true);
    try {
      await api.delete('/api/account', { password: deletePassword });
    } catch (e) {
      setBusy(false);
      setError(failureText(e instanceof ApiError ? e : null, S.deleteFailed));
      return;
    }
    // The account is gone: the phone forgets its session and everything it kept
    await signOut();
  };

  const family = view.family;
  const move = moveRow(family.alone);
  const hint = family.invite ? inviteHint(family.invite) : null;

  /** Another family, or this family emptied: every screen is asked again, from home. */
  const movedFamily = () => {
    screens.invalidate();
    close();
    router.replace('/');
  };

  /** "What to do with the transactions already recorded?" Deleting is the button; a retreat removes nothing. */
  const askTransactions = async (title: string, message: string) => {
    const choice = await overlays.choose({
      title, message: `${message}\n\n${F.txQuestion}`,
      choices: [{ key: 'delete', label: F.txDelete, danger: true }, { key: 'keep', label: F.txKeep }],
    });
    return choice === null ? null : { keep: choice === 'keep' };
  };

  const saveFamilyName = async () => {
    const name = familyName.trim();
    if (!name) { setError(F.needName); return; }
    await send(async () => {
      const answer = await api.put<{ status?: string }>('/api/family', { name });
      // The route answers 200 with "error" when the database refused
      if (answer?.status !== 'ok') throw new Error('not saved');
    }, F.nameFailed, close);
  };

  const shareInvite = (code: string) => {
    tick();
    Share.share({ message: inviteMessage(code, family.name) }).catch(() => undefined);
  };

  const rotateCode = async () => {
    tick();
    const sure = await overlays.confirm({ title: F.rotateTitle, message: F.rotateMessage, yes: F.rotateYes });
    if (!sure || busy) return;
    setBusy(true);
    try {
      await api.post('/api/family/invite-code');
      screens.invalidate();
      overlays.toast(F.rotated);
      refresh();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, F.rotateFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setError('');
    const code = joinCode.trim();
    if (!code) { setError(F.needCode); return; }
    if (busy) return;
    tick();
    setBusy(true);
    try {
      try {
        await api.post('/api/family/join', { code, confirm: false });
      } catch (e) {
        // The current family has transactions: moving cuts them off, so it is asked, with the number
        if (!(e instanceof ApiError && e.status === 409 && e.data?.needs_confirm)) throw e;
        const sure = await overlays.confirm({ title: F.joinTitle, message: joinMessage(e.data.transaction_count), yes: F.joinYes, danger: true });
        if (!sure) return;
        await api.post('/api/family/join', { code, confirm: true });
      }
      movedFamily();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, F.joinFailed));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    tick();
    const sure = await overlays.confirm({ title: F.leaveTitle, message: F.leaveMessage, yes: F.leaveYes, danger: true });
    if (!sure) return;
    const answer = await askTransactions(F.leaveTxTitle, F.leaveTxMessage);
    if (!answer || busy) return;
    const body = { keep_transactions: answer.keep };
    setBusy(true);
    try {
      try {
        await api.post('/api/family/leave', body);
      } catch (e) {
        // Personal projects: only the server knows whether there are any, and asks
        if (!(e instanceof ApiError && e.status === 409 && e.data?.needs_choice)) throw e;
        const projects = await overlays.choose({
          title: F.leaveProjectsTitle, message: projectsMessage(Number(e.data.project_count)),
          choices: [{ key: 'delete', label: F.projectsDelete, danger: true }, { key: 'share', label: F.projectsKeep }],
        });
        if (!projects) return;
        await api.post('/api/family/leave', { ...body, projects });
      }
      movedFamily();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, F.leaveFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const setPush = async (on: boolean) => {
    tick();
    setPushBusy(true);
    setPushNote('');
    try {
      if (on) await turnPushOn(api);
      else await turnPushOff(api);
      setPushOn(on);
      overlays.toast(on ? PUSH_TEXT.on : PUSH_TEXT.off);
    } catch (e) {
      const fallback = on ? PUSH_TEXT.failed : PUSH_TEXT.offFailed;
      const said = e instanceof PushProblem ? e.message : failureText(e instanceof ApiError ? e : null, fallback);
      // What prevents it stays under the switch, as on the site
      if (e instanceof PushProblem) setPushNote(said);
      overlays.toast(said, { error: true });
    } finally {
      setPushBusy(false);
    }
  };

  const setAttribution = async (type: AttributionType, on: boolean) => {
    tick();
    setMoved((m) => ({ ...m, [type]: on }));
    try {
      await api.put('/api/family/settings', attributionBody(type, on));
      // The add window's lists (`/api/frame`) carry it: asked again with the rest
      screens.invalidate();
      overlays.toast(ATTRIBUTION_TEXT.saved);
    } catch (e) {
      setMoved((m) => ({ ...m, [type]: !on }));
      overlays.toast(failureText(e instanceof ApiError ? e : null, ATTRIBUTION_TEXT.failed), { error: true });
    }
  };

  const reset = async () => {
    setError('');
    if (!resetPassword) { setError(S.needPassword); return; }
    const q = resetQuestion(resetScope, family.tx_count);
    const sure = await overlays.confirm({ title: q.title, message: q.message, yes: F.resetYes, danger: true });
    if (!sure || busy) return;
    setBusy(true);
    try {
      await api.post('/api/account/reset', { password: resetPassword, scope: resetScope });
      overlays.toast(F.resetDone);
      movedFamily();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, F.resetFailed));
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async () => {
    const list = family.removable ?? [];
    tick();
    // One to choose from is not a question
    const id = list.length === 1 ? list[0].id
      : await overlays.pick({ title: F.removeWho, options: list.map((m) => ({ key: m.id, label: m.name })), selected: '' });
    const who = list.find((m) => m.id === id);
    if (!who) return;
    const t = removeTexts(who.name);
    if (!(await overlays.confirm({ title: t.title, message: t.message, yes: F.removeYes, danger: true }))) return;
    const answer = await askTransactions(t.txTitle, t.txMessage);
    if (!answer) return;
    if (!(await overlays.confirm({ title: F.lastTitle, message: t.last(!answer.keep), yes: F.removeButton, danger: true }))) return;
    if (busy) return;
    setBusy(true);
    try {
      await api.delete(`/api/family/members/${encodeURIComponent(who.id)}`, { keep_transactions: answer.keep });
      screens.invalidate();
      overlays.toast(t.done);
      refresh();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, F.removeFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const formProps = { theme, error, busy, onCancel: close };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroller} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingBottom: dock }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.goldBright} />}>
          <Hero theme={theme} top={insets.top} view={view} />
          {offline ? <OfflineNote theme={theme} /> : null}
          <View ref={content} style={{ padding: 16, gap: 12 }}>
            <Group theme={theme} title={F.title} icon="users" open={familyOpen} onToggle={() => { tick(); setFamilyOpen((o) => !o); }}>
              <Row theme={theme} icon="home" label={F.name} value={family.name} open={open === 'familyName'} onPress={() => toggle('familyName')} />
              {open === 'familyName' ? (
                <Form {...formProps} formRef={form} saveLabel={S.save} onSave={saveFamilyName} canSave={familyName.trim() !== '' && familyName.trim() !== family.name}>
                  <Field theme={theme} label={F.name} value={familyName} maxLength={50} onChangeText={setFamilyName} />
                </Form>
              ) : null}

              {family.members.length ? (
                <>
                  <Subtitle theme={theme} text={F.members} />
                  {family.members.map((m) => (
                    <View key={`${m.email}-${m.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: m.me ? theme.goldDim : theme.track }}>
                        <T weight="bold" style={{ color: m.me ? theme.goldText : theme.textSoft, fontSize: 15 }}>{m.initial}</T>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                          <T weight="semibold" style={{ fontSize: 15 }}>{m.name}</T>
                          {m.me ? <Badge theme={theme} text={F.me} /> : null}
                          {m.manager ? <Badge theme={theme} text={F.manager} gold /> : null}
                        </View>
                        {m.email ? <T ltr numberOfLines={1} style={{ color: theme.textMuted, fontSize: 13, marginTop: 1 }}>{m.email}</T> : null}
                      </View>
                    </View>
                  ))}
                </>
              ) : null}

              {family.invite && hint ? (
                <>
                  <Divider theme={theme} />
                  <T weight="semibold" style={{ fontSize: 15 }}>{F.invite}</T>
                  <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 }}>
                    {hint.text}{hint.strong ? <T weight="bold" style={{ color: theme.expense, fontSize: 13 }}>{` ${hint.strong}`}</T> : null}
                  </T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    <T ltr weight="bold" selectable accessibilityLabel={`${F.joinCode}: ${family.invite.code.split('').join(' ')}`} style={{ fontSize: 20, letterSpacing: 2, color: theme.goldText, marginEnd: 'auto' }}>{family.invite.code}</T>
                    <SmallButton theme={theme} label={F.share} primary onPress={() => shareInvite(family.invite!.code)} />
                    {family.invite.rotate ? <SmallButton theme={theme} label={F.rotate} disabled={busy} onPress={rotateCode} /> : null}
                  </View>
                </>
              ) : null}

              <Divider theme={theme} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <T weight="semibold" style={{ fontSize: 15 }}>{move.label}</T>
                  <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{move.hint}</T>
                </View>
                <SmallButton theme={theme} label={move.button} danger={move.danger} outline onPress={() => toggle('move')} />
              </View>
              {open === 'move' ? (
                <View ref={form} style={{ gap: 10, paddingTop: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                    <Field
                      theme={theme} label={F.joinCode} value={joinCode} ltr maxLength={12} placeholder={F.joinCode}
                      autoCapitalize="characters" autoComplete="off" onChangeText={setJoinCode} onSubmitEditing={join} returnKeyType="go"
                    />
                    <SmallButton theme={theme} label={busy ? F.joining : F.join} primary disabled={busy} onPress={join} />
                  </View>
                  {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
                  {family.alone ? null : (
                    <>
                      <T style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center' }}>{F.or}</T>
                      <T style={{ color: theme.textMuted, fontSize: 13 }}>{F.newFamilyHint}</T>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <SmallButton theme={theme} label={F.newFamily} danger outline disabled={busy} onPress={leave} />
                        <SmallButton theme={theme} label={S.cancel} onPress={close} />
                      </View>
                    </>
                  )}
                </View>
              ) : null}

              <Advanced theme={theme} label={F.advanced} open={familyAdvanced} onPress={() => { tick(); setFamilyAdvanced((a) => !a); if (open === 'reset') close(); }} />
              {familyAdvanced ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <T weight="semibold" style={{ fontSize: 15 }}>{F.reset}</T>
                      <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{F.resetHint}</T>
                    </View>
                    <SmallButton theme={theme} label={F.resetButton} danger outline onPress={() => toggle('reset')} />
                  </View>
                  {open === 'reset' ? (
                    <View ref={form} style={{ gap: 10 }}>
                      <T style={{ color: theme.expense, fontSize: 14, lineHeight: 21 }}>{F.resetWarning}</T>
                      <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{F.resetWhat}</T>
                      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6, padding: 4, borderRadius: 12, backgroundColor: theme.track }}>
                        {(family.manager ? (['family', 'mine'] as const) : (['mine'] as const)).map((scope) => (
                          <Pressable
                            key={scope} accessibilityRole="radio" accessibilityState={{ checked: resetScope === scope }}
                            onPress={() => { tick(); setResetScope(scope); }}
                            style={{ flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: resetScope === scope ? theme.card : 'transparent' }}>
                            <T weight="semibold" style={{ fontSize: 14, color: resetScope === scope ? theme.text : theme.textMuted }}>{scope === 'family' ? F.resetFamily : F.resetMine}</T>
                          </Pressable>
                        ))}
                      </View>
                      <T style={{ color: theme.textMuted, fontSize: 12, lineHeight: 18 }}>{F.resetMineHint}</T>
                      <Field theme={theme} label={S.deletePasswordLabel} value={resetPassword} secret textContentType="password" autoComplete="current-password" onChangeText={setResetPassword} />
                      {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <SmallButton theme={theme} label={busy ? F.resetting : F.resetYes} danger disabled={busy} onPress={reset} />
                        <SmallButton theme={theme} label={S.cancel} onPress={close} />
                      </View>
                    </View>
                  ) : null}
                  {family.removable?.length ? (
                    <>
                      <Divider theme={theme} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <View style={{ flex: 1 }}>
                          <T weight="semibold" style={{ fontSize: 15 }}>{F.remove}</T>
                          <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 }}>{F.removeHint}</T>
                        </View>
                        <SmallButton theme={theme} label={F.removeButton} danger outline disabled={busy} onPress={removeMember} />
                      </View>
                    </>
                  ) : null}
                </View>
              ) : null}
            </Group>

            <Group theme={theme} title={CATEGORY_TEXT.title} icon="tag" open={categoriesOpen} onToggle={() => { tick(); setCategoriesOpen((o) => !o); }}>
              <Categories theme={theme} cats={view.categories} manager={view.family.manager} onChanged={refresh} />
            </Group>

            <Group theme={theme} title={RECURRING_TEXT.title} icon="repeat" open={recurringOpen} onToggle={() => { tick(); setRecurringOpen((o) => !o); }}>
              <Recurring theme={theme} view={view.recurring} />
            </Group>

            <Group
              theme={theme} title={ATTRIBUTION_TEXT.title} icon="sliders" open={attributionOpen}
              onToggle={() => { tick(); setAttributionOpen((o) => !o); }}>
              <View style={{ gap: 6 }}>
                {attributionRows({ ...view.attribution, ...moved }).map((row) => (
                  <SwitchRow
                    key={row.type} theme={theme} label={row.label} hint={row.hint} value={row.on}
                    onChange={(on) => setAttribution(row.type, on)}
                  />
                ))}
              </View>
            </Group>

            {pushSupported ? (
              <Group theme={theme} title={PUSH_TEXT.title} icon="bell" open={pushOpen} onToggle={() => { tick(); setPushOpen((o) => !o); }}>
                <SwitchRow
                  theme={theme} label={PUSH_TEXT.label} hint={pushNote || PUSH_TEXT.hint} value={pushOn}
                  disabled={pushBusy} onChange={setPush}
                />
              </Group>
            ) : null}

            <Group theme={theme} title={D.title} icon="moon" open={displayOpen} onToggle={() => { tick(); setDisplayOpen((o) => !o); }}>
              <View style={{ gap: 14 }}>
                <View style={{ gap: 8 }}>
                  <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{D.look}</T>
                  <Segments theme={theme} label={D.look} options={D.themes} value={display.theme} onChange={(k) => { tick(); chooseTheme(k); }} />
                </View>
                <View style={{ gap: 8 }}>
                  <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{D.size}</T>
                  <Segments theme={theme} label={D.size} options={D.sizes} value={display.size} onChange={(k) => { tick(); chooseTextSize(k); }} />
                </View>
              </View>
            </Group>

            <Group theme={theme} title={S.account} icon="user" open={accountOpen} onToggle={() => { tick(); setAccountOpen((o) => !o); }}>
              <Subtitle theme={theme} text={S.details} />
              <Row
                theme={theme} icon="user" label={S.nameAndWork} open={open === 'profile'} onPress={() => toggle('profile')}
                value={[view.account.full_name, view.account.workplace].filter(Boolean).join(' · ')}
              />
              {open === 'profile' ? (
                <Form
                  {...formProps} formRef={form} saveLabel={S.save} onSave={saveProfile}
                  canSave={profileChanged(profile, saved)}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Field theme={theme} label={S.firstName} value={profile.first} maxLength={40} textContentType="givenName" onChangeText={(first) => setProfile((p) => ({ ...p, first }))} />
                    <Field theme={theme} label={S.lastName} value={profile.last} maxLength={40} textContentType="familyName" onChangeText={(last) => setProfile((p) => ({ ...p, last }))} />
                  </View>
                  <Field
                    theme={theme} label={S.workplace} value={profile.workplace} maxLength={60} placeholder={S.workplacePlaceholder}
                    textContentType="organizationName" onChangeText={(workplace) => setProfile((p) => ({ ...p, workplace }))}
                  />
                </Form>
              ) : null}
              <Row
                theme={theme} icon="palette" label={S.myColor} value={S.myColorSub} onPress={() => { tick(); router.push('/member-color'); }}
                extra={<View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: view.color.swatch }} />}
              />

              <Subtitle theme={theme} text={S.signIn} />
              <Row theme={theme} icon="mail" label={S.email} value={view.account.email} ltr open={open === 'email'} onPress={() => toggle('email')} />
              {view.account.pending_email ? (
                <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 4 }}>{S.emailPending(view.account.pending_email)}</T>
              ) : null}
              {open === 'email' ? (
                <Form {...formProps} formRef={form} saveLabel={S.emailSend} onSave={saveEmail} canSave hint={S.emailHint}>
                  <Field theme={theme} label={S.newEmail} value={email} ltr placeholder="name@example.com" maxLength={254} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" onChangeText={setEmail} />
                  <Field theme={theme} label={S.currentPasswordLong} value={emailPassword} secret textContentType="password" autoComplete="current-password" onChangeText={setEmailPassword} />
                </Form>
              ) : null}
              <Row theme={theme} icon="phone" label={S.phone} value={view.account.phone} ltr open={open === 'phone'} onPress={() => toggle('phone')} />
              {open === 'phone' ? (
                <Form {...formProps} formRef={form} saveLabel={S.save} onSave={savePhone} canSave={phone.trim() !== view.account.phone} hint={S.phoneHint}>
                  <Field theme={theme} label={S.phoneLabel} value={phone} ltr placeholder="050-1234567" keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" onChangeText={setPhone} />
                </Form>
              ) : null}
              <Row theme={theme} icon="lock" label={S.password} value={S.passwordSub} open={open === 'password'} onPress={() => toggle('password')} />
              {open === 'password' ? (
                <Form
                  {...formProps} formRef={form} saveLabel={busy ? S.passwordUpdating : S.passwordUpdate} onSave={savePassword}
                  canSave={Boolean(password.current || password.next || password.confirm)} done={done}>
                  <Field theme={theme} label={S.currentPassword} value={password.current} secret textContentType="password" autoComplete="current-password" onChangeText={(current) => setPassword((p) => ({ ...p, current }))} />
                  <Field theme={theme} label={S.newPassword} value={password.next} secret textContentType="newPassword" autoComplete="new-password" onChangeText={(next) => setPassword((p) => ({ ...p, next }))} />
                  <Field theme={theme} label={S.newPasswordConfirm} value={password.confirm} secret textContentType="newPassword" autoComplete="new-password" onChangeText={(confirm) => setPassword((p) => ({ ...p, confirm }))} />
                </Form>
              ) : null}

              <Advanced theme={theme} label={S.advanced} open={advanced} onPress={() => { tick(); setAdvanced((a) => !a); if (open === 'delete') close(); }} />
              {advanced ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <T weight="semibold" style={{ fontSize: 15 }}>{S.deleteAccount}</T>
                      <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{S.deleteAccountHint}</T>
                    </View>
                    <SmallButton theme={theme} label={S.deleteAccountButton} danger outline onPress={() => toggle('delete')} />
                  </View>
                  {open === 'delete' ? (
                    <View ref={form} style={{ gap: 10 }}>
                      <T style={{ color: theme.expense, fontSize: 14, lineHeight: 21 }}>{S.deleteWarning}</T>
                      <Field theme={theme} label={S.deletePasswordLabel} value={deletePassword} secret textContentType="password" autoComplete="current-password" onChangeText={setDeletePassword} />
                      {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <SmallButton theme={theme} label={busy ? S.deleting : S.deleteForever} danger onPress={deleteAccount} />
                        <SmallButton theme={theme} label={S.cancel} onPress={close} />
                      </View>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Group>

            <Pressable
              accessibilityRole="link" onPress={() => { tick(); router.push('/import'); }} hitSlop={8}
              style={({ pressed }) => ({ marginTop: 10, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 14, textDecorationLine: 'underline' }}>{IMPORT_TEXT.settingsLink}</T>
            </Pressable>
            <Pressable
              accessibilityRole="button" onPress={() => { tick(); signOut(); }}
              style={({ pressed }) => ({
                marginTop: 10, alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 16,
                borderWidth: 1, borderColor: theme.goldBorder, opacity: pressed ? 0.7 : 1,
              })}>
              <T weight="semibold" style={{ color: theme.goldText }}>{S.signOut}</T>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, marginTop: 4 }}>
              <T style={{ color: theme.textMuted, fontSize: 13 }}>{S.contact}</T>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(S.contactHref).catch(() => undefined)}>
                <T weight="semibold" style={{ color: theme.goldText, fontSize: 13, textDecorationLine: 'underline' }}>{S.contactLink}</T>
              </Pressable>
            </View>
            <LegalLinks theme={theme} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

    </View>
  );
}

function Hero({ theme, top, view }: { theme: Theme; top: number; view: SettingsView | null }) {
  return (
    <View style={{ backgroundColor: theme.heroBg, paddingTop: top + 14, paddingHorizontal: 20, paddingBottom: 22, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <T weight="bold" accessibilityRole="header" style={{ flex: 1, color: theme.heroText, fontSize: 24 }}>{S.title}</T>
        {view?.hero.family ? <T style={{ color: theme.heroTextMuted, fontSize: 15 }}>{view.hero.family}</T> : null}
      </View>
      {view ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: view.color.swatch }}>
            <T weight="bold" style={{ color: '#FFFFFF', fontSize: 22 }}>{view.hero.initial}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T weight="semibold" style={{ color: theme.heroText, fontSize: 18 }}>{view.hero.name}</T>
            <T ltr style={{ color: theme.heroTextMuted, fontSize: 14, marginTop: 2 }}>{view.hero.email}</T>
          </View>
        </View>
      ) : null}
    </View>
  );
}

type IconName = 'user' | 'users' | 'sliders' | 'moon' | 'bell' | 'tag' | 'repeat' | 'home' | 'palette' | 'mail' | 'phone' | 'lock';

/** The site's line icons (`ui_icon`), in the size of a row. */
function Icon({ name, color }: { name: IconName; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'user' ? <><Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><Circle cx={12} cy={7} r={4} /></> : null}
      {name === 'tag' ? <><Path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><Path d="M7 7h.01" /></> : null}
      {name === 'repeat' ? <><Path d="M17 1l4 4-4 4" /><Path d="M3 11V9a4 4 0 0 1 4-4h14" /><Path d="M7 23l-4-4 4-4" /><Path d="M21 13v2a4 4 0 0 1-4 4H3" /></> : null}
      {name === 'bell' ? <><Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><Path d="M13.73 21a2 2 0 0 1-3.46 0" /></> : null}
      {name === 'moon' ? <Path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /> : null}
      {name === 'sliders' ? <><Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></> : null}
      {name === 'users' ? <><Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><Circle cx={9} cy={7} r={4} /><Path d="M23 21v-2a4 4 0 0 0-3-3.87" /><Path d="M16 3.13a4 4 0 0 1 0 7.75" /></> : null}
      {name === 'home' ? <><Path d="M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><Path d="M9 22V12h6v10" /></> : null}
      {name === 'palette' ? <><Path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.5a1.5 1.5 0 0 0-1.1 2.5A1.5 1.5 0 0 1 14.3 21 10 10 0 0 1 12 22z" /><Circle cx={7.5} cy={11} r={1} /><Circle cx={11} cy={7} r={1} /><Circle cx={16} cy={8.5} r={1} /></> : null}
      {name === 'mail' ? <><Rect x={3} y={5} width={18} height={14} rx={2} /><Path d="M3 7l9 6 9-6" /></> : null}
      {name === 'phone' ? <><Rect x={7} y={2} width={10} height={20} rx={2} /><Path d="M11 18h2" /></> : null}
      {name === 'lock' ? <><Rect x={4} y={11} width={16} height={10} rx={2} /><Path d="M8 11V7a4 4 0 0 1 8 0v4" /></> : null}
    </Svg>
  );
}

function Group({ theme, title, icon, open, onToggle, children }: {
  theme: Theme; title: string; icon: IconName; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <View style={{ backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldDim }}>
          <Icon name={icon} color={theme.goldText} />
        </View>
        <T weight="bold" style={{ flex: 1, fontSize: 16 }}>{title}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{children}</View> : null}
    </View>
  );
}

function Divider({ theme }: { theme: Theme }) {
  return <View style={{ height: 1, backgroundColor: theme.divider, marginVertical: 12 }} />;
}

/** "אפשרויות מתקדמות": the group's rare actions, folded (the site's `<details>`). */
function Advanced({ theme, label, open, onPress }: { theme: Theme; label: string; open: boolean; onPress: () => void }) {
  return (
    <>
      <View style={{ height: 1, backgroundColor: theme.divider, marginVertical: 8 }} />
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <T weight="semibold" style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>{label}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
    </>
  );
}

function Badge({ theme, text, gold }: { theme: Theme; text: string; gold?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: gold ? theme.goldDim : theme.track }}>
      <T weight="semibold" style={{ fontSize: 11, color: gold ? theme.goldText : theme.textSoft }}>{text}</T>
    </View>
  );
}

function Subtitle({ theme, text }: { theme: Theme; text: string }) {
  return <T weight="semibold" accessibilityRole="header" style={{ color: theme.textMuted, fontSize: 13, marginTop: 8, marginBottom: 2 }}>{text}</T>;
}

/** A row that says what is recorded and opens its form (the site's `.acct-row`). */
function Row({ theme, icon, label, value, ltr, open, extra, onPress }: {
  theme: Theme; icon: IconName; label: string; value: string; ltr?: boolean; open?: boolean; extra?: ReactNode; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: open }} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.track }}>
        <Icon name={icon} color={theme.textSoft} />
      </View>
      <View style={{ flex: 1 }}>
        <T weight="semibold" style={{ fontSize: 15 }}>{label}</T>
        {value ? <T ltr={ltr} numberOfLines={1} style={{ color: theme.textMuted, fontSize: 13, marginTop: 1 }}>{value}</T> : null}
      </View>
      {extra}
      <View style={{ transform: [{ rotate: open ? '-90deg' : '0deg' }] }}><Onward color={theme.textMuted} /></View>
    </Pressable>
  );
}

function Form({ theme, formRef, error, done, hint, busy, saveLabel, canSave, onSave, onCancel, children }: {
  theme: Theme; formRef: React.RefObject<ComponentRef<typeof View> | null>; error: string; done?: string; hint?: string;
  busy: boolean; saveLabel: string; canSave: boolean; onSave: () => void; onCancel: () => void; children: ReactNode;
}) {
  return (
    <View ref={formRef} style={{ gap: 12, paddingTop: 4, paddingBottom: 10, paddingStart: 46 }}>
      {children}
      {hint ? <T style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>{hint}</T> : null}
      {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
      {done ? <T accessibilityRole="alert" style={{ color: theme.income, fontSize: 13 }}>{done}</T> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SmallButton theme={theme} label={busy ? S.saving : saveLabel} primary disabled={!canSave || busy} onPress={onSave} />
        <SmallButton theme={theme} label={S.cancel} onPress={onCancel} />
      </View>
    </View>
  );
}

function Field({ theme, label, ltr, secret, ...input }: TextInputProps & { theme: Theme; label: string; ltr?: boolean; secret?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{label}</T>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={theme.textMuted} secureTextEntry={secret}
        autoCapitalize={ltr || secret ? 'none' : 'sentences'} autoCorrect={!(ltr || secret)}
        placeholder={secret ? '••••••••' : undefined}
        {...input}
        style={[
          ltr || secret ? { textAlign: 'right', writingDirection: 'ltr' } : hebrewField,
          {
            fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
            borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
          },
        ]}
      />
    </View>
  );
}

function SmallButton({ theme, label, primary, danger, outline, disabled, onPress }: {
  theme: Theme; label: string; primary?: boolean; danger?: boolean; outline?: boolean; disabled?: boolean; onPress: () => void;
}) {
  const filled = (primary || danger) && !outline;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 42, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled ? (danger ? theme.expense : theme.button) : outline ? 'transparent' : theme.track,
        borderWidth: outline ? 1 : 0, borderColor: danger ? theme.expense : theme.border,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 14, color: filled ? (danger ? '#FFFFFF' : theme.buttonText) : danger ? theme.expense : theme.text }}>{label}</T>
    </Pressable>
  );
}
