/**
 * The sheet a summary opens in (the site's `_year_recap.html`): nearly the
 * whole screen, a dark top with the three numbers, and under it the cards on
 * the page's own colour.
 *
 * The strip at the very top stays in place: it pulls the sheet down, and its
 * ✕ is always within reach. Everything under it scrolls, the dark top too.
 */
import { useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { RECAP_TEXT, type Figure } from '../lib/recap';
import { useTheme, type Theme } from '../theme';
import { SheetUnder, useSheetMotion } from '../ui/overlays';
import { T } from '../ui/T';

const STRIP = 46;
/** How far the light is drawn over the dark top: what shows when the content is pulled down. */
const OVER = 320;

/**
 * The warm light at the top of the dark part (the site's `radial-gradient(120%
 * 90% at 50% 0%, #3A2A0A, hero 70%)`). The strip and the top under it are two
 * views, and each draws its own piece of the one light: `from` is how far
 * under the sheet's edge the view starts, `above` how far over the view the
 * piece is drawn.
 */
function Glow({ theme, dark, id, width, height, total, from, above = 0 }: {
  theme: Theme; dark: boolean; id: string; width: number; height: number; total: number; from: number; above?: number;
}) {
  if (!width || !total) return null;
  const centre = above - from;
  // The Ivory look (light): the top's own run of colour, from side to side,
  // so the strip and the top under it meet with no seam
  if (!dark) {
    return (
      <Svg width={width} height={height + above} style={{ position: 'absolute', top: -above, left: 0 }} pointerEvents="none">
        <Defs>
          <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={0}>
            <Stop offset="0" stopColor={theme.top[0]} />
            <Stop offset="0.48" stopColor={theme.top[1]} />
            <Stop offset="1" stopColor={theme.top[2]} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height + above} fill={`url(#${id})`} />
      </Svg>
    );
  }
  return (
    <Svg width={width} height={height + above} style={{ position: 'absolute', top: -above, left: 0 }} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={width / 2} cy={centre} fx={width / 2} fy={centre} rx={width * 1.2} ry={total * 0.9}>
          <Stop offset="0" stopColor="#3A2A0A" />
          <Stop offset="0.7" stopColor={theme.heroBg} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height + above} fill={`url(#${id})`} />
    </Svg>
  );
}

export function StorySheet({ visible, onClose, onGone, kicker, title, sub, figures, children }: {
  visible: boolean;
  onClose: () => void;
  /** The sheet has finished sliding away. */
  onGone: () => void;
  kicker: string;
  title: string;
  sub: string;
  /** The three numbers; none until the answer arrives. */
  figures: Figure[];
  children: ReactNode;
}) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { mounted, open, height, handle, moving } = useSheetMotion({ visible, onClose, onGone });
  const [width, setWidth] = useState(0);
  const [top, setTop] = useState(0);
  if (!mounted) return null;

  const tone = dark
    ? { income: theme.incomeLight, expense: theme.expenseLight, savings: theme.savingsLight }
    : { income: theme.income, expense: theme.expense, savings: theme.goldText };
  return (
    <View pointerEvents={visible ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { direction: 'rtl' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10, 8, 3, 0.55)', opacity: open }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={RECAP_TEXT.close} onPress={onClose} style={{ flex: 1 }} />
      </Animated.View>
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          accessibilityViewIsModal onAccessibilityEscape={onClose}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{
            height: height - insets.top - 10, backgroundColor: theme.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22,
            ...moving,
            shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 24,
          }}>
          <SheetUnder color={theme.bg} />
          <View
            {...handle}
            style={{
              height: STRIP, backgroundColor: theme.heroBg, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden',
              alignItems: 'center',
            }}>
            <Glow theme={theme} dark={dark} id="glow-strip" width={width} height={STRIP} total={STRIP + top} from={0} />
            <View style={{ width: 44, height: 4, borderRadius: 2, marginTop: 8, backgroundColor: theme.heroText, opacity: 0.3 }} />
            <Pressable
              accessibilityRole="button" accessibilityLabel={RECAP_TEXT.close} onPress={onClose} hitSlop={8}
              style={({ pressed }) => ({
                position: 'absolute', top: 8, start: 12, width: 36, height: 36, borderRadius: 18,
                alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1,
                ...(dark ? { backgroundColor: theme.heroTrack } : { borderWidth: 1, borderColor: theme.topOutline }),
              })}>
              <Svg width={13} height={13} viewBox="0 0 24 24" stroke={theme.heroText} strokeWidth={2.6} strokeLinecap="round">
                <Line x1="5" y1="5" x2="19" y2="19" />
                <Line x1="19" y1="5" x2="5" y2="19" />
              </Svg>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
            <View
              onLayout={(e) => setTop(e.nativeEvent.layout.height)}
              style={{ backgroundColor: theme.heroBg, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 24, alignItems: 'center' }}>
              <Glow theme={theme} dark={dark} id="glow-top" width={width} height={top} total={STRIP + top} from={STRIP} above={OVER} />
              {kicker ? <T center style={{ color: theme.heroTextMuted, fontSize: 13, letterSpacing: 0.5 }}>{kicker}</T> : null}
              <T
                center weight={dark ? 'bold' : 'medium'} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit
                style={{ color: dark ? theme.goldBright : theme.heroText, fontSize: 36, lineHeight: 46, marginTop: 4 }}>
                {title}
              </T>
              {sub ? <T center style={{ color: theme.heroTextMuted, fontSize: 14, marginTop: 2 }}>{sub}</T> : null}
              {figures.length ? (
                <View style={{ flexDirection: 'row', gap: dark ? 8 : 0, marginTop: 16, alignSelf: 'stretch' }}>
                  {figures.map((figure, i) => (
                    <View
                      key={figure.kind} accessible accessibilityLabel={`${figure.label}: ${figure.value}`}
                      style={[
                        { flex: 1, paddingVertical: 10, alignItems: 'center' },
                        // Dark: three boxes. Ivory: three columns with a hairline between them
                        dark
                          ? { backgroundColor: theme.heroTrack, borderRadius: 14 }
                          : { borderStartWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: theme.topOutline },
                      ]}>
                      <T center style={{ color: theme.heroTextMuted, fontSize: 12 }}>{figure.label}</T>
                      <T
                        center weight="bold" ltr numberOfLines={1} adjustsFontSizeToFit
                        style={{ fontSize: dark ? 16 : 17, marginTop: 2, color: tone[figure.kind], fontVariant: ['tabular-nums'] }}>
                        {figure.value}
                      </T>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
            <View style={{ padding: 16, gap: 14 }}>{children}</View>
          </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}
