/**
 * The screen before signing in, as on the site (`login.html`): signing in,
 * opening an account, and "forgot your password". One screen with three
 * views, so nothing typed is lost moving between them. Every sentence and
 * check of the other two views is `lib/signup.ts`.
 */
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, useColorScheme, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';

import { ApiError, failureText, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cleanInvite } from '../lib/invite';
import { hasSeen } from '../lib/seen';
import { opensOnWelcome } from '../lib/welcome';
import { legalUrl } from '../lib/settings';
import { LegalLinks } from '../ui/LegalLinks';
import {
  CODE_TEXT as C, EMPTY_SIGNUP, FORGOT_TEXT as F, SIGNUP_TEXT as S, codeDigits, firstProblem, forgotEmailFrom, formProblems,
  signupBody, type SignupField, type SignupForm,
} from '../lib/signup';
import { font, useTheme, type Theme } from '../theme';
import { hebrewField } from '../ui/kit';
import { T } from '../ui/T';
import { Mark } from '../ui/Top';
import { Welcome } from '../ui/Welcome';
import * as AppleAuthentication from 'expo-apple-authentication';
import { appleAvailable, appleCancelled } from '../lib/apple';
import { splitName } from '../lib/oauth';
import { googleAvailable, googleCancelled } from '../lib/google';
import { GoogleButton } from '../ui/GoogleButton';

type View_ = 'welcome' | 'login' | 'signup' | 'forgot' | 'code' | 'profile';
type Input = ComponentRef<typeof TextInput>;

