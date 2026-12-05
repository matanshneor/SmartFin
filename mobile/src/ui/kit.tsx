/** The pieces every screen is built from. */
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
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
