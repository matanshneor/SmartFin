/**
 * What opens a summary from the other screens: the button on a month ("סיכום
 * החודש", "לסיכום החודש המלא") and the dark card of a year.
 */
import { Pressable, StyleSheet, useColorScheme, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { HOME_TEXT } from '../lib/home';
import { type Theme } from '../theme';
import { Onward } from '../ui/kit';
import { T } from '../ui/T';

/**
 * The button that opens a month's summary. `onDark`: on a screen's dark top,
 * where the gold is the bright one in both themes, with the chart mark before
 * the words.
 */
export function RecapButton({ theme, label, onPress, onDark = false }: {
  theme: Theme; label: string; onPress: () => void; onDark?: boolean;
}) {
  const ink = theme.goldText;
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({
        minHeight: onDark ? 46 : 44, paddingVertical: 10, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'center',
        alignItems: 'center', gap: 8, borderRadius: 11, borderWidth: 1, opacity: pressed ? 0.75 : 1,
        backgroundColor: theme.goldDim,
        borderColor: theme.goldBorder,
      })}>
      {onDark ? (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Line x1="18" y1="20" x2="18" y2="10" />
          <Line x1="12" y1="20" x2="12" y2="4" />
          <Line x1="6" y1="20" x2="6" y2="14" />
        </Svg>
      ) : null}
      <T weight="bold" style={{ color: ink, fontSize: 14 }}>{label}</T>
      <Onward color={ink} size={13} />
    </Pressable>
  );
}

/**
 * The card that opens a year's summary: on the home screen in the first days
 * of January, where its ✕ puts it away (`onClose`), and under the tables of
 * the comparison. Painted as the top of a screen: dark in the dark theme, the
 * Ivory run of colour (with the deep gold for the words) in the light one.
 */
export function YearCard({ theme, title, sub, onPress, onClose }: {
  theme: Theme; title: string; sub: string; onPress: () => void; onClose?: () => void;
}) {
  const dark = useColorScheme() === 'dark';
  const gold = dark ? theme.goldBright : theme.goldText;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, overflow: 'hidden', backgroundColor: theme.heroBg }}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          {dark ? (
            <LinearGradient id="year-card" x1="0.25" y1="0" x2="0.75" y2="1">
              <Stop offset="0" stopColor={theme.heroBg} />
              <Stop offset="1" stopColor={theme.heroBg2} />
            </LinearGradient>
          ) : (
            <LinearGradient id="year-card" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={theme.top[0]} />
              <Stop offset="0.48" stopColor={theme.top[1]} />
              <Stop offset="1" stopColor={theme.top[2]} />
            </LinearGradient>
          )}
        </Defs>
        <Rect width="100%" height="100%" fill="url(#year-card)" />
      </Svg>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress}
        style={({ pressed }) => ({
          flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingEnd: onClose ? 6 : 16, opacity: pressed ? 0.7 : 1,
        })}>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="bold" style={{ color: gold, fontSize: 18 }}>{title}</T>
          <T style={{ color: theme.heroTextMuted, fontSize: 14 }}>{sub}</T>
        </View>
        <Onward color={gold} size={20} />
      </Pressable>
      {onClose ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel={HOME_TEXT.close} onPress={onClose} hitSlop={8}
          style={({ pressed }) => ({ width: 40, height: 40, marginEnd: 4, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.35 : 0.6 })}>
          <Svg width={13} height={13} viewBox="0 0 24 24" stroke={theme.heroText} strokeWidth={2.6} strokeLinecap="round">
            <Line x1="5" y1="5" x2="19" y2="19" />
            <Line x1="19" y1="5" x2="5" y2="19" />
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}
