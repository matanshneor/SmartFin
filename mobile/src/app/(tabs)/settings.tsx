/**
 * Settings (the site's `settings_view.html` and `settings.js`), as redesigned
 * on 7.12 (Matan: "לא אהבתי… חלק שחור למעלה… עבה מדי"). This screen alone has
 * no dark top: the title sits on the page's own colour. The account (name and
 * email) is the first card and opens in place; under it the groups are thin
 * rows in one card with a hairline between them, each opening in place.
 *
 * The account: name and workplace (a changed workplace asks whether the
 * salary history changes too), my colour (chosen over the screen,
 * `app/member-color.tsx`), the email (a confirmation link, the change waits
 * for it), the phone, the password, and under "advanced" deleting the account
 * (Apple requires it inside the app). One editor is open at a time, under its
 * row, whose arrow turns down.
 *
 * "המשפחה שלי": the family's name (a row that opens its editor), its members,
 * the invite code in a gold frame (sent through the phone's share window; a
 * new one, by the manager, is a quiet link), and under "advanced" three quiet
 * rows, each opening its own panel: leaving (or, alone, joining another
 * family), resetting the transactions, and (the manager) removing a member.
 * Every step asks what the site asks, and a retreat from any question sends
 * nothing. Leaving lands on the first choice screen; joining or a reset goes
 * back to the home screen with everything asked again.
 *
 * "קטגוריות" (`settings/Categories.tsx`), "עסקאות קבועות ותשלומים"
 * (`settings/Recurring.tsx`), "שיוך עסקאות": one line, then three switches,
 * whether a transaction of each type asks whose it is; each saves at once
 * (shown at once, put back if it fails). "התראות": this phone's switch.
 *
 * No "תצוגה": light or dark and the text size are the phone's own.
 *
 * Under the list: importing from the card company and signing out, each a
 * row, then writing to us. Every check and sentence is `lib/settings.ts`; the
 * server checks again.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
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
  ATTRIBUTION_TEXT, attributionBody, attributionRows, type AttributionType, type Box,
  emailFormProblem, FAMILY_TEXT as F, inviteHint, inviteMessage, joinMessage, movePanel, moveRow, nextBox, opensBox, projectsMessage,
  removeTexts, resetQuestion, type ResetScope, passwordFormProblem, profileBody, profileChanged, profileForm, profileProblem,
  SETTINGS_PATH, SETTINGS_TEXT as S, workplaceChanged, type PasswordForm, type ProfileForm, type SettingsView,
} from '../../lib/settings';
import { CATEGORY_TEXT } from '../../lib/categories';
import { useScreen } from '../../lib/useScreen';
import { RECURRING_TEXT } from '../../lib/recurring';
import { Categories } from '../../settings/Categories';
import { Recurring } from '../../settings/Recurring';
import { useInvite } from '../../lib/invite';
import { LOCK_TEXT, type LockKind } from '../../lib/lock';
import { lockOn, phoneLock, subscribeLock, switchLock } from '../../lib/lockStore';
import { useGo } from '../../ui/go';
import { PushProblem, pushIsOn, pushSupported, turnPushOff, turnPushOn } from '../../lib/notifications';
import { PUSH_TEXT } from '../../lib/push';
import { SwitchRow } from '../../tx/fields';
import { font, useTheme, type Theme } from '../../theme';
import { Chevron, moveNextLayout, ErrorState, hebrewField, OfflineNote, Onward, ScreenSkeleton, SwitchMark, useDockSpace, useTabTop, PULL_TINT, PullSpinner } from '../../ui/kit';
import { LegalLinks } from '../../ui/LegalLinks';
import { useOverlays } from '../../ui/overlays';
import { T } from '../../ui/T';
import { Top as IvoryTop } from '../../ui/Top';

type Open = 'familyName' | 'move' | 'reset' | 'remove' | 'profile' | 'email' | 'phone' | 'password' | 'delete' | null;
const NO_PASSWORD: PasswordForm = { current: '', next: '', confirm: '' };

/** Between the status bar and an opened box's title. */
const BOX_GAP = 16;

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

  // One box open at any moment, the account's card included, as on the site
  // (the owner, 7.12): opening one closes whatever was open
  const [box, setBox] = useState<Box>(null);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useTabTop('settings', scroller);
  // Where each box starts, for the scroll below: the content in the page, the
  // groups' card in the content, a group in its card
  const starts = useRef<{ content: number; card: number; group: Partial<Record<Exclude<Box, null>, number>> }>({ content: 0, card: 0, group: {} });
  const flip = (which: Exclude<Box, null>) => {
    tick();
    // A box that opens comes up to the top of the screen, with what it holds
    // under it (Matan, 9.12: it used to open where it stood, often half below
    // the fold). Once the layout has settled: a box above it may have closed
    // and moved it. Closing one leaves the page where it is.
    const follows = opensBox(box, which);
    moveNextLayout();
    setBox((held) => nextBox(held, which));
    if (follows) {
      setTimeout(() => {
        const at = starts.current.content + (which === 'account' ? 0 : starts.current.card + (starts.current.group[which] ?? 0));
        // Its title just under the status bar and the island, not behind them
        // (Matan, 9.12, build 8: it went up to the very top)
        scroller.current?.scrollTo({ y: Math.max(0, at - insets.top - BOX_GAP), animated: true });
      }, 60);
    }
  };
  const accountOpen = box === 'account';
  const familyOpen = box === 'family';
  const categoriesOpen = box === 'categories';
  const recurringOpen = box === 'recurring';
  const attributionOpen = box === 'attribution';
  const pushOpen = box === 'push';
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState('');
  // Notifications on this phone: the switch shows what the phone itself says
  useEffect(() => {
    let alive = true;
    pushIsOn().then((on) => { if (alive) setPushOn(on); });
    return () => { alive = false; };
  }, []);
  // A switch moved and not yet in what the server sent: shown as moved
  const [moved, setMoved] = useState<Partial<Record<AttributionType, boolean>>>({});
  const [familyAdvanced, setFamilyAdvanced] = useState(false);
  // The app's own lock, kept on this phone: what the phone can recognise by is asked once
  const locking = useSyncExternalStore(subscribeLock, lockOn);
  const [lockKind, setLockKind] = useState<LockKind | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    phoneLock().then((kind) => { if (alive) setLockKind(kind); });
    return () => { alive = false; };
  }, []);
  const setLock = async (next: boolean) => {
    if (lockBusy) return;
    tick();
    setLockBusy(true);
    try {
      await switchLock(next);
    } finally {
      setLockBusy(false);
    }
  };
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
  const [removeId, setRemoveId] = useState('');
  // An invite link brought a code: the leave panel shows the code field too
  const [invited, setInvited] = useState(false);
  // A category is being dragged: the screen stays where it is
  const [locked, setLocked] = useState(false);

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
    setBox('family');
    setFamilyAdvanced(true);
    setInvited(true);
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
        <StatusBar style="auto" />
        <Top theme={theme} top={insets.top} family="" />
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
    setRemoveId(view.family.removable?.[0]?.id ?? '');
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
  const panel = movePanel(family.alone, invited);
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
      // Out of the family for good: back to the very first choice, a new
      // family or joining one (Matan, 7.12)
      screens.invalidate();
      close();
      router.replace('/onboarding');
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
    const who = list.find((m) => m.id === removeId) ?? list[0];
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
      close();
      refresh();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, F.removeFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const formProps = { theme, error, busy, onCancel: close };
  const removable = family.removable ?? [];
  const removeWho = removable.find((m) => m.id === removeId) ?? removable[0];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroller} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" scrollEnabled={!locked}
          contentContainerStyle={{ paddingBottom: dock }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PULL_TINT} />}>
          <Top theme={theme} top={insets.top} family={view.hero.family} />
          {offline ? <OfflineNote theme={theme} /> : null}
          <View ref={content} onLayout={(e) => { starts.current.content = e.nativeEvent.layout.y; }} style={{ paddingHorizontal: 16 }}>
            {/* The account is the top of the page (Matan, 7.12): the name and
                email that used to stand in the dark top are this card's
                heading, and a tap opens what "החשבון שלי" used to hold */}
            <View style={[cardStyle(theme), { marginBottom: 14 }]}>
              <Pressable
                accessibilityRole="button" accessibilityState={{ expanded: accountOpen }}
                accessibilityLabel={`${view.hero.name}, ${view.hero.email}`}
                onPress={() => flip('account')}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.button }}>
                  <T weight="bold" style={{ color: '#FFFFFF', fontSize: 22 }}>{view.hero.initial}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T weight="bold" style={{ fontSize: 18 }}>{view.hero.name}</T>
                  {/* The email says which account is signed in */}
                  <Latin><T ltr numberOfLines={1} style={{ flexShrink: 1, color: theme.textMuted, fontSize: 14, marginTop: 2 }}>{view.hero.email}</T></Latin>
                </View>
                <Chevron color={theme.textMuted} open={accountOpen} />
              </Pressable>
              {accountOpen ? (
                <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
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
                  <Row theme={theme} icon="phone" label={S.phone} value={view.account.phone || S.noPhone} ltr={Boolean(view.account.phone)} open={open === 'phone'} onPress={() => toggle('phone')} />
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
                      {/* The rules under the field, as on sign-up */}
                      <Field theme={theme} label={S.newPassword} note={S.passwordRules} value={password.next} secret textContentType="newPassword" autoComplete="new-password" onChangeText={(next) => setPassword((p) => ({ ...p, next }))} />
                      <Field theme={theme} label={S.newPasswordConfirm} value={password.confirm} secret textContentType="newPassword" autoComplete="new-password" onChangeText={(confirm) => setPassword((p) => ({ ...p, confirm }))} />
                    </Form>
                  ) : null}

                  {/* The app's own lock: off until someone turns it on, on this phone only */}
                  {lockKind ? (
                    <LockRow
                      theme={theme} face={lockKind === 'face' || lockKind === 'none'}
                      label={LOCK_TEXT.label(lockKind === 'none' ? 'face' : lockKind)}
                      hint={lockKind === 'none' && !locking ? LOCK_TEXT.unavailable : LOCK_TEXT.hint}
                      on={locking} disabled={lockBusy || (lockKind === 'none' && !locking)} onChange={setLock}
                    />
                  ) : null}

                  <Advanced theme={theme} label={S.advanced} open={advanced} onPress={() => { tick(); setAdvanced((a) => !a); if (open === 'delete') close(); }} />
                  {advanced ? (
                    <>
                      {/* Deleting the account for good: a quiet row, not a red button in view */}
                      <Row theme={theme} label={S.deleteAccount} value={S.deleteAccountHint} open={open === 'delete'} onPress={() => toggle('delete')} />
                      {open === 'delete' ? (
                        <View ref={form} style={{ gap: 12, paddingBottom: 6 }}>
                          <Warning theme={theme} text={S.deleteWarning} />
                          <Field theme={theme} label={S.deletePasswordLabel} value={deletePassword} secret textContentType="password" autoComplete="current-password" onChangeText={setDeletePassword} />
                          {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <SmallButton theme={theme} label={busy ? S.deleting : S.deleteForever} danger onPress={deleteAccount} />
                            <SmallButton theme={theme} label={S.cancel} onPress={close} />
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* The groups: thin rows in one card, a hairline between them */}
            <View onLayout={(e) => { starts.current.card = e.nativeEvent.layout.y; }} style={cardStyle(theme)}>
              <Group theme={theme} first title={F.title} icon="home" open={familyOpen} onToggle={() => flip('family')} onStart={(y) => { starts.current.group.family = y; }}>
                {/* The family's name is a row that opens its editor, like the account's */}
                <Row theme={theme} icon="users" label={F.name} value={family.name} open={open === 'familyName'} onPress={() => toggle('familyName')} />
                {open === 'familyName' ? (
                  <Form {...formProps} formRef={form} saveLabel={S.save} onSave={saveFamilyName} canSave={familyName.trim() !== '' && familyName.trim() !== family.name}>
                    <Field theme={theme} label={F.name} bare value={familyName} maxLength={50} onChangeText={setFamilyName} />
                  </Form>
                ) : null}

                {family.members.length ? (
                  <>
                    <Divider theme={theme} />
                    <T weight="semibold" accessibilityRole="header" style={{ fontSize: 15, marginBottom: 2 }}>{F.members}</T>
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
                          {m.email ? <Latin><T ltr numberOfLines={1} style={{ flexShrink: 1, color: theme.textMuted, fontSize: 13, marginTop: 1 }}>{m.email}</T></Latin> : null}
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
                    {/* The code large in its own frame with one main action; a
                        new code is rare, so it is a quiet link below */}
                    <View style={{
                      flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 10, paddingHorizontal: 14,
                      borderWidth: 1, borderColor: theme.goldBorder, borderRadius: 16,
                    }}>
                      <T
                        ltr center weight="bold" selectable accessibilityLabel={`${F.joinCode}: ${family.invite.code.split('').join(' ')}`}
                        style={{ flex: 1, fontSize: 20, letterSpacing: 5, color: theme.goldText }}>
                        {family.invite.code}
                      </T>
                      <SmallButton theme={theme} label={F.share} primary onPress={() => shareInvite(family.invite!.code)} />
                    </View>
                    {family.invite.rotate ? (
                      <Pressable
                        accessibilityRole="button" disabled={busy} onPress={rotateCode} hitSlop={6}
                        style={({ pressed }) => ({ alignSelf: 'flex-start', marginTop: 8, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}>
                        <T style={{ color: theme.textMuted, fontSize: 13, textDecorationLine: 'underline' }}>{F.rotate}</T>
                      </Pressable>
                    ) : null}
                  </>
                ) : null}

                {/* The family's rare actions, folded: three quiet rows, each
                    opening its own panel (with a red button on every row and
                    the panels in a pile it was "ממש מבולגן ולא ברור") */}
                <Advanced theme={theme} label={F.advanced} open={familyAdvanced} onPress={() => { tick(); setFamilyAdvanced((a) => !a); if (open === 'move' || open === 'reset' || open === 'remove') close(); }} />
                {familyAdvanced ? (
                  <>
                    <Row theme={theme} label={move.label} value={move.hint} open={open === 'move'} onPress={() => toggle('move')} />
                    {open === 'move' ? (
                      <View ref={form} style={{ gap: 10, paddingBottom: 6 }}>
                        {panel.code ? (
                          <>
                            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                              <Field
                                theme={theme} label={F.joinCode} bare value={joinCode} ltr maxLength={12} placeholder={F.joinCode}
                                autoCapitalize="characters" autoComplete="off" onChangeText={setJoinCode} onSubmitEditing={join} returnKeyType="go"
                              />
                              <SmallButton theme={theme} label={busy ? F.joining : F.join} primary disabled={busy} onPress={join} />
                            </View>
                            {error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{error}</T> : null}
                          </>
                        ) : null}
                        {panel.code && panel.leave ? <T center style={{ color: theme.textMuted, fontSize: 13 }}>{F.or}</T> : null}
                        {panel.leave ? <SmallButton theme={theme} label={F.leave} danger outline wide disabled={busy} onPress={leave} /> : null}
                      </View>
                    ) : null}

                    <Row theme={theme} label={F.reset} value={F.resetHint} open={open === 'reset'} onPress={() => toggle('reset')} />
                    {open === 'reset' ? (
                      <View ref={form} style={{ gap: 10, paddingBottom: 6 }}>
                        <Warning theme={theme} text={F.resetWarning} />
                        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{F.resetWhat}</T>
                        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11, backgroundColor: theme.field }}>
                          {(family.manager ? (['family', 'mine'] as const) : (['mine'] as const)).map((scope) => (
                            <Pressable
                              key={scope} accessibilityRole="radio" accessibilityState={{ checked: resetScope === scope }}
                              onPress={() => { tick(); setResetScope(scope); }}
                              style={{ flex: 1, minHeight: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: resetScope === scope ? theme.card : 'transparent' }}>
                              <T weight="semibold" style={{ fontSize: 14, color: resetScope === scope ? theme.goldText : theme.textSoft }}>{scope === 'family' ? F.resetFamily : F.resetMine}</T>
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

                    {removable.length && removeWho ? (
                      <>
                        <Row theme={theme} label={F.remove} value={F.removeHint} open={open === 'remove'} onPress={() => toggle('remove')} />
                        {open === 'remove' ? (
                          <View ref={form} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6 }}>
                            {/* Who: one to choose from is not a question */}
                            <Pressable
                              accessibilityRole="button" accessibilityLabel={`${F.removeLabel}: ${removeWho.name}`} disabled={removable.length < 2}
                              onPress={async () => {
                                tick();
                                const id = await overlays.pick({ title: F.removeWho, options: removable.map((m) => ({ key: m.id, label: m.name })), selected: removeWho.id });
                                if (id) setRemoveId(id);
                              }}
                              style={{
                                flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12,
                                borderRadius: 12, borderWidth: 1, borderColor: theme.inputBorder, backgroundColor: theme.input,
                              }}>
                              <T numberOfLines={1} style={{ flex: 1 }}>{removeWho.name}</T>
                              {removable.length > 1 ? <Chevron color={theme.textMuted} still /> : null}
                            </Pressable>
                            <SmallButton theme={theme} label={F.removeButton} danger outline disabled={busy} onPress={removeMember} />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}
              </Group>

              <Group theme={theme} title={CATEGORY_TEXT.title} icon="tag" open={categoriesOpen} onToggle={() => flip('categories')} onStart={(y) => { starts.current.group.categories = y; }}>
                <Categories theme={theme} cats={view.categories} manager={view.family.manager} onChanged={refresh} onDragging={setLocked} />
              </Group>

              <Group theme={theme} title={RECURRING_TEXT.title} icon="repeat" open={recurringOpen} onToggle={() => flip('recurring')} onStart={(y) => { starts.current.group.recurring = y; }}>
                <Recurring theme={theme} view={view.recurring} />
              </Group>

              <Group
                theme={theme} title={ATTRIBUTION_TEXT.title} icon="sliders" open={attributionOpen}
                onToggle={() => flip('attribution')} onStart={(y) => { starts.current.group.attribution = y; }}>
                {/* One explanation for the three switches (his wording): each
                    used to repeat the same two lines with one word changed */}
                <T style={{ color: theme.textMuted, fontSize: 14, lineHeight: 21, marginBottom: 6 }}>{ATTRIBUTION_TEXT.intro}</T>
                {attributionRows({ ...view.attribution, ...moved }).map((row) => (
                  <SwitchRow
                    key={row.type} theme={theme} label={row.label} value={row.on}
                    onChange={(on) => setAttribution(row.type, on)}
                  />
                ))}
              </Group>

              {pushSupported ? (
                <Group theme={theme} title={PUSH_TEXT.title} icon="bell" open={pushOpen} onToggle={() => flip('push')} onStart={(y) => { starts.current.group.push = y; }}>
                  <SwitchRow
                    theme={theme} label={PUSH_TEXT.label} hint={pushNote || PUSH_TEXT.hint} value={pushOn}
                    disabled={pushBusy} onChange={setPush}
                  />
                </Group>
              ) : null}
            </View>

            {/* Right under the list, each a row like the ones above: importing
                (a once-a-month action) and signing out, quiet, in red words */}
            <Pressable
              accessibilityRole="link" onPress={() => { tick(); router.push('/import'); }}
              style={({ pressed }) => [cardStyle(theme), { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, opacity: pressed ? 0.7 : 1 }]}>
              <IconTile theme={theme} name="download" />
              <T weight="semibold" style={{ flex: 1, fontSize: 16 }}>{S.importLink}</T>
              <Onward color={theme.textMuted} size={16} />
            </Pressable>
            <Pressable
              accessibilityRole="button" onPress={() => { tick(); signOut(); }}
              style={({ pressed }) => [cardStyle(theme), { marginTop: 10, minHeight: 50, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 }]}>
              <T weight="semibold" style={{ color: theme.expense, fontSize: 15 }}>{S.signOut}</T>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, marginTop: 16 }}>
              <T style={{ color: theme.textMuted, fontSize: 13 }}>{S.contact}</T>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(S.contactHref).catch(() => undefined)}>
                <T weight="semibold" style={{ color: theme.goldText, fontSize: 13, textDecorationLine: 'underline' }}>{S.contactLink}</T>
              </Pressable>
            </View>
            <LegalLinks theme={theme} />
          </View>
        </ScrollView>
        <PullSpinner refreshing={refreshing} />
      </KeyboardAvoidingView>
    </View>
  );
}

const cardStyle = (theme: Theme) => ({
  backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, overflow: 'hidden',
} as const);

/**
 * The title and the family's name beside it, on the light top every screen
 * has in the Ivory look.
 */
function Top({ theme, top, family }: { theme: Theme; top: number; family: string }) {
  return (
    <IvoryTop theme={theme} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: top + 14, paddingHorizontal: 20, marginBottom: 12 }}>
      <T weight="medium" accessibilityRole="header" style={{ flex: 1, color: theme.heroText, fontSize: 21, marginBottom: 14 }}>{S.title}</T>
      {family ? (
        <T weight="medium" numberOfLines={1} style={{ flexShrink: 1, color: theme.heroTextMuted, fontSize: 16, marginBottom: 14 }}>{family}</T>
      ) : null}
    </IvoryTop>
  );
}

type IconName = 'user' | 'users' | 'sliders' | 'bell' | 'tag' | 'repeat' | 'home' | 'palette' | 'mail' | 'phone' | 'lock' | 'download' | 'face' | 'shield';

/** The site's line icons (`ui_icon`), in the size of a row. */
function Icon({ name, color, size = 18 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'user' ? <><Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><Circle cx={12} cy={7} r={4} /></> : null}
      {name === 'tag' ? <><Path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><Path d="M7 7h.01" /></> : null}
      {name === 'repeat' ? <><Path d="M17 1l4 4-4 4" /><Path d="M3 11V9a4 4 0 0 1 4-4h14" /><Path d="M7 23l-4-4 4-4" /><Path d="M21 13v2a4 4 0 0 1-4 4H3" /></> : null}
      {name === 'bell' ? <><Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><Path d="M13.73 21a2 2 0 0 1-3.46 0" /></> : null}
      {name === 'sliders' ? <><Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></> : null}
      {name === 'users' ? <><Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><Circle cx={9} cy={7} r={4} /><Path d="M23 21v-2a4 4 0 0 0-3-3.87" /><Path d="M16 3.13a4 4 0 0 1 0 7.75" /></> : null}
      {name === 'home' ? <><Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><Path d="M9 22V12h6v10" /></> : null}
      {name === 'palette' ? <><Path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.5a1.5 1.5 0 0 0-1.1 2.5A1.5 1.5 0 0 1 14.3 21 10 10 0 0 1 12 22z" /><Circle cx={7.5} cy={11} r={1} /><Circle cx={11} cy={7} r={1} /><Circle cx={16} cy={8.5} r={1} /></> : null}
      {name === 'mail' ? <><Rect x={3} y={5} width={18} height={14} rx={2} /><Path d="M3 7l9 6 9-6" /></> : null}
      {name === 'phone' ? <><Rect x={7} y={2} width={10} height={20} rx={2} /><Path d="M11 18h2" /></> : null}
      {name === 'lock' ? <><Rect x={4} y={11} width={16} height={10} rx={2} /><Path d="M8 11V7a4 4 0 0 1 8 0v4" /></> : null}
      {name === 'face' ? <><Path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><Path d="M9 9.5v1.5M15 9.5v1.5M9.5 15a3.6 3.6 0 0 0 5 0" /></> : null}
      {name === 'shield' ? <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /> : null}
      {name === 'download' ? <><Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><Path d="M7 10l5 5 5-5" /><Path d="M12 15V3" /></> : null}
    </Svg>
  );
}

/** A group's icon, in its small gold tile. */
function IconTile({ theme, name }: { theme: Theme; name: IconName }) {
  return (
    <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldDim }}>
      <Icon name={name} color={theme.goldText} size={17} />
    </View>
  );
}

/** One group: a thin row in the shared card, opening in place. */
function Group({ theme, title, icon, open, first, onToggle, onStart, children }: {
  theme: Theme; title: string; icon: IconName; open: boolean; first?: boolean; onToggle: () => void;
  /** Where the group starts in its card, each time the layout moves it. */
  onStart?: (y: number) => void; children: ReactNode;
}) {
  return (
    <View onLayout={(e) => onStart?.(e.nativeEvent.layout.y)} style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.divider }}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, opacity: pressed ? 0.7 : 1 })}>
        <IconTile theme={theme} name={icon} />
        {/* Weight 600: lighter, settings looked like a different font from the rest */}
        <T weight="semibold" style={{ flex: 1, fontSize: 16 }}>{title}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{children}</View> : null}
    </View>
  );
}

