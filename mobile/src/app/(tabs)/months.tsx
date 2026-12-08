/**
 * The comparison between months (the site's `months_view.html` and
 * `months.js`): income, expenses and savings month by month, the expenses of
 * one category over the months, each family member's expenses, a table of
 * every month the family has, year by year, and under it the card that opens
 * the year's summary.
 *
 * The server sends twelve months (`/api/screens/months`); which of them a
 * chart shows, and a category's numbers within them, are `lib/compare.ts`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  categoryGroups, categoryInRange, categoryStats, COMPARE_PATH, COMPARE_TEXT, DEFAULT_RANGE, memberAverages, memberGroups,
  openingCategory, RANGES, rangesShown, totalsGroups, verdictLine,
  type ArchiveMonth, type Compare, type Range,
} from '../../lib/compare';
import { tick } from '../../lib/haptics';
import { useScreen } from '../../lib/useScreen';
import { Section } from '../../month/parts';
import { YearCard } from '../../recap/entry';
import { BAR_COLORS, useTheme, type Theme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { Bars, BarsLegend } from '../../ui/Bars';
import { useGo } from '../../ui/go';
import { Button, card, Chevron, Chip, ErrorState, OfflineNote, ScreenSkeleton, useDockSpace, useTabTop, PULL_TINT, PullSpinner } from '../../ui/kit';
import { T } from '../../ui/T';
import { Top, TOP_SHORT } from '../../ui/Top';

export default function CompareScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const router = useRouter();
  const go = useGo();
  const tx = useTx();
  const { state, refreshing, refresh, retry, offline } = useScreen<Compare>(COMPARE_PATH);

  const [range, setRange] = useState<Range>(DEFAULT_RANGE);
  /** The category that was chosen, by a touch or by the address that led here. */
  const [chosen, setChosen] = useState<string | undefined>(undefined);

  // Arriving from a category on the month screen ("השוואה לחודשים קודמים"):
  // its chart opens on that category, and the screen stops at it
  const asked = useLocalSearchParams<{ cat?: string; at?: string }>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useTabTop('months', scroll);
  // Where the cards begin under the title, and where the category's card is among them
  const cardsTop = useRef(0);
  const categoryTop = useRef<number | null>(null);
  // The row of categories, and where each of them is in it
  const chips = useRef<ComponentRef<typeof ScrollView>>(null);
  const chipPlaces = useRef<Record<string, { x: number; width: number }>>({});
  const chipsWidth = useRef(0);
  const [arrived, setArrived] = useState(0);
  useEffect(() => {
    if (!asked.at || !asked.cat) return;
    setChosen(asked.cat);
    setArrived((n) => n + 1);
    // `at` changes on every arrival; the category comes with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked.at]);
  const ready = state.kind === 'ready';
  useEffect(() => {
    if (!arrived || !ready) return;
    // Once the cards have their places
    const timer = setTimeout(() => {
      if (categoryTop.current === null) return;
      scroll.current?.scrollTo({ y: Math.max(0, cardsTop.current + categoryTop.current - insets.top - 12), animated: true });
      // The category that was asked for may be far along the row: it comes to the middle
      const chip = asked.cat ? chipPlaces.current[asked.cat] : undefined;
      if (chip) chips.current?.scrollTo({ x: Math.max(0, chip.x + chip.width / 2 - chipsWidth.current / 2), animated: false });
    }, 120);
    return () => clearTimeout(timer);
    // `asked.cat` is read as it is when the arrival is counted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, ready, insets.top]);

  const view = ready ? state.data : null;
  const months = view?.cat_trend?.months ?? [];
  const categories = view?.cat_trend?.categories ?? [];
  const current = openingCategory(categories, chosen);
  const category = useMemo(() => {
    const found = categories.find((c) => c.key === current);
    return found ? categoryInRange(found, months, range) : null;
    // The answer's own lists are what this follows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, current, range]);

  if (state.kind === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar style="auto" />
        <Top theme={theme} style={{ height: insets.top + TOP_SHORT }}>{null}</Top>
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

  const data = state.data;
  const toMonth = (group: { year: number; month: number }) => {
    tick();
    go(`/month?year=${group.year}&month=${group.month}`);
  };
  const totals = totalsGroups(data.trend, range);
  const members = data.members && data.members.length > 1 && months.length ? data.members : null;
  const averages = members ? memberAverages(members, months, range) : '';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <ScrollView
        ref={scroll} contentContainerStyle={{ paddingBottom: dock }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PULL_TINT} />}>
        <Top theme={theme} style={{ minHeight: insets.top + TOP_SHORT, paddingTop: insets.top + 14, paddingHorizontal: 20 }}>
          <T weight="medium" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 21 }}>{COMPARE_TEXT.title}</T>
          <T style={{ color: theme.heroTextMuted, fontSize: 13, marginTop: 9, marginBottom: 29 }}>{COMPARE_TEXT.subtitle}</T>
        </Top>

        <View
          onLayout={(e) => { cardsTop.current = e.nativeEvent.layout.y; }}
          style={{ paddingHorizontal: 16, marginTop: -40, gap: 14 }}>
          {offline ? (
            <View style={{ marginHorizontal: -16, marginTop: 40 }}>
              <OfflineNote theme={theme} />
            </View>
          ) : null}

          {data.empty ? (
            <View style={[card(theme), { alignItems: 'center', gap: 8, paddingVertical: 28 }]}>
              <T weight="semibold" center style={{ fontSize: 18 }}>{COMPARE_TEXT.empty}</T>
              <T center style={{ color: theme.textMuted, fontSize: 14, marginBottom: 10 }}>{COMPARE_TEXT.emptySub}</T>
              <Button theme={theme} label={COMPARE_TEXT.first} onPress={() => { tick(); tx.openAdd({ type: 'expense' }); }} />
            </View>
          ) : (
            <>
              <Section theme={theme} title={COMPARE_TEXT.totals}>
                {data.verdict ? (
                  <T style={{ color: theme.textMuted, fontSize: 15, lineHeight: 23, marginBottom: 10 }}>
                    {verdictLine(data.verdict).map((piece, i) => (
                      <T
                        key={i} weight={piece.strong ? 'bold' : 'regular'}
                        style={{
                          fontSize: 15,
                          color: piece.tone === 'deficit' ? theme.expense : piece.tone === 'surplus' ? theme.income
                            : piece.strong ? theme.text : theme.textMuted,
                        }}>
                        {piece.text}
                      </T>
                    ))}
                  </T>
                ) : null}
                {rangesShown(data) ? (
                  <View accessibilityLabel={COMPARE_TEXT.ranges} style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                    {RANGES.map(([key, label]) => (
                      <Chip
                        key={key} theme={theme} small label={label} on={range === key}
                        onPress={() => { tick(); setRange(key); }}
                      />
                    ))}
                  </View>
                ) : null}
                <Bars
                  theme={theme} scale height={240} label={COMPARE_TEXT.totalsChart} groups={totals}
                  colors={[BAR_COLORS.income, BAR_COLORS.expense, BAR_COLORS.savings]}
                  onPress={(i) => toMonth(totals[i])}
                />
                <BarsLegend
                  theme={theme}
                  items={[
                    { color: BAR_COLORS.income, name: COMPARE_TEXT.income },
                    { color: BAR_COLORS.expense, name: COMPARE_TEXT.expense },
                    { color: BAR_COLORS.savings, name: COMPARE_TEXT.savings },
                  ]}
                />
              </Section>

              {category ? (
                <Section
                  theme={theme} title={COMPARE_TEXT.byCategory}
                  onLayout={(e) => { categoryTop.current = e.nativeEvent.layout.y; }}>
                  {/* The row scrolls sideways when the categories are many */}
                  <ScrollView
                    ref={chips} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={COMPARE_TEXT.chooseCategory}
                    onLayout={(e) => { chipsWidth.current = e.nativeEvent.layout.width; }}
                    style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
                    {categories.map((c) => (
                      <View key={c.key} onLayout={(e) => { chipPlaces.current[c.key] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width }; }}>
                        <Chip
                          theme={theme} small label={`${c.icon || ''} ${c.name}`.trim()} on={c.key === current}
                          onPress={() => { tick(); setChosen(c.key); }}
                        />
                      </View>
                    ))}
                  </ScrollView>
                  <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                    {categoryStats(category).map((stat) => (
                      <View key={stat.label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                        <T center style={{ color: theme.textMuted, fontSize: 12 }}>{stat.label}</T>
                        <T weight="bold" ltr center style={{ fontSize: 16, fontVariant: ['tabular-nums'] }}>{stat.value}</T>
                      </View>
                    ))}
                  </View>
                  <CategoryChart
                    theme={theme} category={category}
                    onMonth={(year, month) => {
                      tick();
                      router.push({ pathname: '/category-month', params: { cat: category.key, year: String(year), month: String(month) } });
                    }}
                  />
                </Section>
              ) : null}

              {members ? (
                <Section theme={theme} title={COMPARE_TEXT.byMember}>
                  <MemberChart theme={theme} members={members} months={months} range={range} onMonth={toMonth} />
                  <BarsLegend theme={theme} items={members.map((member) => ({ color: member.color, name: member.name }))} />
                  {averages ? (
                    <T center accessibilityLiveRegion="polite" style={{ color: theme.textMuted, fontSize: 13, marginTop: 10 }}>{averages}</T>
                  ) : null}
                </Section>
              ) : null}

              {/* The year in one summary: "2026 עד עכשיו" during it, "סיכום 2026" once it is over.
                  Above the month tables (Matan, 7.12): under them it was never reached */}
              <YearCard
                theme={theme} title={data.recap.title} sub={data.recap.sub}
                onPress={() => { tick(); router.push({ pathname: '/recap', params: { year: String(data.recap.year) } }); }}
              />

              {data.years.map((year) => (
                <YearBlock key={year.year} theme={theme} year={year.year} open={year.open} months={year.months} onMonth={(href) => { tick(); go(href); }} />
              ))}
            </>
          )}
        </View>
      </ScrollView>
      <PullSpinner refreshing={refreshing} />
    </View>
  );
}

function CategoryChart({
  theme, category, onMonth,
}: { theme: Theme; category: NonNullable<ReturnType<typeof categoryInRange>>; onMonth: (year: number, month: number) => void }) {
  const { groups, lighter } = categoryGroups(category);
  return (
    <Bars
      theme={theme} over height={200} label={COMPARE_TEXT.categoryChart} groups={groups} colors={[BAR_COLORS.expense]}
      average={category.avg} lighter={lighter}
      onPress={(i) => onMonth(groups[i].year, groups[i].month)}
    />
  );
}

function MemberChart({
  theme, members, months, range, onMonth,
}: {
  theme: Theme; members: NonNullable<Compare['members']>; months: NonNullable<Compare['cat_trend']>['months']; range: Range;
  onMonth: (group: { year: number; month: number }) => void;
}) {
  const groups = memberGroups(members, months, range);
  return (
    <Bars
      theme={theme} scale height={230} label={COMPARE_TEXT.memberChart} groups={groups}
      colors={members.map((member) => member.color)} onPress={(i) => onMonth(groups[i])}
    />
  );
}

/** A year's months as a table: closed for an earlier year, and a touch on its title opens it. */
function YearBlock({
  theme, year, open: startsOpen, months, onMonth,
}: { theme: Theme; year: number; open: boolean; months: ArchiveMonth[]; onMonth: (href: string) => void }) {
  const [open, setOpen] = useState(startsOpen);
  const number = { fontSize: 13, fontVariant: ['tabular-nums' as const] };
  // A number stands at the left of its column, and the column's title over it.
  // Placed by the layout, which is right-to-left on every phone, and not by
  // the text's alignment: see `T`
  const cell = { flex: 1, alignItems: 'flex-end' as const };
  const last = { flex: 0, width: '24%' as const };
  return (
    <View style={[card(theme), { padding: 0, overflow: 'hidden' }]}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={String(year)}
        onPress={() => { tick(); setOpen(!open); }}
        style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52,
          paddingVertical: 14, paddingHorizontal: 16,
          borderBottomWidth: open ? 1 : 0, borderBottomColor: theme.divider,
        }}>
        <T weight="bold" ltr style={{ color: theme.goldText, fontSize: 18, letterSpacing: 0.7 }}>{year}</T>
        <Chevron color={theme.goldText} open={open} size={18} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 2 }}>
            <T weight="medium" style={{ width: '23%', color: theme.textMuted, fontSize: 12 }}>{COMPARE_TEXT.month}</T>
            {[COMPARE_TEXT.income, COMPARE_TEXT.expense, COMPARE_TEXT.savings].map((name) => (
              <View key={name} style={cell}>
                <T weight="medium" style={{ color: theme.textMuted, fontSize: 12 }}>{name}</T>
              </View>
            ))}
            <View style={[cell, last]}>
              <T weight="medium" style={{ color: theme.textMuted, fontSize: 12 }}>{COMPARE_TEXT.balance}</T>
            </View>
          </View>
          {months.map((m) => (
            <Pressable
              key={m.month} accessibilityRole="button"
              accessibilityLabel={`${m.name}${m.current ? `, ${COMPARE_TEXT.thisMonth}` : ''}: ${COMPARE_TEXT.income} ₪${m.income}, ${COMPARE_TEXT.expense} ₪${m.expense}, ${COMPARE_TEXT.savings} ₪${m.savings}, ${COMPARE_TEXT.balance} ₪${m.balance}`}
              onPress={() => onMonth(m.href)}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingVertical: 10, paddingHorizontal: 2,
                borderTopWidth: 1, borderTopColor: theme.divider, backgroundColor: pressed ? theme.field : 'transparent',
              })}>
              <View style={{ width: '23%' }}>
                <T weight="bold" numberOfLines={1} style={{ fontSize: 15 }}>{m.name}</T>
                {m.current ? <T weight="semibold" style={{ color: theme.goldText, fontSize: 12 }}>{COMPARE_TEXT.thisMonth}</T> : null}
              </View>
              <View style={cell}><T weight="semibold" ltr numberOfLines={1} style={[number, { color: theme.income }]}>{m.income}</T></View>
              <View style={cell}><T weight="semibold" ltr numberOfLines={1} style={[number, { color: theme.expense }]}>{m.expense}</T></View>
              <View style={cell}><T weight="semibold" ltr numberOfLines={1} style={[number, { color: theme.goldText }]}>{m.savings}</T></View>
              <View style={[cell, last]}>
                <T weight="bold" ltr numberOfLines={1} style={[number, { color: m.deficit ? theme.expense : theme.income }]}>{m.balance}</T>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
