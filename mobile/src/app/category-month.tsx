/**
 * A category's expenses in one month: what a touch on a month of the
 * category's chart opens on the comparison screen (the site's sheet in
 * `months.js`). The transactions came with the screen's data, so nothing is
 * asked of the server here; what is said is `monthSheet` in `lib/compare.ts`.
 *
 * A screen of its own, see-through, over the comparison: so it also covers
 * the bar at the bottom, which is drawn outside every screen.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { screens } from '../lib/cache';
import { categoryInRange, COMPARE_PATH, COMPARE_TEXT, monthSheet, type Compare } from '../lib/compare';
import { tick } from '../lib/haptics';
import { useTheme } from '../theme';
import { useGo } from '../ui/go';
import { Sheet } from '../ui/overlays';
import { T } from '../ui/T';

export default function CategoryMonthScreen() {
  const theme = useTheme();
  const router = useRouter();
  const go = useGo();
  const asked = useLocalSearchParams<{ cat?: string; year?: string; month?: string }>();

  // What the comparison screen is showing: this sheet opens from it
  const sheet = useMemo(() => {
    const trend = screens.peek<Compare>(COMPARE_PATH)?.cat_trend;
    const category = trend?.categories.find((c) => c.key === asked.cat);
    if (!trend || !category) return null;
    const index = trend.months.findIndex((m) => String(m.year) === asked.year && String(m.month) === asked.month);
    // Every month that was sent: the month asked for is one of them, whatever range the chart shows
    return index < 0 ? null : monthSheet(categoryInRange(category, trend.months, trend.months.length), index);
  }, [asked.cat, asked.year, asked.month]);

  const [visible, setVisible] = useState(true);
  /** Where to go once the sheet is away: the month's own screen. */
  const next = useRef<string | null>(null);
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/months');
    if (next.current) go(next.current);
  };
  // Nothing to show (the address was opened with no comparison behind it)
  const missing = sheet === null;
  useEffect(() => {
    if (missing) leave();
    // Once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);
  if (!sheet) return null;

  const close = () => setVisible(false);
  return (
    <Sheet
      visible={visible} onClose={close} onGone={leave} title={sheet.title} note={sheet.sub}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            accessibilityRole="button" onPress={close}
            style={({ pressed }) => ({
              flex: 1, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.submit, opacity: pressed ? 0.85 : 1,
            })}>
            <T weight="bold" style={{ color: theme.submitText, fontSize: 16, letterSpacing: 0.3 }}>{COMPARE_TEXT.close}</T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tick();
              next.current = `/month?year=${sheet.month.year}&month=${sheet.month.month}`;
              close();
            }}
            style={({ pressed }) => ({
              flex: 1, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.field, opacity: pressed ? 0.6 : 1,
            })}>
            <T weight="semibold" style={{ color: theme.textSoft, fontSize: 16 }}>{COMPARE_TEXT.toMonth}</T>
          </Pressable>
        </View>
      }>
      {sheet.rows.map((row, i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11,
            borderTopWidth: i === 0 ? 0 : 1, borderTopColor: theme.divider,
          }}>
          <T ltr numberOfLines={1} style={{ minWidth: 44, color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{row.day}</T>
          <T numberOfLines={1} style={{ flex: 1, fontSize: 16 }}>{row.text}</T>
          <T ltr weight="semibold" style={{ color: theme.expense, fontSize: 16, fontVariant: ['tabular-nums'] }}>{row.amount}</T>
        </View>
      ))}
    </Sheet>
  );
}
