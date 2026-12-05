import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTheme, type Theme } from '../theme';
import { T } from '../ui/T';

/** What `/api/screens/home` sends; only the parts this screen shows. */
type Home = {
  month_label: string;
  balance: {
    amount: string;
    label: string;
    sub: string;
    surplus: boolean;
    deficit: boolean;
    bar: { aria: string; spent_width: number; saved_width: number; spent_text: string; saved_text: string; danger: boolean } | null;
  } | null;
  cards: { income: string; expense: string; savings: string } | null;
  alerts: { key: string; text: string; severity: string }[];
  pinned: {
    id: string;
    icon: string;
    name: string;
    line: { amount: string; rest: string };
    bar: { width: number; kind: string } | null;
  } | null;
  recent: { data: { id: string; type: string }; icon: string; name: string; meta: string; amount: string; aria: string }[];
};

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; home: Home }
  | { kind: 'error'; message: string };

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { api, signOut } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setState({ kind: 'ready', home: await api.get<Home>('/api/screens/home') });
    } catch (e) {
      // A signed-out answer moves to the sign-in screen by itself
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      setState({ kind: 'error', message: e instanceof ApiError ? e.message : MESSAGES.server });
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (state.kind === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.heroBg, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style="light" />
        <ActivityIndicator color={theme.goldBright} accessibilityLabel="טוען" />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 28, gap: 18 }}>
        <StatusBar style="auto" />
        <T weight="semibold" center style={{ fontSize: 18 }} accessibilityRole="alert">
          {state.message}
        </T>
        <Button theme={theme} label="לנסות שוב" onPress={() => { setState({ kind: 'loading' }); load(); }} />
        <Pressable accessibilityRole="button" onPress={signOut} style={{ padding: 12 }}>
          <T center weight="semibold" style={{ color: theme.goldText }}>התנתקות</T>
        </Pressable>
      </View>
    );
  }

  const { home } = state;
  const balance = home.balance;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.goldBright} />}>
        {/* The dark band: the month and its balance */}
        <View style={{ backgroundColor: theme.heroBg, paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 56 }}>
          <T weight="bold" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 24 }}>
            {home.month_label}
          </T>
          {balance ? (
            <View style={{ alignItems: 'center', marginTop: 14 }}>
              <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{balance.label}</T>
              <T
                weight="bold"
                ltr
                center
                style={{
                  fontSize: 38, letterSpacing: -0.8, fontVariant: ['tabular-nums'],
                  color: balance.surplus ? theme.incomeLight : balance.deficit ? theme.expenseLight : theme.heroText,
                }}>
                {balance.amount}
              </T>
              <T style={{ color: theme.heroTextMuted, fontSize: 15 }}>{balance.sub}</T>
              {balance.bar ? <BalanceBar theme={theme} bar={balance.bar} /> : null}
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: -40, gap: 14 }}>
          {home.cards ? (
            <View style={[card(theme), { flexDirection: 'row', padding: 0 }]}>
              <Stat theme={theme} label="הכנסות" value={home.cards.income} color={theme.income} />
              <View style={{ width: 1, backgroundColor: theme.border }} />
              <Stat theme={theme} label="הוצאות" value={home.cards.expense} color={theme.expense} />
              <View style={{ width: 1, backgroundColor: theme.border }} />
              <Stat theme={theme} label="חיסכון" value={home.cards.savings} color={theme.goldText} />
            </View>
          ) : null}

          {home.alerts.map((alert) => (
            <View
              key={alert.key}
              style={[card(theme), { backgroundColor: theme.goldDim, borderColor: theme.goldBorder, paddingVertical: 12 }]}>
              <T weight="medium" style={{ fontSize: 15 }}>{alert.text}</T>
            </View>
          ))}

          {home.pinned ? (
            <View style={[card(theme), { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: theme.goldDim, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontSize: 22 }}>{home.pinned.icon}</T>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="bold" style={{ fontSize: 17 }}>{home.pinned.name}</T>
                <T style={{ color: theme.textMuted, fontSize: 14 }}>
                  <T weight="bold" style={{ fontSize: 14 }}>{home.pinned.line.amount}</T>
                  {home.pinned.line.rest}
                </T>
                {home.pinned.bar ? (
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.border, marginTop: 2 }}>
                    <View style={{ height: 5, borderRadius: 3, width: `${Math.min(100, home.pinned.bar.width)}%`, backgroundColor: theme.gold }} />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {home.recent.length ? (
            <View style={[card(theme), { paddingVertical: 6 }]}>
              <T weight="bold" accessibilityRole="header" style={{ fontSize: 18, paddingVertical: 10 }}>
                עסקאות אחרונות
              </T>
              {home.recent.map((row, i) => (
                <View
                  key={row.data.id}
                  accessible
                  accessibilityLabel={row.aria.replace(/^עריכת /, '')}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11,
                    borderTopWidth: i ? 1 : 0, borderTopColor: theme.border,
                  }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 19 }}>{row.icon}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight="semibold" numberOfLines={1}>{row.name}</T>
                    <T numberOfLines={1} style={{ color: theme.textMuted, fontSize: 13 }}>{row.meta}</T>
                  </View>
                  <T
                    weight="bold"
                    ltr
                    style={{
                      fontVariant: ['tabular-nums'],
                      color: row.data.type === 'income' ? theme.income : row.data.type === 'expense' ? theme.expense : theme.goldText,
                    }}>
                    {row.amount}
                  </T>
                </View>
              ))}
            </View>
          ) : (
            <View style={card(theme)}>
              <T center style={{ color: theme.textMuted }}>עוד אין עסקאות החודש</T>
            </View>
          )}

          <Pressable accessibilityRole="button" onPress={signOut} style={{ padding: 14, alignSelf: 'center' }}>
            <T weight="semibold" style={{ color: theme.goldText }}>התנתקות</T>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function card(theme: Theme) {
  return {
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  } as const;
}

function Stat({ theme, label, value, color }: { theme: Theme; label: string; value: string; color: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flex: 1, alignItems: 'center', paddingVertical: 16 }}>
      <T center style={{ color: theme.textMuted, fontSize: 13 }}>{label}</T>
      <T center weight="bold" ltr style={{ color, fontSize: 18, marginTop: 4, fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
    </View>
  );
}

function BalanceBar({ theme, bar }: { theme: Theme; bar: NonNullable<NonNullable<Home['balance']>['bar']> }) {
  return (
    <View style={{ alignSelf: 'stretch', marginTop: 12 }} accessible accessibilityLabel={bar.aria}>
      <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: theme.heroTrack, gap: 2 }}>
        <View style={{ width: `${bar.spent_width}%`, backgroundColor: theme.expenseLight, borderRadius: 4 }} />
        <View style={{ width: `${bar.saved_width}%`, backgroundColor: theme.savingsLight, borderRadius: 4 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <Legend theme={theme} color={theme.expenseLight} text={bar.spent_text} />
        <Legend theme={theme} color={theme.savingsLight} text={bar.saved_text} />
      </View>
    </View>
  );
}

function Legend({ theme, color, text }: { theme: Theme; color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      <T style={{ color: theme.heroTextMuted, fontSize: 12 }}>{text}</T>
    </View>
  );
}

function Button({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: theme.button, borderRadius: 16, height: 54, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
      <T weight="bold" style={{ color: theme.buttonText, fontSize: 17 }}>{label}</T>
    </Pressable>
  );
}