/**
 * An email or a phone number under a Hebrew name: written left to right, but
 * standing at the line's start like the Hebrew above it. A row lays it out
 * from the start, whichever side the phone calls "right".
 */
function Latin({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row' }}>{children}</View>;
}

function Divider({ theme }: { theme: Theme }) {
  return <View style={{ height: 1, backgroundColor: theme.divider, marginVertical: 12 }} />;
}

/** "אפשרויות מתקדמות": the group's rare actions, folded (the site's `<details>`). */
function Advanced({ theme, label, open, onPress }: { theme: Theme; label: string; open: boolean; onPress: () => void }) {
  return (
    <>
      <View style={{ height: 1, backgroundColor: theme.divider, marginTop: 8 }} />
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }}>
        <T style={{ flex: 1, color: theme.textMuted, fontSize: 15 }}>{label}</T>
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
  return <T weight="bold" accessibilityRole="header" style={{ color: theme.textMuted, fontSize: 12, marginTop: 10, marginBottom: 2 }}>{text}</T>;
}

/** What a final action takes away, in red on its own ground (the site's `.delete-account-warning`). */
function Warning({ theme, text }: { theme: Theme; text: string }) {
  return (
    <View style={{ backgroundColor: theme.dangerBg, borderStartWidth: 3, borderStartColor: theme.expense, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 }}>
      <T style={{ color: theme.expense, fontSize: 14, lineHeight: 21 }}>{text}</T>
    </View>
  );
}

