/** The pieces every screen is built from. */
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Keyboard, LayoutAnimation, Platform, Pressable, ScrollView, View, type DimensionValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';

import { onScrollHold } from '../lib/scrollHold';
import { onTabTop } from '../lib/tabTop';
import { type Theme } from '../theme';
import { T } from './T';

/** The floating bar at the bottom (`(tabs)/_layout.tsx`). */
export const DOCK_HEIGHT = 66;
export const DOCK_GAP = 10;
/** The + beside the bar. */
export const FAB_SIZE = 64;

/** How much room a screen leaves at its end so the bar never covers content. */
export function useDockSpace() {
  return useSafeAreaInsets().bottom + DOCK_GAP + DOCK_HEIGHT + 24;
}

export function card(theme: Theme) {
  return {
    backgroundColor: theme.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    // A soft, warm shadow instead of a hard edge (Ivory)
    shadowColor: '#785F1E', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 8 },
  } as const;
}

export function Button({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: theme.button, borderRadius: 16, height: 54, paddingHorizontal: 24,
        alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1,
      })}>
      <T weight="bold" style={{ color: theme.buttonText, fontSize: 17 }}>{label}</T>
    </Pressable>
  );
}

export function Loading({ theme, color }: { theme: Theme; color?: string }) {
  return (
    <View style={{ paddingVertical: 56, alignItems: 'center' }}>
      <ActivityIndicator color={color ?? theme.gold} accessibilityLabel="טוען" />
    </View>
  );
}

export function ErrorState({ theme, message, onRetry }: { theme: Theme; message: string; onRetry: () => void }) {
  return (
    <View style={{ padding: 28, gap: 18 }}>
      <T weight="semibold" center style={{ fontSize: 18 }} accessibilityRole="alert">
        {message}
      </T>
      <Button theme={theme} label="לנסות שוב" onPress={onRetry} />
    </View>
  );
}

/** A screen that has not been built yet. */
export function ComingSoon({ theme, title, children }: { theme: Theme; title: string; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <View style={{ backgroundColor: theme.heroBg, paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 22 }}>
        <T weight="bold" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 24 }}>
          {title}
        </T>
      </View>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingBottom: dock, gap: 8 }}>
        <T center weight="bold" style={{ fontSize: 19 }}>המסך הזה בבנייה</T>
        <T center style={{ color: theme.textMuted }}>בינתיים הוא זמין באתר, כרגיל.</T>
        {children}
      </View>
    </View>
  );
}

/**
 * The arrow at the end of a row that opens in place. One rule for the whole
 * app (the owner, 7.12): a closed row points onward, the way Hebrew reads, as
 * `Onward` does; an open one points down. `still`: a field that opens a list
 * of choices, where the arrow always points down.
 */
export function Chevron({ color, open, size = 16, still = false }: { color: string; open?: boolean; size?: number; still?: boolean }) {
  const down = Boolean(open || still);
  // It turns with its row (Matan, 7.12), and stands at once when the phone asks for less motion
  const turn = useRef(new Animated.Value(down ? 0 : 1)).current;
  useEffect(() => {
    const motion = Animated.timing(turn, {
      toValue: down ? 0 : 1, duration: lessMotion ? 0 : BOX_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [down, turn]);
  return (
    <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] }}>
      <Svg
        width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5}
        strokeLinecap="round" strokeLinejoin="round">
        <Polyline points="6 9 12 15 18 9" />
      </Svg>
    </Animated.View>
  );
}

/** How long a box takes to open or close, and its arrow to turn. */
export const BOX_MS = 240;

// The phone's "reduce motion", kept for what cannot hold a listener of its own
let lessMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((value) => { lessMotion = value; }, () => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => { lessMotion = value; });

/** The phone asks for less motion, as known this moment: for what holds no listener of its own. */
export const prefersLessMotion = () => lessMotion;

/**
 * The next change of layout happens in motion: a box opens and the rows under
 * it move down with it, instead of jumping. Called right before the state changes.
 */
export function moveNextLayout() {
  if (lessMotion || Platform.OS !== 'ios') return;
  LayoutAnimation.configureNext(LayoutAnimation.create(BOX_MS, 'easeInEaseOut', 'opacity'));
}

/** The arrow that leads on, at the end of a row: it points the way Hebrew reads. */
export function Onward({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}

/** True when the phone asks for less motion: nothing pulses or slides then. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => alive && setReduced(value), () => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      listener.remove();
    };
  }, []);
  return reduced;
}

/**
 * The site's switch (`.pref-switch`), drawn only: the row it sits in is what
 * is pressed. Hollow when off and filled when on, so the two are told apart
 * at a glance. The knob rests where reading starts and crosses over when on;
 * the phone's own switch does the opposite inside a right-to-left screen.
 */
export function SwitchMark({ theme, on }: { theme: Theme; on: boolean }) {
  const reduced = useReducedMotion();
  const at = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    // A margin, not a shift: a margin at the start follows the screen's direction
    Animated.timing(at, { toValue: on ? 1 : 0, duration: reduced ? 0 : 180, useNativeDriver: false }).start();
  }, [at, on, reduced]);
  return (
    <View
      style={{
        width: 46, height: 26, borderRadius: 13, borderWidth: 2, paddingHorizontal: 1,
        justifyContent: 'center', alignItems: 'flex-start',
        borderColor: on ? theme.gold : theme.switchOff, backgroundColor: on ? theme.gold : 'transparent',
      }}>
      <Animated.View
        style={{
          width: 20, height: 20, borderRadius: 10, backgroundColor: on ? '#FFFFFF' : theme.switchOff,
          marginStart: at.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }),
        }}
      />
    </View>
  );
}

