/**
 * The first screens of a new account (the site's `/onboarding`): a new family
 * or joining one by its code. A new family gets its name and its categories,
 * then the invitation. Whoever joined a family still being set up waits for
 * whoever opened it.
 *
 * The frame is the sign-in screen's (Matan, 6.12.2026): light, the mark and
 * the name at the same place and size, one heading and one wide button a
 * screen, and "חזרה" as a small pill in the corner.
 *
 * The home screen sends a family here when the server answers 409 with
 * `/onboarding`. Every sentence and decision is `lib/onboarding.ts`.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import { useInvite } from '../lib/invite';
import { ICON_GROUPS, suggestIcon } from '../lib/icons';
import {
  addChip, backFrom, canSignOut, codeReady, completeBody, countText, DEFAULT_ICON, firstChips, ONBOARDING_TEXT as O,
  previewText, stepNumber, toggleChip, waitingText, type Chip, type OnboardingView, type Step,
} from '../lib/onboarding';
import { inviteMessage } from '../lib/settings';
import type { Kind } from '../lib/tx';
import { useScreen } from '../lib/useScreen';
import { font, useTheme, type Theme } from '../theme';
import { Segments } from '../tx/fields';
import { ErrorState, hebrewField } from '../ui/kit';
import { Sheet } from '../ui/overlays';
import { T } from '../ui/T';

const KINDS: Kind[] = ['expense', 'income', 'savings'];
/** The icons the settings offer, in one grid, after "none yet". */
const ICONS = [DEFAULT_ICON, ...ICON_GROUPS.flatMap(([, icons]) => icons)];

