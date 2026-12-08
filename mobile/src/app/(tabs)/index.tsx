import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertCard, JoinedNote, PinnedCard, RecapCard, UpcomingCard } from '../../home/cards';
import { WeekCard } from '../../home/WeekCard';
import { tick } from '../../lib/haptics';
import { alertsShown, announcement, balanceView, HOME_TEXT, joinedSince, shortKey, type Home, type Member } from '../../lib/home';
import { linkTarget } from '../../lib/links';
import { RECAP_TEXT } from '../../lib/recap';
import { SEARCH_TEXT } from '../../lib/search';
import { dismiss, dismissed, knownMembers, loadPrefs, prefsKnown, prefsRevision, rememberMembers, subscribePrefs } from '../../lib/prefs';
import { txFromHome } from '../../lib/tx';
import { useScreen, useWarmTabs } from '../../lib/useScreen';
import { RecapButton, YearCard } from '../../recap/entry';
import { useTheme, type Theme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { useGo } from '../../ui/go';
import { card, ErrorState, OfflineNote, Onward, ScreenSkeleton, SearchButton, useDockSpace, useTabTop, PULL_TINT, PullSpinner } from '../../ui/kit';
import { OwnerTag, ReceiptMark } from '../../ui/Rows';
import { SwipeRow } from '../../ui/SwipeRow';
import { T } from '../../ui/T';
import { Top, TOP_TALL } from '../../ui/Top';

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const scroller = useTabTop('index');
  const { state, refreshing, refresh, retry, offline } = useScreen<Home>('/api/screens/home');
  // The other tabs, asked for behind it, so opening each is immediate
  useWarmTabs(state.kind === 'ready');
  const tx = useTx();
  const go = useGo();
  const router = useRouter();

  // What this phone remembers: the notes that were closed, and who was in the family
  useSyncExternalStore(subscribePrefs, prefsRevision, prefsRevision);
  useEffect(() => {
    loadPrefs();
  }, []);
  const remembered = prefsKnown();
  const info = state.kind === 'ready' ? state.data.info : null;
  const [joined, setJoined] = useState<Member | null>(null);
  const family = info?.family ?? '';
  const members = info ? info.members.map((member) => member.id).join(',') : '';
  useEffect(() => {
    // Once what the phone remembers is known: who is new since the last
    // visit, and from now on everyone here is known
    if (!info || !remembered) return;
    const { joined: who, marks } = joinedSince(info, knownMembers(shortKey(info.family)));
    rememberMembers(shortKey(info.family), marks);
    if (who) setJoined(who);
    // The family and who is in it are what this follows, not the answer's identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, members, remembered]);

  // A family that has not finished onboarding is sent there, as the site sends it
  const redirect = state.kind === 'error' ? state.redirect : null;
  const toOnboarding = redirect !== null && linkTarget(redirect)?.to === 'onboarding';
  useEffect(() => {
    if (toOnboarding && redirect) go(redirect);
  }, [toOnboarding, redirect, go]);

  if (state.kind === 'loading' || toOnboarding) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar style="auto" />
        <Top theme={theme} style={{ height: insets.top + 190 }}>{null}</Top>
        <View style={{ marginTop: -40 }}>
          <ScreenSkeleton theme={theme} />
        </View>
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', paddingBottom: dock }}>
        <StatusBar style="auto" />
        <ErrorState theme={theme} message={state.message} onRetry={retry} />
      </View>
    );
  }

  const home = state.data;
  const balance = home.balance;
  // Until what was closed on this phone is known, no note is shown: a closed
  // one would flash
  const gone = dismissed();
  const note = remembered ? announcement(home, gone, joined !== null) : null;
  const alerts = remembered ? alertsShown(home.alerts, gone) : [];
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <ScrollView
        ref={scroller} contentContainerStyle={{ paddingBottom: dock }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PULL_TINT} />}>
        {/* The top (Ivory): the month, and its balance inside a ring */}
        <Top theme={theme} style={{ minHeight: insets.top + TOP_TALL, paddingTop: insets.top + 14, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T weight="medium" accessibilityRole="header" style={{ flex: 1, color: theme.heroText, fontSize: 21 }}>
              {home.month_label}
            </T>
            <SearchButton theme={theme} label={SEARCH_TEXT.open} onPress={() => router.push('/search')} />
          </View>
          {home.new_family ? (
            <Start theme={theme} onAdd={() => { tick(); tx.openAdd({ type: 'expense' }); }} onImport={() => { tick(); router.push('/import'); }} />
          ) : null}
          {balance ? (
            <Balance theme={theme} balance={balance} />
          ) : null}
        </Top>

        <View style={{ paddingHorizontal: 16, marginTop: 4, gap: 14 }}>
          {offline ? (
            <View style={{ marginHorizontal: -16 }}>
              <OfflineNote theme={theme} />
            </View>
          ) : null}
          {home.cards ? (
            // Three plain columns between hairlines, no card (Ivory)
            <View style={{ flexDirection: 'row', marginHorizontal: 4, borderBottomWidth: 1, borderColor: theme.divider }}>
              <Stat theme={theme} label="הכנסות" value={home.cards.income} color={theme.income} onPress={() => go('/month#income-breakdown')} />
              <View style={{ width: 1, marginVertical: 12, backgroundColor: theme.divider }} />
              <Stat theme={theme} label="הוצאות" value={home.cards.expense} color={theme.expense} onPress={() => go('/month#expense-breakdown')} />
              <View style={{ width: 1, marginVertical: 12, backgroundColor: theme.divider }} />
              <Stat theme={theme} label="חיסכון" value={home.cards.savings} color={theme.goldText} onPress={() => go('/month#savings-breakdown')} />
            </View>
          ) : null}

          {/* One announcement a visit; the budget alerts are not announcements, and all show */}
          {note === 'joined' && joined ? (
            <JoinedNote theme={theme} member={joined} onClose={() => setJoined(null)} />
          ) : null}
          {note === 'recap' && home.recap ? (
            <RecapCard theme={theme} recap={home.recap} onClose={() => dismiss(shortKey(home.recap!.key))}>
              {/* Only the button opens the full summary, not the whole card */}
              <View style={{ marginTop: 12 }}>
                <RecapButton
                  theme={theme} label={RECAP_TEXT.full}
                  onPress={() => { tick(); router.push({ pathname: '/recap', params: { month: home.recap!.month } }); }}
                />
              </View>
            </RecapCard>
          ) : null}
          {/* The first days of January, when the year is over */}
          {note === 'year' && home.year ? (
            <YearCard
              theme={theme} title={home.year.title} sub={RECAP_TEXT.yearReady}
              onPress={() => { tick(); router.push({ pathname: '/recap', params: { year: String(home.year!.year) } }); }}
              onClose={() => dismiss(shortKey(home.year!.key))}
            />
          ) : null}
          {alerts.length ? (
            <View accessibilityLabel="התראות" style={{ gap: 8 }}>
              {alerts.map((alert) => (
                <AlertCard
                  key={alert.key} theme={theme} alert={alert}
                  onOpen={() => go(alert.href)} onClose={() => dismiss(shortKey(alert.key))}
                />
              ))}
            </View>
          ) : null}

          {home.pinned ? (
            <PinnedCard
              theme={theme} pinned={home.pinned}
              onOpen={() => go(home.pinned!.href)}
              onAdd={() => { tick(); tx.openAdd({ projectId: home.pinned!.id }); }}
            />
          ) : null}

          {home.week ? <WeekCard theme={theme} week={home.week} /> : null}

          {home.upcoming?.length ? <UpcomingCard theme={theme} parts={home.upcoming} onOpen={go} /> : null}

          {!home.recent ? null : home.recent.length ? (
            <View style={[card(theme), { paddingVertical: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <T weight="bold" accessibilityRole="header" style={{ fontSize: 18, paddingVertical: 10 }}>
                  {HOME_TEXT.recent}
                </T>
                <Pressable
                  accessibilityRole="link" onPress={() => go('/month')} hitSlop={10}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, opacity: pressed ? 0.55 : 1 })}>
                  <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{HOME_TEXT.allMonth}</T>
                  <Onward color={theme.goldText} size={13} />
                </Pressable>
              </View>
              {home.recent.map((row, i) => (
                <SwipeRow
                  key={row.data.id} theme={theme}
                  onEdit={() => tx.openEdit(txFromHome(row.data), { receipt: Boolean(row.receipt) })}
                  onRemove={() => tx.remove(txFromHome(row.data), { receipt: Boolean(row.receipt) })}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={row.aria}
                  onPress={() => tx.openEdit(txFromHome(row.data), { receipt: Boolean(row.receipt) })}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11,
                    borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, opacity: pressed ? 0.55 : 1,
                  })}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 19 }}>{row.icon}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight="semibold" numberOfLines={1}>{row.name}</T>
                    <T numberOfLines={1} style={{ color: theme.textMuted, fontSize: 13 }}>{row.meta}</T>
                  </View>
                  {row.receipt ? <ReceiptMark theme={theme} onPress={() => tx.openReceipt(row.data.id)} /> : null}
                  <View style={{ alignItems: 'flex-end', gap: 3 }}>
                    <T
                      weight="bold"
                      ltr
                      style={{
                        fontVariant: ['tabular-nums'],
                        color: row.data.type === 'income' ? theme.income : row.data.type === 'expense' ? theme.expense : theme.goldText,
                      }}>
                      {row.amount}
                    </T>
                    {row.owner ? <OwnerTag theme={theme} owner={row.owner} /> : null}
                  </View>
                </Pressable>
                </SwipeRow>
              ))}
            </View>
          ) : (
            <View style={[card(theme), { gap: 4, paddingVertical: 22 }]}>
              <T center weight="semibold">{HOME_TEXT.noRecent}</T>
              <T center style={{ color: theme.textMuted, fontSize: 14 }}>{HOME_TEXT.noRecentSub}</T>
            </View>
          )}
        </View>
      </ScrollView>
      <PullSpinner refreshing={refreshing} />
    </View>
  );
}