export default function Login() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { api, signIn, signUp, verifyCode, signInWithApple, signInWithGoogle, completeProfile } = useAuth();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const params = useLocalSearchParams<{ invite?: string; at?: string }>();
  // A phone nobody has signed in on opens on the welcome, as the site's landing page
  const [view, setView] = useState<View_>(() => (opensOnWelcome(hasSeen(), Boolean(cleanInvite(params.invite))) ? 'welcome' : 'login'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Signing in
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Opening an account
  const [form, setForm] = useState<SignupForm>(EMPTY_SIGNUP);
  const [touched, setTouched] = useState<Partial<Record<SignupField, boolean>>>({});
  const refs = useRef<Partial<Record<keyof SignupForm, Input | null>>>({});

  // Forgot
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  // Sign in with Apple, and the short screen after a first one (8.12.2026)
  const [appleReady, setAppleReady] = useState(false);
  const [profile, setProfile] = useState({ first_name: '', last_name: '', phone: '', invite_code: '' });
  useEffect(() => {
    let live = true;
    appleAvailable().then((ok) => live && setAppleReady(ok));
    return () => {
      live = false;
    };
  }, []);

  // The code from the sign-up email (email confirmation, 8.12.2026)
  const [codeEmail, setCodeEmail] = useState('');
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);

  // An invitation link (`app/join/[code].tsx`): opening an account, the code
  // carried along, as the site's `/signup?invite=`. `at` is new for every link.
  const { invite, at } = params;
  useEffect(() => {
    const code = cleanInvite(invite);
    if (!code) return;
    setForm((held) => ({ ...held, invite_code: code }));
    setView('signup');
    setError(null);
    setNotice(null);
  }, [invite, at]);

  function show(next: View_) {
    setView(next);
    setError(null);
    setSent(false);
    setResent(false);
    if (next === 'forgot' && !email) setEmail(forgotEmailFrom(identifier));
    if (next !== 'login') setNotice(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  async function submitLogin() {
    if (busy) return; // a second tap while the first is on its way
    if (!identifier.trim() || !password) {
      setError('נא למלא מייל או טלפון, וסיסמה');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(identifier.trim(), password);
    } catch (e) {
      setBusy(false);
      // An account that never typed the code from the email: a fresh code was
      // sent, so ask for it here instead of a dead end
      if (e instanceof ApiError && e.data?.needs_code && typeof e.data.email === 'string') {
        setCodeEmail(e.data.email);
        setCode('');
        show('code');
        setNotice(null);
        setResent(true);
        return;
      }
      setError(e instanceof ApiError ? e.message : MESSAGES.server);
    }
  }

  async function submitSignup() {
    if (busy) return;
    const stop = firstProblem(form);
    if (stop) {
      // Every field is checked from now on, and the first wrong one is where to go
      setTouched({ first_name: true, last_name: true, email: true, phone: true, password: true, password_confirm: true });
      refs.current[stop]?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const answer = await signUp(signupBody(form));
      if (!answer.signedIn && answer.needsCode) {
        // The account waits for the code from the email: ask for it here,
        // without leaving the app
        setCodeEmail(answer.email || form.email.trim());
        setCode('');
        setBusy(false);
        show('code');
        return;
      }
      if (!answer.signedIn) {
        // The account exists, but no session opened: sign in with it
        setIdentifier(form.email.trim());
        setPassword('');
        setNotice(answer.message || null);
        setBusy(false);
        show('login');
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : MESSAGES.server);
      setBusy(false);
    }
  }

  async function startApple() {
    return startProvider('apple');
  }

  async function startGoogle() {
    return startProvider('google');
  }

  async function startProvider(provider: 'apple' | 'google') {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const answer = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      if (!answer) {
        setBusy(false);
        return;
      }
      if (answer.needsProfile) {
        const { first, last } = splitName(answer.name);
        setProfile({ first_name: first, last_name: last, phone: '',
          invite_code: form.invite_code || cleanInvite(params.invite) });
        setBusy(false);
        show('profile');
      }
    } catch (e) {
      setBusy(false);
      if (appleCancelled(e) || googleCancelled(e)) return;
      if (view === 'welcome') show('login');
      setError(e instanceof ApiError ? e.message
        : `ההתחברות עם ${provider === 'apple' ? 'Apple' : 'Google'} לא הצליחה — נסו שוב`);
    }
  }

  async function submitProfile() {
    if (busy) return;
    if (!profile.first_name.trim() || !profile.last_name.trim() || !profile.phone.trim()) {
      setError('נא למלא שם פרטי, שם משפחה וטלפון');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await completeProfile(profile);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : MESSAGES.server);
      setBusy(false);
    }
  }

  async function submitCode() {
    if (busy) return;
    const digits = codeDigits(code);
    if (!digits) {
      setError(C.needCode);
      return;
    }
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      await verifyCode(codeEmail, digits);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : MESSAGES.server);
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busy) return;
    setError(null);
    try {
      await api.resendCode(codeEmail);
      setResent(true);
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, MESSAGES.server));
    }
  }

  async function submitForgot() {
    if (busy) return;
    setError(null);
    setSent(false);
    if (!email.trim()) {
      setError(F.needEmail);
      return;
    }
    setBusy(true);
    try {
      await api.post('/api/auth/forgot', { email: email.trim() });
      setSent(true);
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, F.failed));
    } finally {
      setBusy(false);
    }
  }

  const set = (field: keyof SignupForm) => (value: string) => setForm((f) => ({ ...f, [field]: value }));
  const leave = (field: SignupField) => () => {
    if (form[field]) setTouched((t) => ({ ...t, [field]: true }));
  };
  const problems = formProblems(form, touched);

  // Signing in shows the mark and the name alone (Matan, 6.12.2026); the
  // other two views say what they are, under a smaller mark.
  const title = view === 'signup' ? S.title : view === 'forgot' ? F.title : view === 'code' ? C.title
    : view === 'profile' ? 'כמעט סיימנו' : null;
  const sub = view === 'forgot' ? F.lede : view === 'code' ? C.lede(codeEmail)
    : view === 'profile' ? 'עוד כמה פרטים והחשבון מוכן' : null;
  const mark = view === 'login' ? 112 : 64;

  if (view === 'welcome') {
    return <Welcome onSignup={() => show('signup')} onLogin={() => show('login')} onApple={appleReady ? startApple : undefined}
      onGoogle={googleAvailable() ? startGoogle : undefined} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: 28 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginTop: view === 'login' ? 56 : 0 }}>
            <Mark theme={theme} size={mark} />
            <T weight="bold" accessibilityRole={title ? undefined : 'header'}
              style={{ fontSize: view === 'login' ? 30 : 20, marginTop: view === 'login' ? 18 : 10, writingDirection: 'ltr' }}>
              SmartFin+
            </T>
          </View>

          {title ? <T weight="bold" accessibilityRole="header" style={{ fontSize: 26, marginTop: 22 }}>{title}</T> : null}
          {sub ? <T style={{ color: theme.textMuted, marginTop: 6 }}>{sub}</T> : null}
          {view === 'login' ? <View style={{ height: 8 }} /> : null}

          {notice && view === 'login' ? (
            <View accessibilityRole="alert" style={{ backgroundColor: theme.track, borderRadius: 12, padding: 12, marginTop: 16 }}>
              <T style={{ fontSize: 15 }}>{notice}</T>
            </View>
          ) : null}

          {view === 'login' ? (
            <>
              {appleReady ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={16}
                  style={{ height: 52, width: '100%', marginTop: 16 }}
                  onPress={startApple}
                />
              ) : null}
              {googleAvailable() ? (
                <View style={{ marginTop: 10 }}><GoogleButton height={52} onPress={startGoogle} /></View>
              ) : null}
              <Field theme={theme} label="מייל או טלפון">
                <TextInput
                  accessibilityLabel="מייל או טלפון"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  keyboardType="email-address"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  style={[inputStyle(theme), ltr]}
                />
              </Field>
              <Field theme={theme} label="סיסמה">
                <Secret
                  theme={theme} inputRef={passwordRef} label="סיסמה" value={password} onChangeText={setPassword}
                  shown={shown} onToggle={() => setShown(!shown)}
                  autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submitLogin}
                />
              </Field>
              <LinkButton theme={theme} label={F.link} onPress={() => show('forgot')} style={{ alignSelf: 'flex-start', marginTop: 12 }} />
              <ErrorBox theme={theme} text={error} />
              <Submit theme={theme} busy={busy} label="התחברות" onPress={submitLogin} />
            </>
          ) : null}

          {view === 'signup' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field theme={theme} label={S.first} required problem={problems.first_name}>
                    <TextInput
                      ref={(r) => { refs.current.first_name = r; }}
                      accessibilityLabel={S.first} value={form.first_name} onChangeText={set('first_name')} onBlur={leave('first_name')}
                      autoComplete="given-name" textContentType="givenName" returnKeyType="next"
                      onSubmitEditing={() => refs.current.last_name?.focus()}
                      style={[inputStyle(theme, Boolean(problems.first_name)), hebrewField]}
                    />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field theme={theme} label={S.last} required problem={problems.last_name}>
                    <TextInput
                      ref={(r) => { refs.current.last_name = r; }}
                      accessibilityLabel={S.last} value={form.last_name} onChangeText={set('last_name')} onBlur={leave('last_name')}
                      autoComplete="family-name" textContentType="familyName" returnKeyType="next"
                      onSubmitEditing={() => refs.current.email?.focus()}
                      style={[inputStyle(theme, Boolean(problems.last_name)), hebrewField]}
                    />
                  </Field>
                </View>
              </View>
              <Field theme={theme} label={S.email} required problem={problems.email}>
                <TextInput
                  ref={(r) => { refs.current.email = r; }}
                  accessibilityLabel={S.email} value={form.email} onChangeText={set('email')} onBlur={leave('email')}
                  autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
                  keyboardType="email-address" returnKeyType="next" onSubmitEditing={() => refs.current.phone?.focus()}
                  style={[inputStyle(theme, Boolean(problems.email)), ltr]}
                />
              </Field>
              <Field theme={theme} label={S.phone} required problem={problems.phone}>
                <TextInput
                  ref={(r) => { refs.current.phone = r; }}
                  accessibilityLabel={S.phone} value={form.phone} onChangeText={set('phone')} onBlur={leave('phone')}
                  autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad"
                  style={[inputStyle(theme, Boolean(problems.phone)), ltr]}
                />
              </Field>
              <Field theme={theme} label={S.password} required problem={problems.password} hint={S.passwordHint}>
                <Secret
                  theme={theme} inputRef={(r) => { refs.current.password = r; }} label={S.password}
                  value={form.password} onChangeText={set('password')} onBlur={leave('password')}
                  shown={shown} onToggle={() => setShown(!shown)} invalid={Boolean(problems.password)}
                  autoComplete="new-password" textContentType="newPassword" returnKeyType="next"
                  onSubmitEditing={() => refs.current.password_confirm?.focus()}
                />
              </Field>
              <Field theme={theme} label={S.confirm} required problem={problems.password_confirm}>
                <Secret
                  theme={theme} inputRef={(r) => { refs.current.password_confirm = r; }} label={S.confirm}
                  value={form.password_confirm} onChangeText={set('password_confirm')} onBlur={leave('password_confirm')}
                  shown={shown} onToggle={() => setShown(!shown)} invalid={Boolean(problems.password_confirm)}
                  autoComplete="new-password" textContentType="newPassword" returnKeyType="go"
                  onSubmitEditing={submitSignup}
                />
              </Field>
              {/* No invite-code field (Matan, 6.12.2026): a code is typed on the
                  screen after this one. A code that came with an invitation
                  link is in `form.invite_code` and is sent along, unseen. */}
              <ErrorBox theme={theme} text={error} />
              {/* What signing up agrees to: above the button, in the middle */}
              <T center style={{ color: theme.textMuted, fontSize: 13, marginTop: 20, marginBottom: -8, lineHeight: 20 }}>
                {S.legalBefore}
                <T accessibilityRole="link" style={{ color: theme.goldText, fontSize: 13, textDecorationLine: 'underline' }}
                  onPress={() => Linking.openURL(legalUrl('terms')).catch(() => undefined)}>{S.terms}</T>
                {S.legalMiddle}
                <T accessibilityRole="link" style={{ color: theme.goldText, fontSize: 13, textDecorationLine: 'underline' }}
                  onPress={() => Linking.openURL(legalUrl('privacy')).catch(() => undefined)}>{S.privacy}</T>
                {S.legalAfter}
              </T>
              <Submit theme={theme} busy={busy} label={S.submit} onPress={submitSignup} />
            </>
          ) : null}

          {view === 'forgot' ? (
            <>
              <Field theme={theme} label={F.email}>
                <TextInput
                  accessibilityLabel={F.email} value={email} onChangeText={setEmail}
                  autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
                  keyboardType="email-address" returnKeyType="send" onSubmitEditing={submitForgot}
                  style={[inputStyle(theme), ltr]}
                />
              </Field>
              <ErrorBox theme={theme} text={error} />
              {sent ? (
                <View accessibilityRole="alert" style={{ backgroundColor: theme.track, borderRadius: 12, padding: 12, marginTop: 16 }}>
                  <T style={{ color: theme.income, fontSize: 15 }}>{F.sent}</T>
                </View>
              ) : null}
              <Submit theme={theme} busy={busy} label={F.send} onPress={submitForgot} />
              <LinkButton theme={theme} label={F.back} onPress={() => show('login')} style={{ alignSelf: 'center', marginTop: 16 }} />
            </>
          ) : null}

          {view === 'profile' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field theme={theme} label={S.first}>
                    <TextInput accessibilityLabel={S.first} value={profile.first_name} autoComplete="given-name"
                      onChangeText={(v) => setProfile((p) => ({ ...p, first_name: v }))} style={inputStyle(theme)} />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field theme={theme} label={S.last}>
                    <TextInput accessibilityLabel={S.last} value={profile.last_name} autoComplete="family-name"
                      onChangeText={(v) => setProfile((p) => ({ ...p, last_name: v }))} style={inputStyle(theme)} />
                  </Field>
                </View>
              </View>
              <Field theme={theme} label={S.phone}>
                <TextInput accessibilityLabel={S.phone} value={profile.phone} keyboardType="phone-pad" autoComplete="tel"
                  textContentType="telephoneNumber" onChangeText={(v) => setProfile((p) => ({ ...p, phone: v }))}
                  style={[inputStyle(theme), ltr]} />
              </Field>
              <Field theme={theme} label="קוד הזמנה למשפחה (לא חובה)">
                <TextInput accessibilityLabel="קוד הזמנה למשפחה" value={profile.invite_code} autoCapitalize="characters"
                  autoCorrect={false} onChangeText={(v) => setProfile((p) => ({ ...p, invite_code: v }))}
                  style={[inputStyle(theme), ltr]} />
              </Field>
              <ErrorBox theme={theme} text={error} />
              <Submit theme={theme} busy={busy} label="סיום" onPress={submitProfile} />
            </>
          ) : null}

          {view === 'code' ? (
            <>
              <Field theme={theme} label={C.code}>
                <TextInput
                  accessibilityLabel={C.code} value={code} onChangeText={(v) => setCode(codeDigits(v))}
                  autoFocus keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                  returnKeyType="go" onSubmitEditing={submitCode} maxLength={10}
                  style={[inputStyle(theme), ltr, { textAlign: 'center', fontSize: 24, letterSpacing: 6 }]}
                />
              </Field>
              <ErrorBox theme={theme} text={error} />
              {resent ? (
                <View accessibilityRole="alert" style={{ backgroundColor: theme.track, borderRadius: 12, padding: 12, marginTop: 16 }}>
                  <T style={{ color: theme.income, fontSize: 15 }}>{C.resent}</T>
                </View>
              ) : null}
              <Submit theme={theme} busy={busy} label={C.submit} onPress={submitCode} />
              <LinkButton theme={theme} label={C.resend} onPress={resendCode} style={{ alignSelf: 'center', marginTop: 16 }} />
              <LinkButton theme={theme} label={C.back} onPress={() => { setIdentifier(codeEmail); show('login'); }}
                style={{ alignSelf: 'center', marginTop: 12 }} />
            </>
          ) : null}

          <View style={{ flex: 1 }} />
          {view !== 'forgot' && view !== 'code' && view !== 'profile' ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 32 }}>
              <T style={{ color: theme.textMuted, fontSize: 15 }}>{view === 'login' ? S.toSignup : S.toLogin}</T>
              <LinkButton
                theme={theme} label={view === 'login' ? S.toSignupLink : S.toLoginLink}
                onPress={() => show(view === 'login' ? 'signup' : 'login')}
              />
            </View>
          ) : null}
          <LegalLinks theme={theme} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const ltr = { textAlign: 'left', writingDirection: 'ltr' } as const;