/**
 * A row that says what is recorded and opens its editor under it (the site's
 * `.acct-row`); the arrow turns down while the editor is open, so the fields
 * read as belonging to that row. Without an icon: one of the quiet rows under
 * "advanced".
 */
/** The app's own lock: a row like the ones beside it, that ends in a switch and is the switch. */
function LockRow({ theme, face, label, hint, on, disabled, onChange }: {
  theme: Theme; face: boolean; label: string; hint: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch" accessibilityLabel={`${label}, ${hint}`} accessibilityState={{ checked: on, disabled }}
      disabled={disabled} onPress={() => onChange(!on)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: disabled ? 0.55 : 1 }}>
      <View style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.input }}>
        <Icon name={face ? 'face' : 'shield'} color={theme.goldText} />
      </View>
      <View style={{ flex: 1 }}>
        <T weight="semibold" style={{ fontSize: 15 }}>{label}</T>
        <T numberOfLines={2} style={{ color: theme.textMuted, fontSize: 12, marginTop: 1 }}>{hint}</T>
      </View>
      <SwitchMark theme={theme} on={on} />
    </Pressable>
  );
}

function Row({ theme, icon, label, value, ltr, open, extra, onPress }: {
  theme: Theme; icon?: IconName; label: string; value: string; ltr?: boolean; open?: boolean; extra?: ReactNode; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: open }} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
      {icon ? (
        <View style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.input }}>
          <Icon name={icon} color={theme.goldText} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <T weight="semibold" style={{ fontSize: 15 }}>{label}</T>
        {!value ? null : ltr
          ? <Latin><T ltr numberOfLines={1} style={{ flexShrink: 1, color: theme.textMuted, fontSize: 12, marginTop: 1 }}>{value}</T></Latin>
          : <T numberOfLines={icon ? 1 : 2} style={{ color: theme.textMuted, fontSize: 12, marginTop: 1 }}>{value}</T>}
      </View>
      {extra}
      <View style={{ transform: [{ rotate: open ? '-90deg' : '0deg' }] }}><Onward color={theme.textMuted} /></View>
    </Pressable>
  );
}

