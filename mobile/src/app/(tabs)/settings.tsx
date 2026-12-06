/**
 * Settings (the site's `settings_view.html` and `settings.js`). The top says
 * who is signed in and to which family; under it the groups, each opening in
 * place, as on the site.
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
  KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { ApiError, failureText } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { screens } from '../../lib/cache';
import { tick } from '../../lib/haptics';
import {
  emailFormProblem, passwordFormProblem, profileBody, profileChanged, profileForm, profileProblem,
  SETTINGS_PATH, SETTINGS_TEXT as S, workplaceChanged, type PasswordForm, type ProfileForm, type SettingsView,
} from '../../lib/settings';
import { useScreen } from '../../lib/useScreen';
import { font, useTheme, type Theme } from '../../theme';
import { Chevron, ErrorState, hebrewField, OfflineNote, Onward, ScreenSkeleton, useDockSpace } from '../../ui/kit';
import { useOverlays } from '../../ui/overlays';
import { T } from '../../ui/T';

type Open = 'profile' | 'email' | 'phone' | 'password' | 'delete' | null;
const NO_PASSWORD: PasswordForm = { current: '', next: '', confirm: '' };

export default function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const { api, signOut } = useAuth();
  const overlays = useOverlays();
  const router = useRouter();
  const { state, refreshing, refresh, retry, offline } = useScreen<SettingsView>(SETTINGS_PATH);
  const view = state.kind === 'ready' ? state.data : null;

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

              <View style={{ height: 1, backgroundColor: theme.divider, marginVertical: 8 }} />
              <Pressable
                accessibilityRole="button" accessibilityState={{ expanded: advanced }}
                onPress={() => { tick(); setAdvanced((a) => !a); if (open === 'delete') close(); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
                <T weight="semibold" style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>{S.advanced}</T>
                <Chevron color={theme.textMuted} open={advanced} />
              </Pressable>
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

type IconName = 'user' | 'palette' | 'mail' | 'phone' | 'lock';

/** The site's line icons (`ui_icon`), in the size of a row. */
function Icon({ name, color }: { name: IconName; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'user' ? <><Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><Circle cx={12} cy={7} r={4} /></> : null}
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