function inputStyle(theme: Theme, invalid = false) {
  return {
    backgroundColor: theme.input,
    borderColor: invalid ? theme.expense : theme.inputBorder,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 54,
    fontFamily: font.regular,
    fontSize: 17,
    color: theme.text,
  } as const;
}

/** A label (with a star when the field is a must), the field, and under it what is wrong with it, or else its hint. */
function Field({ theme, label, required, problem, hint, children }: {
  theme: Theme; label: string; required?: boolean; problem?: string; hint?: string; children: ReactNode;
}) {
  return (
    <View style={{ marginTop: 18 }}>
      <T weight="semibold" style={{ fontSize: 14, marginBottom: 8 }}>
        {label}
        {/* A field that must be filled (Matan, 6.12.2026). The field's own label says it to a screen reader. */}
        {required ? <T weight="semibold" accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 14, color: theme.expense }}> *</T> : null}
      </T>
      {children}
      {problem ? (
        <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13, marginTop: 6 }}>{problem}</T>
      ) : hint ? (
        <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 6 }}>{hint}</T>
      ) : null}
    </View>
  );
}

/** A password, with "show" and "hide". */
function Secret({ theme, inputRef, label, shown, onToggle, invalid, ...props }: TextInputProps & {
  theme: Theme; inputRef: Ref<Input>; label: string; shown: boolean; onToggle: () => void; invalid?: boolean;
}) {
  return (
    <View>
      <TextInput
        ref={inputRef} accessibilityLabel={label} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false}
        {...props}
        style={[inputStyle(theme, invalid), ltr, { paddingEnd: 56 }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
        onPress={onToggle}
        hitSlop={8}
        style={{ position: 'absolute', end: 6, top: 5, height: 44, width: 44, alignItems: 'center', justifyContent: 'center' }}>
        {/* An eye, and an eye with a line through it while the password shows */}
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={theme.textMuted}
          strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
          <Circle cx={12} cy={12} r={3} />
          {shown ? <Line x1={4} y1={4} x2={20} y2={20} /> : null}
        </Svg>
      </Pressable>
    </View>
  );
}

function ErrorBox({ theme, text }: { theme: Theme; text: string | null }) {
  if (!text) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{ backgroundColor: theme.dangerBg, borderRadius: 12, padding: 12, marginTop: 16 }}>
      <T style={{ color: theme.expense, fontSize: 15 }}>{text}</T>
    </View>
  );
}

function Submit({ theme, busy, label, onPress }: { theme: Theme; busy: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => ({
        backgroundColor: theme.button, borderRadius: 16, height: 54, marginTop: 24,
        alignItems: 'center', justifyContent: 'center', opacity: pressed || busy ? 0.8 : 1,
      })}>
      {busy ? <ActivityIndicator color={theme.buttonText} /> : <T weight="bold" style={{ color: theme.buttonText, fontSize: 18 }}>{label}</T>}
    </Pressable>
  );
}

function LinkButton({ theme, label, onPress, style }: { theme: Theme; label: string; onPress: () => void; style?: object }) {
  return (
    <Pressable accessibilityRole="link" hitSlop={10} onPress={onPress} style={style}>
      <T weight="semibold" style={{ color: theme.goldText, fontSize: 15, textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}
