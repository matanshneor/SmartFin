/**
 * All of a month's transactions, on a screen of their own (the site's
 * `.tx-screen`): a search, the types, a type's categories, and the order.
 * Opened from the month screen, over it. The list is the one the month screen
 * already holds (`/api/screens/month`, `all.screen`); what a search and the
 * chips leave of it is decided in `lib/alltx.ts`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import {
  ALL_TX_TEXT, countText, NO_FILTER, openCats, pickType, shownRows, stillValid, toggleCat, type Filter, type Sort,
} from '../lib/alltx';
import { tick } from '../lib/haptics';
import { askedMonth, currentMonth, monthLabel, monthPath, sameMonth } from '../lib/month';
import { emptyOther, MONTH_TEXT, type AllScreen, type Month } from '../lib/monthview';
import { useScreen } from '../lib/useScreen';
import { font, useTheme, type Theme } from '../theme';
import { ErrorState, hebrewField, OfflineNote, ScreenSkeleton } from '../ui/kit';
import { rowKey, RowLine } from '../ui/Rows';
import { T } from '../ui/T';

export default function TransactionsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const asked = useLocalSearchParams<{ year?: string; month?: string }>();
  const shown = askedMonth(asked.year, asked.month) ?? currentMonth();
  const isCurrent = sameMonth(shown, currentMonth());
  const { state, refreshing, refresh, retry, offline } = useScreen<Month>(monthPath(shown));
  const all = state.kind === 'ready' ? state.data.all ?? null : null;
  // A month that has shrunk to a handful (a delete made here) has no screen
  // of its own any more: what is left of it is shown, with nothing to filter by
  const screen = useMemo<AllScreen | null>(
    () => all?.screen ?? (all ? { count: all.preview.length, rows: all.preview, types: [], cat_rows: [] } : null),
    [all],
  );

  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  // After an edit or a delete the month is asked for again: a type or a
  // category that is no longer in it is let go of
  useEffect(() => {
    if (screen) setFilter((held) => stillValid(held, screen.types, screen.cat_rows));
  }, [screen]);
  const rows = useMemo(() => (screen ? shownRows(screen.rows, filter) : []), [screen, filter]);
  const cats = screen ? openCats(screen.cat_rows, filter) : null;
  const change = (next: Filter) => {
    tick();
    setFilter(next);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/month'));

  const head = screen ? (
    <View style={{ paddingBottom: 10 }}>
      {screen.types.length ? (
        <View accessibilityLabel={ALL_TX_TEXT.types} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <Chip theme={theme} label={ALL_TX_TEXT.allTypes} on={!filter.type} onPress={() => change(pickType(filter, ''))} />
          {screen.types.map(([key, label]) => (
            <Chip key={key} theme={theme} label={label} on={filter.type === key} onPress={() => change(pickType(filter, key))} />
          ))}
        </View>
      ) : null}
      {cats ? (
        // The row scrolls sideways when the categories are many. `key`: another type's row starts from its beginning
        <ScrollView
          key={cats.type} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          accessibilityLabel={cats.label}
          style={{ marginBottom: 8, marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip theme={theme} small label={cats.all} on={!filter.cats.length} onPress={() => change(toggleCat(filter, ''))} />
          {cats.chips.map((chip) => (
            <Chip
              key={chip.key} theme={theme} small label={chip.text} amount={chip.amount}
              on={filter.cats.includes(chip.key)} onPress={() => change(toggleCat(filter, chip.key))}
            />
          ))}
        </ScrollView>
      ) : null}
      <View accessibilityLabel={ALL_TX_TEXT.sortGroup} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, marginBottom: 8 }}>
        <T style={{ color: theme.textMuted, fontSize: 14 }}>{ALL_TX_TEXT.sort}</T>
        {([['date', ALL_TX_TEXT.byDate], ['amount', ALL_TX_TEXT.byAmount]] as [Sort, string][]).map(([key, label]) => (
          <Chip key={key} theme={theme} label={label} on={filter.sort === key} onPress={() => change({ ...filter, sort: key })} />
        ))}
      </View>
      <TextInput
        accessibilityLabel={ALL_TX_TEXT.searchLabel}
        value={filter.q} onChangeText={(q) => setFilter((held) => ({ ...held, q }))}
        placeholder={ALL_TX_TEXT.search} placeholderTextColor={theme.textMuted}
        autoCorrect={false} autoCapitalize="none" returnKeyType="search"
        style={[hebrewField, {
          fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
          borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12,
        }]}
      />
      {rows.length ? null : (
        <T center accessibilityRole="alert" style={{ color: theme.textMuted, fontSize: 14, paddingTop: 12, paddingBottom: 4 }}>
          {ALL_TX_TEXT.none}
        </T>
      )}
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.heroBg,
          paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 14,
        }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={ALL_TX_TEXT.back} onPress={back} hitSlop={6}
          style={({ pressed }) => ({
            width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
            backgroundColor: theme.heroTrack, opacity: pressed ? 0.6 : 1,
          })}>
          {/* Back is to the right: where the screen came from */}
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="9 18 15 12 9 6" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1 }}>
          <T weight="bold" accessibilityRole="header" numberOfLines={1} style={{ color: theme.heroText, fontSize: 20 }}>
            {ALL_TX_TEXT.title}
          </T>
          <T style={{ color: theme.heroTextMuted, fontSize: 14 }}>{monthLabel(shown)}</T>
        </View>
        {screen ? (
          <View
            accessibilityLiveRegion="polite"
            style={{ backgroundColor: theme.heroTrack, borderRadius: 12, paddingVertical: 3, paddingHorizontal: 10 }}>
            {/* Not marked left-to-right: "5 · ₪1,070" is read from the right, the count first */}
            <T weight="semibold" style={{ color: theme.heroText, fontSize: 13, fontVariant: ['tabular-nums'] }}>
              {countText(screen.count, rows, filter)}
            </T>
          </View>
        ) : null}
      </View>

      {offline ? <OfflineNote theme={theme} /> : null}
      {state.kind === 'loading' ? <ScreenSkeleton theme={theme} /> : null}
      {state.kind === 'error' ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
      {state.kind === 'ready' && !screen ? (
        <T center weight="semibold" style={{ color: theme.textMuted, paddingVertical: 40, paddingHorizontal: 24 }}>
          {isCurrent ? MONTH_TEXT.emptyCurrent : emptyOther(monthLabel(shown))}
        </T>
      ) : null}
      {screen ? (
        <FlatList
          data={rows} keyExtractor={rowKey} ListHeaderComponent={head ?? undefined}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.gold} />}
          initialNumToRender={20} windowSize={9}
          renderItem={({ item, index }) => (
            // One card around the whole list, drawn row by row: only the rows on screen are built
            <View
              style={{
                backgroundColor: theme.card, paddingHorizontal: 14, borderColor: theme.border,
                borderStartWidth: 1, borderEndWidth: 1,
                borderTopWidth: index === 0 ? 1 : 0, borderBottomWidth: index === rows.length - 1 ? 1 : 0,
                borderTopStartRadius: index === 0 ? 18 : 0, borderTopEndRadius: index === 0 ? 18 : 0,
                borderBottomStartRadius: index === rows.length - 1 ? 18 : 0, borderBottomEndRadius: index === rows.length - 1 ? 18 : 0,
                paddingTop: index === 0 ? 4 : 0, paddingBottom: index === rows.length - 1 ? 4 : 0,
              }}>
              <RowLine theme={theme} row={item} first={index === 0} />
            </View>
          )}
        />
      ) : null}
    </View>
  );
}

/** A chip of the filters (the site's `.date-chip`): grey, and gold when it is the one chosen. */
function Chip({
  theme, label, amount, on, small, onPress,
}: { theme: Theme; label: string; amount?: string; on: boolean; small?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: on }}
      accessibilityLabel={amount ? `${label}, ${amount}` : label}
      onPress={onPress} hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: small ? 34 : 36,
        paddingHorizontal: small ? 12 : 16, borderRadius: 18, borderWidth: 1,
        backgroundColor: on ? theme.goldDim : theme.field, borderColor: on ? theme.goldBorder : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}>
      <T weight="semibold" style={{ color: on ? theme.goldText : theme.textSoft, fontSize: 14 }}>{label}</T>
      {amount ? (
        <T weight="medium" ltr style={{ color: theme.textMuted, fontSize: 14, fontVariant: ['tabular-nums'] }}>{amount}</T>
      ) : null}
    </Pressable>
  );
}
