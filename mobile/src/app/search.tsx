/**
 * The search across all the months (the site's `search.js`), on a screen of
 * its own: opened from the magnifying glass at the top of the home screen and
 * of the month screen. A text, and three filters that are closed until asked
 * for: whose, since when, and how much. The server finds
 * (`GET /api/search`); what is asked and how an answer is said is in
 * `lib/search.ts`. A result is a row like any other: a touch opens it for
 * editing.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import {
  filterLabel, filterParams, groupsOf, NO_FILTERS, SEARCH_TEXT, searchPath, summaryOf, WHENS, whoChips,
  type Answer, type Filters,
} from '../lib/search';
import { formatAmountInput, type Frame } from '../lib/tx';
import { font, useTheme, type Theme } from '../theme';
import { Chip, Glass, hebrewField, useScrollHold } from '../ui/kit';
import { Rows } from '../ui/Rows';
import { T } from '../ui/T';

/** What the line under the filters says: the hint, "searching", why it failed, or what was found. */
type Status = { kind: 'hint' } | { kind: 'searching' } | { kind: 'failed'; message: string } | { kind: 'found' };

export default function SearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollHold(scroller);
  const router = useRouter();
  const { api } = useAuth();

  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [panel, setPanel] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'hint' });
  /** The last answer: it stays on the screen while the next one is on its way. */
  const [answer, setAnswer] = useState<Answer | null>(null);

  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const run = useCallback(
    (text: string, held: Filters) => {
      clearTimeout(timer.current);
      const mine = ++seq.current;
      const path = searchPath(text, held);
      if (!path) {
        setAnswer(null);
        setStatus({ kind: 'hint' });
        return;
      }
      setStatus({ kind: 'searching' });
      api.get<Answer>(path).then(
        (got) => {
          // Only the last thing asked is shown: an earlier answer may come later
          if (mine !== seq.current) return;
          setAnswer(got);
          setStatus({ kind: 'found' });
        },
        (e) => {
          if (mine !== seq.current) return;
          // A session that ended moves to the sign-in screen by itself
          if (e instanceof ApiError && e.kind === 'signed-out') return;
          setStatus({ kind: 'failed', message: e instanceof ApiError ? e.message : MESSAGES.server });
        },
      );
    },
    [api],
  );
  /** While typing: asked once the fingers rest. */
  const later = (ms: number, text: string, held: Filters) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => run(text, held), ms);
  };
  useEffect(() => () => {
    clearTimeout(timer.current);
    seq.current++;
  }, []);

  // After an edit or a delete made from the results, the search is asked
  // again: what is listed is never an old value
  useSyncExternalStore(screens.subscribe, screens.revision, screens.revision);
  const saves = screens.saves();
  const held = useRef({ q, filters, saves });
  useEffect(() => {
    if (held.current.saves !== saves) run(held.current.q, held.current.filters);
    held.current = { q, filters, saves };
  }, [q, filters, saves, run]);

  const choose = (next: Filters) => {
    tick();
    setFilters(next);
    run(q, next);
  };
  const amount = (key: 'min' | 'max') => (text: string) => {
    const next = { ...filters, [key]: formatAmountInput(text) };
    setFilters(next);
    later(400, q, next);
  };

  const members = screens.peek<Frame>('/api/frame')?.lists.members;
  const who = useMemo(() => whoChips(members ?? []), [members]);
  const on = filterParams(filters).length;
  const groups = useMemo(() => groupsOf(answer?.results ?? []), [answer]);
  const summary = status.kind === 'hint' ? SEARCH_TEXT.hint
    : status.kind === 'searching' ? SEARCH_TEXT.searching
      : status.kind === 'failed' ? status.message
        : answer ? summaryOf(answer) : '';

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top + 12 }}>
      <StatusBar style="auto" />
      <View style={{ paddingHorizontal: 16 }}>
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border,
            borderRadius: 18, paddingVertical: 4, paddingStart: 12, paddingEnd: 6,
          }}>
          <Glass color={theme.textMuted} size={20} />
          <TextInput
            accessibilityLabel={SEARCH_TEXT.field} autoFocus
            value={q}
            onChangeText={(text) => {
              setQ(text);
              later(300, text, filters);
            }}
            onSubmitEditing={() => run(q, filters)}
            placeholder={SEARCH_TEXT.placeholder} placeholderTextColor={theme.textMuted}
            autoCorrect={false} autoCapitalize="none" autoComplete="off" returnKeyType="search" maxLength={80}
            style={[hebrewField, { flex: 1, fontFamily: font.regular, fontSize: 16, color: theme.text, paddingVertical: 10 }]}
          />
          <Pressable
            accessibilityRole="button" accessibilityLabel={SEARCH_TEXT.close} onPress={close} hitSlop={6}
            style={({ pressed }) => ({
              width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.field, opacity: pressed ? 0.6 : 1,
            })}>
            <T weight="bold" style={{ color: theme.textSoft, fontSize: 15 }}>✕</T>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <Pressable
            accessibilityRole="button" accessibilityState={{ expanded: panel }}
            onPress={() => {
              tick();
              setPanel(!panel);
            }}
            style={({ pressed }) => ({
              minHeight: 36, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, justifyContent: 'center',
              backgroundColor: on ? theme.goldDim : theme.field, borderColor: on ? theme.goldBorder : 'transparent',
              opacity: pressed ? 0.6 : 1,
            })}>
            <T weight="semibold" style={{ color: on ? theme.goldText : theme.textSoft, fontSize: 14 }}>{filterLabel(on)}</T>
          </Pressable>
          {on ? (
            <Pressable
              accessibilityRole="button" onPress={() => choose(NO_FILTERS)} hitSlop={6}
              style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: 6, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 15 }}>{SEARCH_TEXT.clear}</T>
            </Pressable>
          ) : null}
        </View>

        {panel ? (
          <View style={{ marginTop: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
            {who.length ? (
              <FilterRow theme={theme} label={SEARCH_TEXT.who}>
                {who.map(([key, label]) => (
                  <Chip key={key} theme={theme} small label={label} on={filters.who === key} onPress={() => choose({ ...filters, who: key })} />
                ))}
              </FilterRow>
            ) : null}
            <FilterRow theme={theme} label={SEARCH_TEXT.when}>
              {WHENS.map(([key, label]) => (
                <Chip key={key} theme={theme} small label={label} on={filters.when === key} onPress={() => choose({ ...filters, when: key })} />
              ))}
            </FilterRow>
            <FilterRow theme={theme} label={SEARCH_TEXT.amount}>
              <AmountBox theme={theme} label={SEARCH_TEXT.minLabel} placeholder={SEARCH_TEXT.min} value={filters.min} onChangeText={amount('min')} />
              <T style={{ color: theme.textMuted, fontSize: 15 }}>{SEARCH_TEXT.to}</T>
              <AmountBox theme={theme} label={SEARCH_TEXT.maxLabel} placeholder={SEARCH_TEXT.max} value={filters.max} onChangeText={amount('max')} />
            </FilterRow>
          </View>
        ) : null}

        <T
          accessibilityLiveRegion="polite" accessibilityRole={status.kind === 'failed' ? 'alert' : undefined}
          style={{ color: status.kind === 'failed' ? theme.expense : theme.textMuted, fontSize: 15, marginTop: 12, marginBottom: 4, marginHorizontal: 4 }}>
          {summary}
        </T>
      </View>

      {/* A scroll of the results puts the keyboard away: it covers the last of them */}
      <ScrollView
        ref={scroller}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
        {groups.map((group) => (
          <View key={group.key}>
            <T weight="bold" accessibilityRole="header" style={{ color: theme.textSoft, fontSize: 15, marginTop: 16, marginBottom: 6, marginHorizontal: 4 }}>
              {group.title}
            </T>
            <View style={{ backgroundColor: theme.card, borderRadius: 18, paddingVertical: 2, paddingHorizontal: 12 }}>
              <Rows theme={theme} rows={group.rows} />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** One filter: its name, and what it is chosen from. */
function FilterRow({ theme, label, children }: { theme: Theme; label: string; children: ReactNode }) {
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <T weight="semibold" numberOfLines={1} style={{ minWidth: 44, color: theme.textSoft, fontSize: 15 }}>{label}</T>
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>{children}</View>
    </View>
  );
}

/** An amount of the "סכום" filter, with thousands separators as it is typed. */
function AmountBox({
  theme, label, placeholder, value, onChangeText,
}: { theme: Theme; label: string; placeholder: string; value: string; onChangeText: (text: string) => void }) {
  return (
    <TextInput
      accessibilityLabel={label} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor={theme.textMuted}
      keyboardType="decimal-pad" inputMode="decimal" autoComplete="off" autoCorrect={false} maxLength={14}
      style={{
        width: 104, fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
        borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10,
        textAlign: 'left', writingDirection: 'ltr', fontVariant: ['tabular-nums'],
      }}
    />
  );
}