/** One of the month's three totals: a tap opens the month at its breakdown. */
function Stat({ theme, label, value, color, onPress }: { theme: Theme; label: string; value: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint="פתיחת החודש"
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 12, opacity: pressed ? 0.55 : 1 })}>
      <T center style={{ color: theme.textMuted, fontSize: 12, letterSpacing: 0.5 }}>{label}</T>
      <T center weight="medium" ltr style={{ color, fontSize: 17, marginTop: 4, fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
    </Pressable>
  );
}

/** A family that has entered nothing yet: where to begin, in place of a balance of zero. */
function Start({ theme, onAdd, onImport }: { theme: Theme; onAdd: () => void; onImport: () => void }) {
  const text = HOME_TEXT.start;
  return (
    <View accessibilityLabel="ברוכים הבאים" style={{ alignItems: 'center', marginTop: 14 }}>
      <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{text.label}</T>
      <T weight="bold" center style={{ color: theme.heroText, fontSize: 30, marginTop: 2 }}>{text.title}</T>
      <T center style={{ color: theme.heroTextMuted, fontSize: 15, marginTop: 2 }}>{text.sub}</T>
      <Pressable
        accessibilityRole="button" onPress={onAdd}
        style={({ pressed }) => ({
          alignSelf: 'stretch', marginTop: 18, marginHorizontal: 12, minHeight: 50, borderRadius: 12,
          alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldBright,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        })}>
        <T weight="semibold" style={{ color: '#1C1509', fontSize: 16 }}>{text.add}</T>
      </Pressable>
      <Pressable
        accessibilityRole="button" onPress={onImport}
        style={({ pressed }) => ({
          alignSelf: 'stretch', marginTop: 10, marginHorizontal: 12, minHeight: 50, borderRadius: 12,
          alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.heroTrack,
          backgroundColor: theme.heroTrack, transform: [{ scale: pressed ? 0.97 : 1 }],
        })}>
        <T weight="semibold" style={{ color: theme.heroText, fontSize: 16 }}>{text.import}</T>
      </Pressable>
      <T center style={{ color: theme.heroTextMuted, fontSize: 13, marginTop: 10, marginHorizontal: 16, lineHeight: 19 }}>{text.hint}</T>
    </View>
  );
}

