/**
 * The first screen of a new account (the site's `/onboarding`): a new family
 * or joining one by its code. A new family gets its name, whose transactions
 * are whose and its categories, then the invitation. Whoever joined a family
 * still being set up waits for whoever opened it.
 *
 * The home screen sends a family here when the server answers 409 with
 * `/onboarding`; there is no back from it, only signing out, as on the site.
 * Every sentence and decision is `lib/onboarding.ts`.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import { useInvite } from '../lib/invite';
import {
  addChip, codeReady, completeBody, countText, DEFAULT_ICON, FIRST_ATTRIBUTION, firstChips, ONBOARDING_TEXT as O,
  previewText, stepNumber, toggleChip, waitingText, type Attribution, type Chip, type OnboardingView, type Step,
} from '../lib/onboarding';
import { inviteMessage } from '../lib/settings';
import type { Kind } from '../lib/tx';
import { useScreen } from '../lib/useScreen';
import { font, useTheme, type Theme } from '../theme';
import { Segments, SwitchRow } from '../tx/fields';
import { card, ErrorState, hebrewField } from '../ui/kit';
import { T } from '../ui/T';

const KINDS: Kind[] = ['expense', 'income', 'savings'];

export default function Onboarding() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { api, signOut } = useAuth();
  const { state, retry, refresh } = useScreen<OnboardingView>('/api/screens/onboarding');
  const data = state.kind === 'ready' ? state.data : null;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const [step, setStep] = useState<Step>('choice');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [attribution, setAttribution] = useState<Attribution>(FIRST_ATTRIBUTION);
  const [chips, setChips] = useState<Chip[] | null>(null);
  const [tab, setTab] = useState<Kind>('expense');
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState(DEFAULT_ICON);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<{ text: string; ok: boolean } | null>(null);

  // An invitation link opened by someone with no family yet: the code step, filled in
  useInvite(true, (invited) => {
    setCode(invited);
    setError('');
    setStep((held) => (held === 'choice' || held === 'join' ? 'join' : held));
  });

  // What the server says, once: the name to begin with and the starter set
  useEffect(() => {
    if (!data) return;
    setFamilyName((held) => held || data.family_name);
    setChips((held) => held ?? firstChips(data.default_categories));
  }, [data]);

  // Nothing to set up any more (finished on another phone, the family changed): home
  const redirect = state.kind === 'error' ? state.redirect : null;
  useEffect(() => {
    if (redirect) home();
    // `home` only replaces the screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redirect]);

  // Which family a code is, while it is typed, so a wrong code is caught before joining
  useEffect(() => {
    setPreview(null);
    if (!codeReady(code)) return;
    let gone = false;
    const timer = setTimeout(async () => {
      try {
        const answer = await api.get<{ found?: boolean; name?: string }>(`/api/family/preview?code=${encodeURIComponent(code.trim())}`);
        if (!gone) setPreview({ text: previewText(Boolean(answer?.found), answer?.name), ok: Boolean(answer?.found) });
      } catch (e) {
        // Not found is an answer; anything else leaves the preview out: it is only a convenience
        if (!gone && e instanceof ApiError && e.status === 404) setPreview({ text: previewText(false), ok: false });
      }
    }, 350);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [code, api]);

  const home = () => {
    screens.invalidate();
    router.replace('/');
  };

  const goTo = (next: Step) => {
    tick();
    setError('');
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const join = async () => {
    const clean = code.trim();
    if (!clean) { setError(O.needCode); return; }
    if (busy) return;
    tick();
    setBusy(true);
    setError('');
    try {
      // A new account's own family has nothing in it to leave behind, as the site sends
      await api.post('/api/family/join', { code: clean, confirm: true });
      home();
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, O.joinFailed));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!chips || busy) return;
    const body = completeBody(familyName, chips, attribution);
    if (!body.categories.length) { setError(O.needCategory); return; }
    tick();
    setBusy(true);
    setError('');
    try {
      await api.post('/api/onboarding/complete', body);
      screens.invalidate();
      goTo('invite');
    } catch (e) {
      setError(failureText(e instanceof ApiError ? e : null, O.saveFailed));
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!chips) return;
    const next = addChip(chips, tab, newName, newIcon);
    if (!next) return;
    tick();
    setChips(next);
    setNewName('');
    setNewIcon(DEFAULT_ICON);
  };

  const waiting = data?.waiting_for ?? null;
  const shown: Step = waiting ? 'waiting' : step;
  const dot = stepNumber(shown);
  const counted = chips ? countText(chips, tab) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <View style={{ backgroundColor: theme.heroBg, paddingTop: insets.top + 28, paddingBottom: 56, alignItems: 'center', gap: 8 }}>
            <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.gold }}>
              <Svg width={30} height={30} viewBox="0 0 32 32" fill="none" stroke={theme.heroBg} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 21L12.5 13.5L17.5 18.5L27 9" />
                <Path d="M20 9H27V16" />
              </Svg>
            </View>
            <T weight="bold" style={{ color: theme.heroText, fontSize: 26 }}>{O.app}</T>
            <T style={{ color: theme.heroTextMuted, fontSize: 15 }}>{waiting ? O.taglineWaiting : O.tagline}</T>
          </View>

          <View style={[card(theme), { marginHorizontal: 16, marginTop: -32, gap: 14 }]}>
            {state.kind === 'error' && !redirect ? (
              <ErrorState theme={theme} message={state.message || O.loadFailed} onRetry={retry} />
            ) : !data || !chips ? (
              <View style={{ height: 160 }} />
            ) : (
              <>
                {dot ? <Dots theme={theme} at={dot} /> : null}
                {error ? (
                  <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 14 }}>{error}</T>
                ) : null}

                {shown === 'waiting' && waiting ? (
                  <>
                    <Title theme={theme}>{O.waitingTitle}</Title>
                    <Sub theme={theme}>{waitingText(waiting)}</Sub>
                    <Actions><Button theme={theme} label={O.refresh} primary onPress={() => { tick(); refresh(); }} /></Actions>
                  </>
                ) : null}

                {shown === 'choice' ? (
                  <>
                    <Title theme={theme}>{O.welcomeTitle}</Title>
                    <Sub theme={theme}>{O.welcomeSub}</Sub>
                    <Choice theme={theme} icon="plus" title={O.createTitle} sub={O.createSub} onPress={() => goTo('name')} />
                    <Choice theme={theme} icon="users" title={O.joinTitle} sub={O.joinSub} onPress={() => goTo('join')} />
                  </>
                ) : null}

                {shown === 'join' ? (
                  <>
                    <Title theme={theme}>{O.codeTitle}</Title>
                    <Sub theme={theme}>{O.codeSub}</Sub>
                    <Field
                      theme={theme} label={O.codeLabel} value={code} onChangeText={(v) => setCode(v.toUpperCase())} ltr
                      placeholder={O.codePlaceholder} maxLength={12} autoCapitalize="characters"
                      returnKeyType="go" onSubmitEditing={join}
                    />
                    {preview ? (
                      <T style={{ color: preview.ok ? theme.income : theme.expense, fontSize: 13 }}>{preview.text}</T>
                    ) : null}
                    <Actions>
                      <Button theme={theme} label={O.back} onPress={() => goTo('choice')} />
                      <Button theme={theme} label={busy ? O.joining : O.join} primary disabled={busy} onPress={join} />
                    </Actions>
                  </>
                ) : null}

                {shown === 'name' ? (
                  <>
                    <Title theme={theme}>{O.nameTitle}</Title>
                    <Sub theme={theme}>{O.nameSub}</Sub>
                    <Field
                      theme={theme} label={O.nameLabel} value={familyName} onChangeText={setFamilyName}
                      placeholder={O.namePlaceholder} maxLength={50} returnKeyType="next"
                      onSubmitEditing={() => (familyName.trim() ? goTo('track') : setError(O.needName))}
                    />
                    <Actions>
                      <Button theme={theme} label={O.back} onPress={() => goTo('choice')} />
                      <Button theme={theme} label={O.next} primary onPress={() => (familyName.trim() ? goTo('track') : setError(O.needName))} />
                    </Actions>
                  </>
                ) : null}

                {shown === 'track' ? (
                  <>
                    <Title theme={theme}>{O.trackTitle}</Title>
                    <Sub theme={theme}>{O.trackSub}</Sub>
                    <View style={{ gap: 4 }}>
                      {KINDS.map((kind) => (
                        <SwitchRow
                          key={kind} theme={theme} label={O.track[kind].label} hint={O.track[kind].note} value={attribution[kind]}
                          onChange={(on) => { tick(); setAttribution((held) => ({ ...held, [kind]: on })); }}
                        />
                      ))}
                    </View>
                    <Actions>
                      <Button theme={theme} label={O.back} onPress={() => goTo('name')} />
                      <Button theme={theme} label={O.next} primary onPress={() => goTo('categories')} />
                    </Actions>
                  </>
                ) : null}

                {shown === 'categories' ? (
                  <>
                    <Title theme={theme}>{O.categoriesTitle}</Title>
                    <View style={{ gap: 2 }}>
                      {O.legend.map((line) => <Sub key={line} theme={theme}>{line}</Sub>)}
                    </View>
                    <Segments
                      theme={theme} label={O.categoriesTitle} value={tab} onChange={(k) => { tick(); setTab(k); }}
                      options={KINDS.map((kind) => ({ key: kind, label: O.tabs[kind] }))}
                    />
                    {counted ? (
                      <T accessibilityLiveRegion="polite" style={{ color: counted.empty ? theme.expense : theme.textMuted, fontSize: 13 }}>{counted.text}</T>
                    ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {chips.filter((c) => c.type === tab).map((c) => (
                        <Pressable
                          key={c.key} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: c.on }}
                          onPress={() => { tick(); setChips((held) => (held ? toggleChip(held, c.key) : held)); }}
                          style={({ pressed }) => ({
                            flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12,
                            borderWidth: 1.5, borderColor: c.on ? theme.gold : theme.border,
                            backgroundColor: c.on ? theme.goldDim : theme.card, opacity: pressed ? 0.7 : c.on ? 1 : 0.6,
                          })}>
                          <T style={{ fontSize: 16 }}>{c.icon}</T>
                          <T weight={c.on ? 'semibold' : 'regular'} style={{ color: c.on ? theme.goldText : theme.textSoft, fontSize: 14 }}>{c.name}</T>
                          {c.on ? <T weight="bold" style={{ color: theme.goldText, fontSize: 13 }}>✓</T> : null}
                        </Pressable>
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        accessibilityLabel={O.iconLabel} value={newIcon} onChangeText={setNewIcon} maxLength={2}
                        style={[inputStyle(theme), { width: 48, textAlign: 'center' }]}
                      />
                      <TextInput
                        accessibilityLabel={O.newLabel} value={newName} onChangeText={setNewName} placeholder={O.newPlaceholder}
                        placeholderTextColor={theme.textMuted} returnKeyType="done" onSubmitEditing={add}
                        style={[hebrewField, inputStyle(theme), { flex: 1 }]}
                      />
                      <Button theme={theme} label={O.add} small onPress={add} />
                    </View>
                    <Actions>
                      <Button theme={theme} label={O.back} onPress={() => goTo('track')} />
                      <Button theme={theme} label={busy ? O.saving : O.finish} primary disabled={busy} onPress={finish} />
                    </Actions>
                  </>
                ) : null}

                {shown === 'invite' ? (
                  <>
                    <Title theme={theme}>{O.readyTitle}</Title>
                    <Sub theme={theme}>{O.readySub}</Sub>
                    <View style={{ alignItems: 'center', gap: 8, padding: 16, borderRadius: 14, backgroundColor: theme.track }}>
                      <T style={{ color: theme.textMuted, fontSize: 13 }}>{O.codeYours}</T>
                      <T weight="bold" selectable style={{ fontSize: 26, letterSpacing: 3, writingDirection: 'ltr' }}>{data.invite_code}</T>
                      <Button
                        theme={theme} label={O.share} small
                        onPress={() => { tick(); Share.share({ message: inviteMessage(data.invite_code, familyName.trim()) }).catch(() => undefined); }}
                      />
                    </View>
                    <Actions><Button theme={theme} label={O.toApp} primary onPress={() => { tick(); home(); }} /></Actions>
                  </>
                ) : null}
              </>
            )}

            {/* The only way out, as on the site: a wrong email or a wrong family's code */}
            {shown !== 'invite' ? (
              <Pressable accessibilityRole="button" onPress={() => { tick(); signOut(); }} hitSlop={8} style={{ alignSelf: 'center', paddingTop: 4 }}>
                <T style={{ color: theme.textMuted, fontSize: 14, textDecorationLine: 'underline' }}>{O.signOut}</T>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Title({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <T weight="bold" accessibilityRole="header" style={{ color: theme.text, fontSize: 20 }}>{children}</T>;
}

function Sub({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <T style={{ color: theme.textSoft, fontSize: 14, lineHeight: 21 }}>{children}</T>;
}

function Actions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>{children}</View>;
}

/** The three steps of a new family, the one it is at marked. */
function Dots({ theme, at }: { theme: Theme; at: 1 | 2 | 3 }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center' }}>
          {n > 1 ? <View style={{ width: 28, height: 2, backgroundColor: n <= at ? theme.gold : theme.divider }} /> : null}
          <View style={{
            width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
            backgroundColor: n <= at ? theme.gold : theme.track,
          }}>
            <T weight="bold" style={{ color: n <= at ? theme.heroBg : theme.textMuted, fontSize: 13 }}>{n}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** One of the two ways to begin. */
function Choice({ theme, icon, title, sub, onPress }: { theme: Theme; icon: 'plus' | 'users'; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14,
        borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.track : theme.card,
      })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldDim }}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          {icon === 'plus' ? (
            <Path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8" />
          ) : (
            <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
          )}
        </Svg>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="semibold" style={{ color: theme.text, fontSize: 16 }}>{title}</T>
        <T style={{ color: theme.textMuted, fontSize: 13 }}>{sub}</T>
      </View>
    </Pressable>
  );
}

function inputStyle(theme: Theme) {
  return {
    fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
    borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
  } as const;
}

function Field({ theme, label, ltr, ...input }: TextInputProps & { theme: Theme; label: string; ltr?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{label}</T>
      <TextInput
        accessibilityLabel={label} placeholderTextColor={theme.textMuted} autoCorrect={!ltr} {...input}
        style={[ltr ? { textAlign: 'right', writingDirection: 'ltr' } : hebrewField, inputStyle(theme)]}
      />
    </View>
  );
}

function Button({ theme, label, primary, small, disabled, onPress }: {
  theme: Theme; label: string; primary?: boolean; small?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        flex: small ? undefined : 1, minHeight: small ? 40 : 48, paddingHorizontal: 14, borderRadius: 12,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? (disabled ? theme.switchOff : theme.submit) : theme.track,
        opacity: pressed ? 0.7 : 1,
      })}>
      <T weight="bold" style={{ color: primary ? theme.submitText : theme.text, fontSize: small ? 14 : 15 }}>{label}</T>
    </Pressable>
  );
}