/** A row's editor. The line for an error takes no room until there is one. */
function Form({ theme, formRef, error, done, hint, busy, saveLabel, canSave, onSave, onCancel, children }: {
  theme: Theme; formRef: React.RefObject<ComponentRef<typeof View> | null>; error: string; done?: string; hint?: string;
  busy: boolean; saveLabel: string; canSave: boolean; onSave: () => void; onCancel: () => void; children: ReactNode;
}) {
  return (
    <View ref={formRef} style={{ gap: 12, paddingTop: 4, paddingBottom: 10 }}>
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

/** `bare`: the row above already names the field, so only a screen reader hears its label. `note`: a line under it. */
function Field({ theme, label, ltr, secret, bare, note, ...input }: TextInputProps & {
  theme: Theme; label: string; ltr?: boolean; secret?: boolean; bare?: boolean; note?: string;
}) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      {bare ? null : <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{label}</T>}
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
      {note ? <T style={{ color: theme.textMuted, fontSize: 12 }}>{note}</T> : null}
    </View>
  );
}

function SmallButton({ theme, label, primary, danger, outline, wide, disabled, onPress }: {
  theme: Theme; label: string; primary?: boolean; danger?: boolean; outline?: boolean; wide?: boolean; disabled?: boolean; onPress: () => void;
}) {
  const filled = (primary || danger) && !outline;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        alignSelf: wide ? 'stretch' : 'auto',
        backgroundColor: filled ? (danger ? theme.expense : theme.button) : 'transparent',
        borderWidth: filled ? 0 : 1, borderColor: danger ? theme.expense : theme.border,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 14, color: filled ? (danger ? '#FFFFFF' : theme.buttonText) : danger ? theme.expense : theme.text }}>{label}</T>
    </Pressable>
  );
}