/**
 * For a field Hebrew is typed into: its hint, its cursor and its words start
 * on the right.
 *
 * The one place a side is named, and only for a field. A `Text` learns the
 * direction of the tree it sits in, and "auto" then starts on the right
 * (`T`). A field is not told the tree's direction (React Native 0.88,
 * `BaseTextInputProps::getEffectiveTextAttributes`), so "auto" is the left
 * for it on every phone, and "right" is the right: nothing swaps the two.
 */
export const hebrewField = { textAlign: 'right', writingDirection: 'rtl' } as const;

/**
 * How much of the screen's bottom the keyboard covers, in points; 0 when it
 * is down. The change is animated with the keyboard itself, so what sits
 * above it rides up with it.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const move = (to: number, duration?: number) => {
      if (ios && duration) LayoutAnimation.configureNext(LayoutAnimation.create(duration, 'keyboard', 'opacity'));
      setHeight(to);
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => move(e.endCoordinates.height, e.duration));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => move(0, e?.duration));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** The shape of what is about to appear, instead of a spinner on an empty screen. */
export function ScreenSkeleton({ theme, cards = 3 }: { theme: Theme; cards?: number }) {
  const pulse = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  const bar = (width: DimensionValue, height = 14) => (
    <View style={{ width, height, borderRadius: height / 2, backgroundColor: theme.track }} />
  );
  return (
    <Animated.View
      accessible accessibilityRole="progressbar" accessibilityLabel="טוען"
      style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14, opacity: pulse }}>
      {Array.from({ length: cards }, (_, i) => (
        <View key={i} style={[card(theme), { gap: 16, paddingVertical: 20 }]}>
          {bar('42%', 18)}
          {bar('100%')}
          {bar('86%')}
          {i === 0 ? bar('64%') : null}
        </View>
      ))}
    </Animated.View>
  );
}

/** What is on the screen may be old: the last refresh found no connection. */
export function OfflineNote({ theme }: { theme: Theme }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        marginHorizontal: 16, marginTop: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14,
        backgroundColor: theme.goldDim, borderWidth: 1, borderColor: theme.goldBorder,
      }}>
      <T weight="medium" style={{ fontSize: 14 }}>אין חיבור לאינטרנט. מוצג המידע האחרון שנטען.</T>
    </View>
  );
}

/** A chip of the filters (the site's `.date-chip`): grey, and gold when it is the one chosen. */
export function Chip({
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

/** The magnifying glass: the site's icon. */
export function Glass({ color, size = 20, weight = 2.4 }: { color: string; size?: number; weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={11} cy={11} r={7} />
      <Line x1={16.5} y1={16.5} x2={21} y2={21} />
    </Svg>
  );
}

/** A round button on a screen's dark top (the site's `.hero-icon-btn`), with the magnifying glass: it opens the search. */
export function SearchButton({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: theme.topOutline, opacity: pressed ? 0.6 : 1,
      })}>
      <Glass color={theme.heroText} weight={2} />
    </Pressable>
  );
}

/**
 * A scroller that holds still while a transaction's row on it is pulled
 * aside (`lib/scrollHold.ts`), so the screen does not creep up or down with
 * the finger.
 */
export function useScrollHold(scroller: RefObject<ComponentRef<typeof ScrollView> | null>) {
  useEffect(
    () => onScrollHold((held) => scroller.current?.setNativeProps({ scrollEnabled: !held })),
    [scroller],
  );
}

/**
 * The scroller of a tab's screen: a touch on the tab while it is in view
 * brings it back to its top (`lib/tabTop.ts`). A screen that already holds
 * its scroller passes it in.
 */
export function useTabTop(name: string, held?: RefObject<ComponentRef<typeof ScrollView> | null>) {
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  const scroller = held ?? own;
  useScrollHold(scroller);
  const reduced = useReducedMotion();
  useEffect(
    () => onTabTop(name, () => scroller.current?.scrollTo({ y: 0, animated: !reduced })),
    [name, reduced, scroller],
  );
  return scroller;
}

/**
 * The pull-to-refresh wheel (Matan, 9.12): the iPhone's own, grey, centred
 * just under the Dynamic Island. The system draws its wheel at the very top
 * of the scroller, and on these screens the golden top runs up behind the
 * status bar, so it fell behind the island and nobody saw a refresh happen.
 * The scroller's own wheel is made transparent (`PULL_TINT`) and this one
 * stands over the screen while the refresh runs.
 */
export function PullSpinner({ refreshing }: { refreshing: boolean }) {
  const insets = useSafeAreaInsets();
  if (!refreshing) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: Math.max(insets.top, 20) + 4, left: 0, right: 0, alignItems: 'center' }}>
      <ActivityIndicator size="small" color="#8E8E93" />
    </View>
  );
}

/** For the scroller's own wheel, which `PullSpinner` replaces. */
export const PULL_TINT = 'transparent';