export default function Onboarding() {
  const theme = useTheme();
  const router = useRouter();
  const { api, signOut } = useAuth();
  const { state, retry, refresh } = useScreen<OnboardingView>('/api/screens/onboarding');
  const data = state.kind === 'ready' ? state.data : null;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const [step, setStep] = useState<Step>('choice');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [chips, setChips] = useState<Chip[] | null>(null);
  const [tab, setTab] = useState<Kind>('expense');
  // The sheet of a category of the family's own: its name, and its icon,
  // suggested by the name until one is picked by hand
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState(DEFAULT_ICON);
  const [picked, setPicked] = useState(false);
  const [nameless, setNameless] = useState(false);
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
    const body = completeBody(familyName, chips);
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

  const openAdd = () => {
    tick();
    setNewName('');
    setNewIcon(DEFAULT_ICON);
    setPicked(false);
    setNameless(false);
    setAdding(true);
  };

  const typeName = (name: string) => {
    setNewName(name);
    setNameless(false);
    if (!picked) setNewIcon(suggestIcon(name) ?? DEFAULT_ICON);
  };

  const add = () => {
    if (!chips) return;
    const next = addChip(chips, tab, newName, newIcon);
    if (!next) { setNameless(true); return; }
    tick();
    setChips(next);
    setAdding(false);
  };

  const toCategories = () => (familyName.trim() ? goTo('categories') : setError(O.needName));

  const waiting = data?.waiting_for ?? null;
  const shown: Step = waiting ? 'waiting' : step;
  const line = stepNumber(shown);
  const back = backFrom(shown);
  const counted = chips ? countText(chips, tab) : null;
  const ready = Boolean(data && chips);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: 28 }}>
          {/* "חזרה", in the corner. It keeps its place when there is nowhere
              to go back to, so the mark under it does not move between screens:
              the row and the gap under it are the sign-in screen's 56. */}
          <View style={{ height: 38, flexDirection: 'row' }}>
            {back ? (
              <Pressable
                accessibilityRole="button" accessibilityLabel={O.back} hitSlop={8} onPress={() => goTo(back)}
                style={({ pressed }) => ({
                  flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19,
                  borderWidth: 1, borderColor: theme.border, opacity: pressed ? 0.6 : 1,
                })}>
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={theme.textMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M5 12h14M13 6l6 6-6 6" />
                </Svg>
                <T style={{ color: theme.textMuted, fontSize: 14 }}>{O.back}</T>
              </Pressable>
            ) : null}
          </View>

          <View style={{ alignItems: 'center', marginTop: 18 }}>
            <View
              style={{
                width: 112, height: 112, borderRadius: 32, backgroundColor: theme.heroBg,
                alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.goldBorder,
              }}>
              <Svg width={54} height={54} viewBox="0 0 24 24" fill="none" stroke={theme.goldBright}
                strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden>
                <Polyline points="3,17 9,11 13,15 21,7" />
                <Polyline points="15,7 21,7 21,13" />
              </Svg>
            </View>
            <T weight="bold" style={{ fontSize: 30, marginTop: 18, writingDirection: 'ltr' }}>{O.app}</T>
          </View>

          <View style={{ marginTop: 26, gap: 14 }}>
            {state.kind === 'error' && !redirect ? (
              <ErrorState theme={theme} message={state.message || O.loadFailed} onRetry={retry} />
            ) : !ready || !data || !chips ? (
              <View style={{ height: 160 }} />
            ) : (
              <>
                {line ? <Lines theme={theme} at={line} /> : null}

                {shown === 'waiting' && waiting ? (
                  <>
                    <Title>{O.waitingTitle}</Title>
                    <Sub theme={theme}>{waitingText(waiting)}</Sub>
                    <Problem theme={theme} text={error} />
                    <Main theme={theme} label={O.refresh} onPress={() => { tick(); refresh(); }} />
                  </>
                ) : null}

                {shown === 'choice' ? (
                  <>
                    <Title>{O.choiceTitle}</Title>
                    <Problem theme={theme} text={error} />
                    <Choice theme={theme} icon="plus" title={O.createTitle} sub={O.createSub} onPress={() => goTo('name')} />
                    <Choice theme={theme} icon="users" title={O.joinTitle} sub={O.joinSub} onPress={() => goTo('join')} />
                  </>
                ) : null}

                {shown === 'join' ? (
                  <>
                    <Title>{O.codeTitle}</Title>
                    <Sub theme={theme}>{O.codeSub}</Sub>
                    <Input
                      theme={theme} label={O.codeTitle} value={code} onChangeText={(v) => setCode(v.toUpperCase())} code
                      maxLength={12} autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={join}
                    />
                    {preview ? (
                      <T center style={{ color: preview.ok ? theme.income : theme.expense, fontSize: 13, marginTop: -6 }}>{preview.text}</T>
                    ) : null}
                    <Problem theme={theme} text={error} />
                    <Main theme={theme} label={O.join} busy={busy} onPress={join} />
                  </>
                ) : null}

                {shown === 'name' ? (
                  <>
                    <Title>{O.nameTitle}</Title>
                    <Input
                      theme={theme} label={O.nameTitle} value={familyName} onChangeText={setFamilyName}
                      maxLength={50} returnKeyType="next" onSubmitEditing={toCategories}
                    />
                    <Problem theme={theme} text={error} />
                    <Main theme={theme} label={O.next} onPress={toCategories} />
                  </>
                ) : null}

                {shown === 'categories' ? (
                  <View style={{ gap: 8 }}>
                    <Title>{O.categoriesTitle}</Title>
                    <Segments
                      theme={theme} label={O.categoriesTitle} value={tab} onChange={(k) => { tick(); setTab(k); }}
                      options={KINDS.map((kind) => ({ key: kind, label: O.tabs[kind] }))}
                    />
                    {counted ? (
                      <T accessibilityLiveRegion="polite" style={{ color: counted.empty ? theme.expense : theme.textMuted, fontSize: 13 }}>{counted.text}</T>
                    ) : null}
                    {/* Three in a row, low, so the whole step fits one screen;
                        a name stays on one line */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {chips.filter((c) => c.type === tab).map((c) => (
                        <Pressable
                          key={c.key} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: c.on }}
                          onPress={() => { tick(); setChips((held) => (held ? toggleChip(held, c.key) : held)); }}
                          style={({ pressed }) => ({
                            flexBasis: '31%', flexGrow: 1, maxWidth: '33%', minHeight: 50, paddingVertical: 3, paddingHorizontal: 5,
                            borderRadius: 11, alignItems: 'center', justifyContent: 'center', gap: 1,
                            borderWidth: 1, borderStyle: c.on ? 'solid' : 'dashed', borderColor: c.on ? theme.gold : theme.inputBorder,
                            backgroundColor: c.on ? theme.goldDim : theme.card, opacity: pressed ? 0.7 : c.on ? 1 : 0.5,
                          })}>
                          {c.on ? (
                            <View style={{ position: 'absolute', top: 3, start: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center' }}>
                              <T weight="bold" style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14 }}>✓</T>
                            </View>
                          ) : null}
                          <T style={{ fontSize: 17, lineHeight: 22 }}>{c.icon}</T>
                          <T
                            center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} weight={c.on ? 'bold' : 'regular'}
                            style={{ color: c.on ? theme.goldText : theme.textSoft, fontSize: 13, textDecorationLine: c.on ? 'none' : 'line-through' }}>
                            {c.name}
                          </T>
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      accessibilityRole="button" onPress={openAdd}
                      style={({ pressed }) => ({
                        minHeight: 42, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.inputBorder,
                        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.6 : 1,
                      })}>
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 16 }}>＋</T>
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{O.newTitle}</T>
                    </Pressable>
                    <Problem theme={theme} text={error} />
                    <Main theme={theme} label={O.finish} busy={busy} onPress={finish} />
                  </View>
                ) : null}

                {shown === 'invite' ? (
                  <>
                    <Title>{O.readyTitle}</Title>
                    <Sub theme={theme}>{O.readySub}</Sub>
                    <View style={{ alignItems: 'center', gap: 12, padding: 18, borderRadius: 16, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border }}>
                      <T weight="bold" selectable style={{ fontSize: 26, letterSpacing: 5, writingDirection: 'ltr' }}>{data.invite_code}</T>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => { tick(); Share.share({ message: inviteMessage(data.invite_code, familyName.trim()) }).catch(() => undefined); }}
                        style={({ pressed }) => ({ minHeight: 38, paddingHorizontal: 18, borderRadius: 11, justifyContent: 'center', backgroundColor: theme.field, opacity: pressed ? 0.6 : 1 })}>
                        <T weight="semibold" style={{ fontSize: 14 }}>{O.share}</T>
                      </Pressable>
                    </View>
                    <Main theme={theme} label={O.enter} onPress={() => { tick(); home(); }} />
                  </>
                ) : null}
              </>
            )}
          </View>

          {/* The way out, where the sign-in screen has its way to the other
              form: only before anything is started, and on the waiting screen,
              which has no other exit. From the screens between, "חזרה" leads here. */}
          <View style={{ flex: 1 }} />
          {canSignOut(shown) ? (
            <Pressable
              accessibilityRole="button" onPress={() => { tick(); signOut(); }} hitSlop={10}
              style={{ alignSelf: 'center', marginTop: 32, marginBottom: 30 }}>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 15 }}>{O.signOut}</T>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* A category of the family's own: a name and an icon */}
      <Sheet
        visible={adding} onClose={() => setAdding(false)} title={O.newTitle}
        footer={<Main theme={theme} label={O.add} onPress={add} flat />}>
        <View style={{ gap: 8 }}>
          <T weight="semibold" style={{ fontSize: 14 }}>{O.newName}</T>
          <Input
            theme={theme} label={O.newName} value={newName} onChangeText={typeName} invalid={nameless}
            maxLength={40} returnKeyType="done" onSubmitEditing={add}
          />
        </View>
        <View style={{ gap: 8 }}>
          <T weight="semibold" style={{ fontSize: 14 }}>{O.newIcon}</T>
          {/* Two rows and the top of a third, so it is clear there are more */}
          <ScrollView nestedScrollEnabled style={{ maxHeight: 118 }} keyboardShouldPersistTaps="handled">
            <View accessibilityRole="radiogroup" accessibilityLabel={O.newIcon} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>
              {ICONS.map((icon) => (
                <Pressable
                  key={icon} accessibilityRole="radio" accessibilityLabel={icon} accessibilityState={{ checked: icon === newIcon }}
                  onPress={() => { tick(); setPicked(true); setNewIcon(icon); }}
                  style={{
                    width: '11.4%', aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 2, borderColor: icon === newIcon ? theme.gold : 'transparent',
                    backgroundColor: icon === newIcon ? theme.goldDim : theme.track,
                  }}>
                  <T style={{ fontSize: 20 }}>{icon}</T>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <T center weight="bold" accessibilityRole="header" style={{ fontSize: 26 }}>{children}</T>;
}

function Sub({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <T center style={{ color: theme.textMuted, fontSize: 16, lineHeight: 23, marginTop: -6 }}>{children}</T>;
}

function Problem({ theme, text }: { theme: Theme; text: string }) {
  if (!text) return null;
  return <T center accessibilityRole="alert" style={{ color: theme.expense, fontSize: 14 }}>{text}</T>;
}

/** The two steps of a new family: thin lines, gold up to the one it is at. */
function Lines({ theme, at }: { theme: Theme; at: 1 | 2 }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
      {[1, 2].map((n) => (
        <View key={n} style={{ width: 34, height: 4, borderRadius: 2, backgroundColor: n <= at ? theme.gold : theme.divider }} />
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
        flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18, paddingHorizontal: 16, borderRadius: 16,
        borderWidth: 1, borderColor: theme.goldBorder, backgroundColor: pressed ? theme.track : theme.card,
      })}>
      <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {icon === 'plus' ? (
          <Path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8" />
        ) : (
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        )}
      </Svg>
      <View style={{ flex: 1, gap: 3 }}>
        <T weight="semibold" style={{ color: theme.text, fontSize: 16 }}>{title}</T>
        <T style={{ color: theme.textMuted, fontSize: 13 }}>{sub}</T>
      </View>
    </Pressable>
  );
}

/** A field with no label over it: the screen's heading says what it is. `code`: an invite code, spaced and centred. */
function Input({ theme, label, code, invalid, ...input }: TextInputProps & { theme: Theme; label: string; code?: boolean; invalid?: boolean }) {
  return (
    <TextInput
      accessibilityLabel={label} {...input}
      style={[
        code ? { textAlign: 'center', writingDirection: 'ltr', letterSpacing: 4 } : hebrewField,
        {
          fontFamily: code ? font.semibold : font.regular, fontSize: 17, color: theme.text, backgroundColor: theme.input,
          borderWidth: 1, borderColor: invalid ? theme.expense : theme.inputBorder, borderRadius: 16, height: 54, paddingHorizontal: 16,
        },
      ]}
    />
  );
}

/** The screen's one button, as wide as the screen. `flat`: in a sheet's footer, with no gap over it. */
function Main({ theme, label, busy, flat, onPress }: { theme: Theme; label: string; busy?: boolean; flat?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: theme.button, borderRadius: 16, height: 54, marginTop: flat ? 0 : 6,
        alignItems: 'center', justifyContent: 'center', opacity: pressed || busy ? 0.8 : 1,
      })}>
      {busy ? <ActivityIndicator color={theme.buttonText} /> : <T weight="bold" style={{ color: theme.buttonText, fontSize: 18 }}>{label}</T>}
    </Pressable>
  );
}
