import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, Animated, Easing, PanResponder, Pressable, RefreshControl, ScrollView, useWindowDimensions, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ALL_TX_TEXT } from '../../lib/alltx';
import { ApiError, failureText } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { BUDGET_TEXT } from '../../lib/budgets';
import { csvFile, csvPath, EXPORT_TEXT } from '../../lib/export';
import { IMPORT_TEXT } from '../../lib/importing';
import { tick } from '../../lib/haptics';
import { linkTarget } from '../../lib/links';
import { addMonths, askedMonth, currentMonth, inRange, monthLabel, monthPath, sameMonth, type YearMonth } from '../../lib/month';
import {
  currentJump, emptyOther, jumpsOf, landing, MONTH_TEXT, partsOf, sliceLanding, swipeTo, type Kind, type Month,
} from '../../lib/monthview';
import { monthKey, RECAP_TEXT, recapOffered } from '../../lib/recap';
import { SEARCH_TEXT } from '../../lib/search';
import { shareFile } from '../../lib/share';
import { usePrefetch, useScreen } from '../../lib/useScreen';
import {
  Arrow, EmptyRow, LegendRow, MemberRow, Nothing, Pair, Project, Section, stickyHeight, StickyBar, Zero,
} from '../../month/parts';
import { RecapButton } from '../../recap/entry';
import { CHART_COLORS, useTheme, type Theme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { Donut } from '../../ui/Donut';
import { useGo } from '../../ui/go';
import { card, ErrorState, OfflineNote, ScreenSkeleton, SearchButton, useDockSpace, useReducedMotion, useTabTop, PULL_TINT, PullSpinner } from '../../ui/kit';
import { useOverlays } from '../../ui/overlays';
import { Rows } from '../../ui/Rows';
import { T } from '../../ui/T';
import { Top, TOP_TALL } from '../../ui/Top';

/** Where the screen was asked to stop, until the month's data is here to say where that is. */
type Want = { section: string };
/**
 * Where it stopped: in which month, the part, the row opened inside it (its
 * place in the part's list), and a number that is new on every landing.
 * `middle`: the row is brought to the middle of the screen (a touch on its
 * slice of the chart), not to the top.
 */
type Land = { at: YearMonth; part: string; row?: number; middle?: boolean; seq: number };

export default function MonthScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const now = currentMonth();
  const [shown, setShown] = useState<YearMonth>(now);
  const isCurrent = sameMonth(shown, now);
  const [want, setWant] = useState<Want | null>(null);
  /** The budgets sheet was asked for (from a category's row in the settings): the category to open it on, `''` for none. */
  const [wantBudgets, setWantBudgets] = useState<string | null>(null);
  const [landed, setLanded] = useState<Land | null>(null);
  // A landing belongs to its month: on the very first frame of another month
  // it is already not there, so nothing of that month opens or is ringed
  const land = landed && sameMonth(landed.at, shown) ? landed : null;
  const landings = useRef(0);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useTabTop('month', scroll);
  const scrolled = useRef(0);
  /** The parts of the screen, by the site's names: where each one stands is asked of it when it is needed. */
  const marks = useRef(new Map<string, ComponentRef<typeof View>>());
  const mark = (id: string) => (node: ComponentRef<typeof View> | null) => {
    if (node) marks.current.set(id, node);
    else marks.current.delete(id);
  };

  // Arriving from an address (`ui/go.ts`): the month it names, or this month,
  // at the part it names, or at the top
  const asked = useLocalSearchParams<{ year?: string; month?: string; section?: string; budgets?: string; cat?: string; at?: string }>();
  useEffect(() => {
    if (!asked.at) return;
    setShown(askedMonth(asked.year, asked.month) ?? currentMonth());
    setWant(asked.section ? { section: asked.section } : null);
    setWantBudgets(asked.budgets === '1' ? asked.cat ?? '' : null);
    if (!asked.section) scroll.current?.scrollTo({ y: 0, animated: false });
    // `at` changes on every arrival; the month and the part come with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked.at]);

  const { state, refreshing, refresh, retry, offline } = useScreen<Month>(monthPath(shown));
  const view = state.kind === 'ready' ? state.data : null;
  const jumps = useMemo(() => (view ? jumpsOf(partsOf(view)) : []), [view]);
  const above = insets.top + stickyHeight(jumps.length > 0);

  // …and it is forgotten there: coming back to its month does not land again
  useEffect(() => setLanded(null), [shown.year, shown.month]);

  // The part asked for, once the month's data says what the screen has
  useEffect(() => {
    if (!want || !view) return;
    const to = landing(want.section, view);
    setWant(null);
    if (!to) return;
    landings.current += 1;
    setLanded({ ...to, at: shown, seq: landings.current });
    // `view` is the shown month's own data: the two change together
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, view]);

  // The budgets sheet: for the month that has one (this month, with something in it)
  const canBudget = Boolean(view && !view.empty && view.expense?.budgets?.length);
  const openBudgets = (cat = '') => router.push({ pathname: '/budgets', params: cat ? { cat } : {} });
  useEffect(() => {
    if (wantBudgets === null || !view) return;
    setWantBudgets(null);
    if (canBudget) openBudgets(wantBudgets);
    // Asked for once, when the month's data is here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantBudgets, view]);

  // The month as a spreadsheet file (the site's "ייצוא לאקסל"): the server
  // makes it, the phone's share window takes it from here
  const { api } = useAuth();
  const overlays = useOverlays();
  const [exporting, setExporting] = useState(false);
  const exportMonth = async () => {
    if (exporting) return;
    tick();
    setExporting(true);
    try {
      const file = csvFile(await api.get(csvPath(shown)), shown);
      if (!file) overlays.toast(EXPORT_TEXT.failed);
      else if (!(await shareFile(file.name, file.text, EXPORT_TEXT.title))) overlays.toast(EXPORT_TEXT.unavailable);
    } catch (e) {
      // A session that ended moves to the sign-in screen by itself
      if (!(e instanceof ApiError && e.kind === 'signed-out')) {
        overlays.toast(failureText(e instanceof ApiError ? e : null, EXPORT_TEXT.failed));
      }
    } finally {
      setExporting(false);
    }
  };

  // …and the screen moves there. A frame later: a category that was just
  // opened has pushed nothing above it, but the screen it is on may be new
  useEffect(() => {
    if (!land) return;
    const frame = requestAnimationFrame(() => {
      const node = marks.current.get(land.row === undefined ? land.part : `${land.part}:${land.row}`) ?? marks.current.get(land.part);
      node?.measureInWindow((_x, y, _w, tall) => {
        // To the middle only what fits between the bar at the top and the one at the bottom
        const fits = land.middle && tall <= height - above - dock;
        const to = fits ? y + tall / 2 - (above + height - dock) / 2 : y - above - 12;
        scroll.current?.scrollTo({ y: Math.max(0, scrolled.current + to), animated: !reduced });
      });
    });
    return () => cancelAnimationFrame(frame);
    // Only a new landing moves the screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [land]);

  /* ── From one month to the next: the content leaves to one side and the
     new month comes in from the other (the site's `sfGoMonth`). Time flows
     right to left: the earlier month comes from the left. ── */
  const drag = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);
  const turn = (to: YearMonth, older: boolean) => {
    if (busy.current || !inRange(to)) return;
    tick();
    if (reduced) {
      setShown(to);
      scroll.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    busy.current = true;
    const side = older ? -1 : 1;
    Animated.parallel([
      Animated.timing(drag, { toValue: side * width * 0.6, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }),
    ]).start(() => {
      setShown(to);
      scroll.current?.scrollTo({ y: 0, animated: false });
      drag.setValue(-side * width * 0.35);
      Animated.parallel([
        Animated.timing(drag, { toValue: 0, duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start(() => {
        busy.current = false;
      });
    });
  };
  const page = (by: number) => turn(addMonths(shown, by), by < 0);

  // A sideways drag anywhere on the screen pages a month, the content moving
  // with the finger
  const live = useRef({ page, reduced, shown, width });
  live.current = { page, reduced, shown, width };
  const pan = useMemo(() => {
    const settle = () => {
      Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
      Animated.timing(fade, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    };
    const can = (older: boolean) => inRange(addMonths(live.current.shown, older ? -1 : 1));
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (live.current.reduced) return;
        // Towards a month that is not there the screen resists
        drag.setValue(can(g.dx < 0) ? g.dx : g.dx / 5);
        fade.setValue(Math.max(0.6, 1 - Math.abs(g.dx) / (live.current.width * 1.6)));
      },
      onPanResponderRelease: (_, g) => {
        const to = swipeTo(g.dx, g.vx);
        if (to && can(to === 'older')) live.current.page(to === 'older' ? -1 : 1);
        else settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [drag, fade]);
  const moving = { transform: [{ translateX: drag }], opacity: fade };

  // A new transaction added from another month's page starts inside that month
  const tx = useTx();
  const go = useGo();
  const { showingMonth } = tx;
  useFocusEffect(
    useCallback(() => {
      showingMonth(isCurrent ? null : { year: shown.year, month: shown.month });
      return () => showingMonth(null);
    }, [showingMonth, isCurrent, shown.year, shown.month]),
  );

  // The months on either side are asked for ahead, so paging is immediate
  const prefetch = usePrefetch();
  const ready = view !== null;
  useEffect(() => {
    if (!ready) return;
    for (const by of [-1, 1]) {
      const near = addMonths(shown, by);
      if (inRange(near)) prefetch(monthPath(near));
    }
  }, [ready, shown.year, shown.month, prefetch]);

  /* ── The bar that stays at the top: there once the balance has scrolled
     away, with the shortcut of the part now under it marked ── */
  const [stuck, setStuck] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const netEnd = useRef(0);
  const bodyTop = useRef(0);
  const tops = useRef<Record<string, number | undefined>>({});
  const seen = useRef({ stuck: false, current: null as string | null });
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    scrolled.current = contentOffset.y;
    const isStuck = ready && netEnd.current > 0 && contentOffset.y > netEnd.current - insets.top;
    const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 2;
    const at = currentJump(jumps, tops.current, contentOffset.y, above + 24, atEnd);
    if (isStuck !== seen.current.stuck) setStuck(isStuck);
    if (at !== seen.current.current) setCurrent(at);
    seen.current = { stuck: isStuck, current: at };
  };
  const top = (id: string) => (e: LayoutChangeEvent) => {
    tops.current[id] = bodyTop.current + e.nativeEvent.layout.y;
  };
  const arrive = (section: string | undefined) => {
    if (section) setWant({ section });
  };

  const kindColor = (kind: Kind) => (kind === 'income' ? theme.income : kind === 'expense' ? theme.expense : theme.goldText);
  const chart = (index: number | string) => (typeof index === 'number' ? CHART_COLORS[index % 12] : index);
  const ring = (part: string) => (land && land.row === undefined && land.part === part ? land.seq : 0);
  /** A row of a part's list: opened and ringed when the landing is on it. */
  const rowAt = (part: string, index: number) => (land && land.part === part && land.row === index ? land.seq : 0);
  /** A touch on a slice: its row opens, in the middle of the screen (the site's `openSlice`). */
  const slice = (part: 'expense-breakdown' | 'income-breakdown') => (index: number) => {
    const to = view ? sliceLanding(part, index, view) : null;
    if (!to) return;
    tick();
    landings.current += 1;
    setLanded({ ...to, at: shown, middle: true, seq: landings.current });
  };

  // What is still to come: counted in none of the sums. It comes right under
  // the expenses (Matan, 7.12: on top it pushed the expense chart off the
  // first screen); an empty month has no parts, so there it stands alone
  const ahead = view?.ahead ? (
    <Section theme={theme} title={view.ahead.title} note={MONTH_TEXT.aheadNote}>
      {view.ahead.parts.map((part) => (
        <View key={part.kind} style={{ marginTop: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
            <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{part.title}</T>
            {/* One transaction is its own total: the same amount twice reads as two sums */}
            {part.rows.length === 1 ? null : (
              <T weight="bold" ltr style={{ color: kindColor(part.kind), fontSize: 14, fontVariant: ['tabular-nums'] }}>
                {part.total}
              </T>
            )}
          </View>
          <Rows theme={theme} rows={part.rows} />
        </View>
      ))}
    </Section>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }} {...pan.panHandlers}>
      <StatusBar style="auto" />
      <ScrollView
        ref={scroll} onScroll={onScroll} scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: dock }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PULL_TINT} />}>
        {/* The top (Ivory): which month, its balance, and the three totals */}
        <Top theme={theme} style={{ minHeight: insets.top + TOP_TALL, paddingTop: insets.top + 14, paddingHorizontal: 20 }}>
          <Animated.View style={moving}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <T weight="medium" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 21 }}>
                  {monthLabel(shown)}
                </T>
                {isCurrent ? (
                  <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{MONTH_TEXT.current}</T>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => turn(now, shown.year * 12 + shown.month > now.year * 12 + now.month)} hitSlop={10}>
                    <T weight="semibold" style={{ color: theme.goldText, fontSize: 13 }}>{MONTH_TEXT.backToCurrent}</T>
                  </Pressable>
                )}
              </View>
              <SearchButton theme={theme} label={SEARCH_TEXT.open} onPress={() => router.push('/search')} />
              {/* In Hebrew the past is to the right */}
              <Arrow theme={theme} label={MONTH_TEXT.older} points="9 18 15 12 9 6" onPress={() => page(-1)} />
              <Arrow theme={theme} label={MONTH_TEXT.newer} points="15 18 9 12 15 6" onPress={() => page(1)} />
            </View>

            {view ? (
              <>
                <View
                  onLayout={(e) => { netEnd.current = insets.top + 14 + e.nativeEvent.layout.y + e.nativeEvent.layout.height; }}
                  style={{ alignItems: 'center', marginTop: 18 }}>
                  <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{MONTH_TEXT.net}</T>
                  <T
                    weight="medium" ltr center
                    style={{
                      fontSize: 42, letterSpacing: -0.8, fontVariant: ['tabular-nums'],
                      color: view.hero.net.kind === 'deficit' ? theme.expense : theme.heroText,
                    }}>
                    {view.hero.net.text}
                  </T>
                </View>
                {/* Three plain columns between hairlines, as on the home screen */}
                <View style={{ flexDirection: 'row', marginTop: 14, marginBottom: 6 }}>
                  {view.hero.chips.map((chip, at) => {
                    // A total leads to its breakdown further down this screen
                    const to = linkTarget(chip.href, 'month');
                    const section = to?.to === 'month' ? to.section : undefined;
                    return (
                      <Pressable
                        key={chip.kind} disabled={!section}
                        accessible accessibilityRole={section ? 'button' : undefined}
                        accessibilityLabel={`${chip.label}: ${chip.value}`}
                        onPress={() => arrive(section)}
                        style={({ pressed }) => ({
                          flex: 1, paddingVertical: 6, alignItems: 'center', opacity: pressed ? 0.6 : 1,
                          borderStartWidth: at ? 1 : 0, borderColor: theme.topOutline,
                        })}>
                        <T center style={{ color: theme.heroTextMuted, fontSize: 12, letterSpacing: 0.5 }}>{chip.label}</T>
                        <T
                          center weight="medium" ltr
                          style={{
                            fontSize: 17, marginTop: 4, fontVariant: ['tabular-nums'],
                            color: chip.kind === 'income' ? theme.income
                              : chip.kind === 'expense' ? theme.expense : theme.goldText,
                          }}>
                          {chip.value}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
                {/* On a month that is over and has something in it: the same summary the home screen's card opens */}
                {recapOffered(shown, view.hero.chips) ? (
                  <View style={{ marginTop: 12 }}>
                    <RecapButton
                      theme={theme} label={RECAP_TEXT.month} onDark
                      onPress={() => { tick(); router.push({ pathname: '/recap', params: { month: monthKey(shown) } }); }}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
          </Animated.View>
        </Top>

        <Animated.View style={moving} onLayout={(e) => { bodyTop.current = e.nativeEvent.layout.y; }}>
          {offline ? <OfflineNote theme={theme} /> : null}
          {state.kind === 'loading' ? <ScreenSkeleton theme={theme} /> : null}
          {state.kind === 'error' ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
          {view ? (
            // `key`: another month is another page, with every row closed again
            <View key={`${shown.year}-${shown.month}`} style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
              {view.empty ? (
                <View style={[card(theme), { paddingVertical: 28, gap: 6 }]}>
                  <T center weight="bold" style={{ fontSize: 18 }}>
                    {isCurrent ? MONTH_TEXT.emptyCurrent : emptyOther(monthLabel(shown))}
                  </T>
                  {isCurrent ? (
                    <T center style={{ color: theme.textMuted }}>{MONTH_TEXT.emptyCurrentSub}</T>
                  ) : (
                    <T center style={{ color: theme.textMuted }}>
                      {MONTH_TEXT.emptyOtherStart}
                      <T
                        weight="semibold" accessibilityRole="link" style={{ color: theme.goldText }}
                        onPress={() => turn(now, shown.year * 12 + shown.month > now.year * 12 + now.month)}>
                        {MONTH_TEXT.emptyOtherLink}
                      </T>
                      .
                    </T>
                  )}
                </View>
              ) : null}

              {view.empty ? ahead : null}

              {!view.empty && view.expense ? (
                <Section
                  theme={theme} title={MONTH_TEXT.expenses}
                  aside={canBudget ? (
                    <Pressable
                      accessibilityRole="button" onPress={() => { tick(); openBudgets(); }} hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{BUDGET_TEXT.open}</T>
                    </Pressable>
                  ) : null}
                  ref={mark('expense-breakdown')} onLayout={top('expense-breakdown')} flash={ring('expense-breakdown')}>
                  {view.expense.chart ? (
                    <View style={{ alignItems: 'center', marginVertical: 8, gap: 12 }}>
                      <Donut
                        label={MONTH_TEXT.expensesChart} track={theme.track} onSlice={slice('expense-breakdown')}
                        slices={view.expense.items.map((item) => ({ value: Number(item.pct) || 0, color: chart(item.color) }))}>
                        <T center weight="bold" ltr style={{ color: theme.expense, fontSize: 21, fontVariant: ['tabular-nums'] }}>
                          {view.expense.chart.total}
                        </T>
                        <T center style={{ color: theme.textMuted, fontSize: 13 }}>{MONTH_TEXT.expensesWord}</T>
                      </Donut>
                      {view.expense.chart.split ? (
                        <View style={{ flexDirection: 'row', gap: 22 }}>
                          <Pair theme={theme} label={MONTH_TEXT.fixed} value={view.expense.chart.split.fixed} />
                          <Pair theme={theme} label={MONTH_TEXT.variable} value={view.expense.chart.split.variable} />
                        </View>
                      ) : null}
                    </View>
                  ) : <Nothing theme={theme} text={MONTH_TEXT.noExpenses} />}
                  {view.expense.items.map((item, i) => {
                    const on = rowAt('expense-breakdown', i);
                    return (
                      <LegendRow
                        key={`${item.kind}-${item.name}-${i}`} theme={theme} first={i === 0}
                        ref={mark(`expense-breakdown:${i}`)} opened={on} flash={on}
                        dot={chart(item.color)} icon={item.icon} name={item.name}
                        pct={item.kind === 'project' ? MONTH_TEXT.project : `${item.pct}%`} amount={item.amount}
                        rows={item.rows}
                        more={item.more_href ? { label: MONTH_TEXT.toCompare, onPress: () => { tick(); go(item.more_href); } } : null}
                        under={item.budget ? (
                          <View style={{ marginTop: 5, gap: 4 }}>
                            <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.track }}>
                              <View
                                style={{
                                  height: 5, borderRadius: 3, width: `${Math.min(100, item.budget.width)}%`,
                                  backgroundColor: item.budget.over ? theme.expense : theme.gold,
                                }}
                              />
                            </View>
                            <T style={{ fontSize: 12, color: item.budget.over ? theme.expense : theme.textMuted }}>
                              {item.budget.text}
                            </T>
                          </View>
                        ) : null}
                      />
                    );
                  })}
                  {view.expense.zero ? <Zero theme={theme} zero={view.expense.zero} /> : null}
                </Section>
              ) : null}

              {view.empty ? null : ahead}

              {view.empty ? null : view.income ? (
                <Section
                  theme={theme} title={MONTH_TEXT.income}
                  ref={mark('income-breakdown')} onLayout={top('income-breakdown')} flash={ring('income-breakdown')}>
                  {view.income.chart ? (
                    <View style={{ alignItems: 'center', marginVertical: 8 }}>
                      <Donut
                        label={MONTH_TEXT.incomeChart} track={theme.track} onSlice={slice('income-breakdown')}
                        slices={view.income.sources.map((src) => ({ value: Number(src.pct) || 0, color: chart(src.color) }))}>
                        <T center weight="bold" ltr style={{ color: theme.income, fontSize: 21, fontVariant: ['tabular-nums'] }}>
                          {view.income.chart.total}
                        </T>
                        <T center style={{ color: theme.textMuted, fontSize: 13 }}>{MONTH_TEXT.incomeWord}</T>
                      </Donut>
                    </View>
                  ) : <Nothing theme={theme} text={MONTH_TEXT.noIncomeChart} />}
                  {view.income.sources.map((src, i) => (
                    <LegendRow
                      key={`${src.name}-${i}`} theme={theme} first={i === 0} dot={chart(src.color)} icon={src.icon}
                      name={src.name} pct={`${src.pct}%`} amount={src.amount} rows={src.rows}
                      ref={mark(`income-breakdown:${i}`)} opened={rowAt('income-breakdown', i)} flash={rowAt('income-breakdown', i)}
                    />
                  ))}
                  {view.income.projects.map((p, i) => (
                    <LegendRow
                      key={`p-${p.name}-${i}`} theme={theme} first={!view.income!.sources.length && i === 0}
                      dot={theme.income} icon={p.icon} name={p.name} pct={MONTH_TEXT.project} amount={p.amount}
                    />
                  ))}
                </Section>
              ) : (
                <EmptyRow
                  theme={theme} text={MONTH_TEXT.noIncome} onAdd={() => tx.openAdd({ type: 'income' })}
                  ref={mark('income-breakdown')} onLayout={top('income-breakdown')} flash={ring('income-breakdown')}
                />
              )}

              {view.empty ? null : view.savings ? (
                <Section
                  theme={theme} title={MONTH_TEXT.savings}
                  ref={mark('savings-breakdown')} onLayout={top('savings-breakdown')} flash={ring('savings-breakdown')}>
                  {view.savings.total ? (
                    <View style={{ alignItems: 'center', marginVertical: 8 }}>
                      <T style={{ color: theme.textMuted, fontSize: 13 }}>{MONTH_TEXT.savingsTotal}</T>
                      <T weight="bold" ltr center style={{ color: theme.goldText, fontSize: 28, fontVariant: ['tabular-nums'] }}>
                        {view.savings.total.value}
                      </T>
                      {view.savings.total.of_income ? (
                        <T style={{ color: theme.textMuted, fontSize: 13 }}>{view.savings.total.of_income}</T>
                      ) : null}
                    </View>
                  ) : <Nothing theme={theme} text={MONTH_TEXT.noSavingsChart} />}
                  {view.savings.items.map((item, i) => (
                    <LegendRow
                      key={`${item.name}-${i}`} theme={theme} first={i === 0} dot={chart(item.color)} icon={item.icon}
                      name={item.name} pct={`${item.pct}%`} amount={item.amount} rows={item.rows}
                    />
                  ))}
                  {view.savings.projects.map((p, i) => (
                    <LegendRow
                      key={`p-${p.name}-${i}`} theme={theme} first={!view.savings!.items.length && i === 0}
                      dot={theme.goldText} icon={p.icon} name={p.name} pct={MONTH_TEXT.project} amount={p.amount}
                    />
                  ))}
                </Section>
              ) : (
                <EmptyRow
                  theme={theme} text={MONTH_TEXT.noSavings} onAdd={() => tx.openAdd({ type: 'savings' })}
                  ref={mark('savings-breakdown')} onLayout={top('savings-breakdown')} flash={ring('savings-breakdown')}
                />
              )}

              {view.empty ? null : (view.members ?? []).map((group) => (
                <Section
                  key={group.type} theme={theme} title={group.title}
                  ref={mark(`members-${group.type}`)} flash={ring(`members-${group.type}`)}>
                  {group.rows.map((member, i) => (
                    <MemberRow key={`${member.name}-${i}`} theme={theme} member={member} first={i === 0} />
                  ))}
                </Section>
              ))}

              {!view.empty && view.all ? (
                <Section
                  theme={theme} title={MONTH_TEXT.all}
                  aside={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    <Pressable
                      accessibilityRole="button" onPress={() => { tick(); router.push('/import'); }}
                      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{IMPORT_TEXT.monthLink}</T>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button" accessibilityState={{ busy: exporting, disabled: exporting }} disabled={exporting}
                      onPress={exportMonth} hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
                      {exporting ? <ActivityIndicator size="small" color={theme.goldText} /> : null}
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>
                        {exporting ? EXPORT_TEXT.busy : EXPORT_TEXT.open}
                      </T>
                    </Pressable>
                    </View>
                  }
                  ref={mark('allTx')} onLayout={top('allTx')} flash={ring('allTx')}>
                  <Rows theme={theme} rows={view.all.preview} />
                  {view.all.screen ? (
                    <AllButton
                      theme={theme}
                      onPress={() => router.push({ pathname: '/transactions', params: { year: String(shown.year), month: String(shown.month) } })}
                    />
                  ) : null}
                </Section>
              ) : null}

              {!view.empty && view.projects && view.projects.length ? (
                <Section
                  theme={theme} title={MONTH_TEXT.projects} note={MONTH_TEXT.projectsNote}
                  ref={mark('month-projects')} onLayout={top('month-projects')} flash={ring('month-projects')}>
                  {view.projects.map((project, i) => (
                    <Project key={`${project.name}-${i}`} theme={theme} project={project} first={i === 0} kindColor={kindColor} />
                  ))}
                </Section>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      </ScrollView>
      <PullSpinner refreshing={refreshing} />

      {stuck && view ? (
        <StickyBar
          theme={theme} top={insets.top} title={monthLabel(shown)} net={view.hero.net} jumps={jumps} current={current}
          onTop={() => scroll.current?.scrollTo({ y: 0, animated: !reduced })}
          onJump={(id) => {
            marks.current.get(id)?.measureInWindow((_x, y) => {
              scroll.current?.scrollTo({ y: Math.max(0, scrolled.current + y - above - 12), animated: !reduced });
            });
          }}
        />
      ) : null}
    </View>
  );
}

/** "לכל עסקאות החודש": the whole list has a screen of its own, with a search and filters. */
function AllButton({ theme, onPress }: { theme: Theme; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({
        paddingVertical: 14, alignItems: 'center', borderTopWidth: 1, borderTopColor: theme.border, opacity: pressed ? 0.6 : 1,
      })}>
      <T weight="semibold" style={{ color: theme.goldText }}>{ALL_TX_TEXT.open}</T>
    </Pressable>
  );
}
