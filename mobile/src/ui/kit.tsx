/** The pieces every screen is built from. */
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Pressable, View, type DimensionValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import { type Theme } from '../theme';
import { T } from './T';

/** The floating bar at the bottom (`(tabs)/_layout.tsx`). */
export const DOCK_HEIGHT = 62;
export const DOCK_GAP = 10;

/** How much room a screen leaves at its end so the bar never covers content. */
export function useDockSpace() {
  return useSafeAreaInsets().bottom + DOCK_GAP + DOCK_HEIGHT + 24;
}

export function card(theme: Theme) {
  return {
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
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
      <StatusBar style="light" />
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

/** `down` opens a list in place; `side` leads on, in the reading direction. */
export function Chevron({ color, open, size = 16 }: { color: string; open?: boolean; size?: number }) {
  return (
    <Svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5}
      strokeLinecap="round" strokeLinejoin="round"
      style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
      <Polyline points="6 9 12 15 18 9" />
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