/** The month's balance on the top: the amount, and where the income went as a bar in three parts. */
function Balance({ theme, balance }: { theme: Theme; balance: NonNullable<Home['balance']> }) {
  const view = balanceView(balance);
  const colors = { spent: theme.expense, saved: theme.gold, left: theme.income };
  return (
    <View style={{ alignItems: 'center', marginTop: 18, marginBottom: 10 }} accessible accessibilityLabel={view.aria}>
      <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{view.title}</T>
      <T
        weight="medium" ltr center
        style={{ fontSize: 42, letterSpacing: -0.8, fontVariant: ['tabular-nums'], color: view.red ? theme.expense : theme.heroText }}>
        {view.amount}
      </T>
      <T style={{ color: theme.heroTextMuted, fontSize: 15 }}>{view.sub}</T>
      {view.parts ? (
        <View style={{ alignSelf: 'stretch', marginTop: 16 }}>
          <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: theme.ringTrack, gap: 2 }}>
            {view.parts.filter((part) => part.width > 0).map((part) => (
              <View key={part.kind} style={{ width: `${part.width}%`, flexShrink: 1, backgroundColor: colors[part.kind], borderRadius: 5 }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            {view.parts.map((part) => <Legend key={part.kind} theme={theme} color={colors[part.kind]} text={part.text} />)}
          </View>
        </View>
      ) : null}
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
