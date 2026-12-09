/**
 * The locked app (Matan, 7.12): when the lock is on, this stands over
 * everything until the phone recognises its owner. It asks by itself when the
 * app opens and when it comes back after more than a minute; the round button
 * asks again, and "התנתקות" is the way to another account.
 *
 * The look (Matan, 8.12): the whole screen in the Ivory run of colour, the
 * mark and the name, and under them a quiet round button. Opened, it does not
 * jump away: it fades, and the app is there under it.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useAuth } from '../lib/auth';
import { tick } from '../lib/haptics';
import { LOCK_TEXT, locksOnReturn, type LockKind } from '../lib/lock';
import { lockOn, phoneLock, recognise } from '../lib/lockStore';
import { useTheme } from '../theme';
import { prefersLessMotion } from './kit';
import { T } from './T';
import { Mark } from './Top';

/** How long the screen takes to fade once the app is open. */
const FADE_MS = 480;

export function LockGate() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { signOut } = useAuth();
  // Locked from the first frame: the screens under it are never seen first
  const [locked, setLocked] = useState(lockOn);
  const lockedNow = useRef(locked);
  lockedNow.current = locked;
  const asking = useRef(false);
  const leftAt = useRef<number | null>(null);
  const [kind, setKind] = useState<LockKind>('face');
  useEffect(() => {
    let alive = true;
    phoneLock().then((found) => { if (alive) setKind(found); });
    return () => { alive = false; };
  }, []);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await recognise()) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    if (lockedNow.current) ask();
  }, [ask]);

  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      // The phone's own question puts the app aside without sending it away
      // ("inactive"): only a real leaving counts.
      // No cover while away (Matan, 9.12): it went up after iOS had already
      // taken the app switcher's picture, so it hid nothing there, and coming
      // back within the minute it showed for an instant. Back within the
      // minute the app is simply there; after it, the lock stands up again.
      if (state === 'background') {
        if (leftAt.current === null) leftAt.current = Date.now();
        return;
      }
      if (state !== 'active' || leftAt.current === null) return;
      const away = Date.now() - leftAt.current;
      leftAt.current = null;
      if (!lockOn()) return;
      if (lockedNow.current || locksOnReturn(away)) {
        setLocked(true);
        ask();
      }
    });
    return () => listening.remove();
  }, [ask]);

  // Standing while it is wanted, and for the moment of its fading after
  const wanted = locked;
  const [standing, setStanding] = useState(wanted);
  const seen = useRef(new Animated.Value(1)).current;
  // Fading, it stays as it was: the button does not leave before the rest
  const [withButton, setWithButton] = useState(locked);
  useLayoutEffect(() => {
    if (wanted) setWithButton(locked);
  }, [wanted, locked]);
  useLayoutEffect(() => {
    if (!wanted) return;
    seen.stopAnimation();
    seen.setValue(1);
    setStanding(true);
  }, [wanted, seen]);
  useEffect(() => {
    if (wanted) return;
    // Back within the minute, never locked: the app is simply there (Matan,
    // 9.12). The cover only hid it from the app switcher; fading it out read
    // as a pause on the lock screen. The fade is for an unlock.
    if (prefersLessMotion() || !withButton) {
      setStanding(false);
      return;
    }
    const fading = Animated.timing(seen, { toValue: 0, duration: FADE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    fading.start(({ finished }) => { if (finished) setStanding(false); });
    return () => fading.stop();
  }, [wanted, seen, withButton]);

  if (!wanted && !standing) return null;
  const face = kind === 'face' || kind === 'none';
  return (
    <>
    {/* Under the window below, which takes a frame to arrive */}
    {wanted ? <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.top[1] }]} /> : null}
    {/* `transparent`: an opaque window takes the screens under it off the
        phone's display, and they come back with pieces missing */}
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View pointerEvents={wanted ? 'auto' : 'none'} style={{ flex: 1, backgroundColor: theme.bg, opacity: seen }}>
        <Svg width={width} height={height} style={{ position: 'absolute', top: 0, left: 0 }}>
          <Defs>
            <LinearGradient id="lock" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={theme.top[0]} />
              <Stop offset="0.48" stopColor={theme.top[1]} />
              <Stop offset="1" stopColor={theme.top[2]} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#lock)" />
        </Svg>
        <View style={{ flex: 1, direction: 'rtl', alignItems: 'center', paddingHorizontal: 28, paddingBottom: insets.bottom + 20 }}>
          <View style={{ flex: 1 }} />
          <Mark theme={theme} size={84} />
          <T weight="bold" style={{ color: theme.heroText, fontSize: 28, marginTop: 18, writingDirection: 'ltr' }}>SmartFin+</T>
          {/* Away and not locked, only the mark and the name: nothing to press */}
          <View style={{ marginTop: 56, opacity: withButton ? 1 : 0 }} pointerEvents={locked ? 'auto' : 'none'}>
            <Pressable
              accessibilityRole="button" accessibilityLabel={LOCK_TEXT.open(kind)} hitSlop={10} onPress={() => { tick(); ask(); }}
              style={({ pressed }) => ({ alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card }}>
                <Svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                  {face ? (
                    <>
                      <Path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                      <Path d="M9 9.5v1.5M15 9.5v1.5M9.5 15a3.6 3.6 0 0 0 5 0" />
                    </>
                  ) : (
                    <>
                      <Rect x={5} y={11} width={14} height={9} rx={2} />
                      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
                    </>
                  )}
                </Svg>
              </View>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 16 }}>{LOCK_TEXT.open(kind)}</T>
            </Pressable>
          </View>
          <View style={{ flex: 1.4 }} />
          <Pressable
            accessibilityRole="button" hitSlop={10} disabled={!locked} onPress={() => { tick(); signOut(); }}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: !withButton ? 0 : pressed ? 0.6 : 1 })}>
            <T weight="semibold" style={{ color: theme.heroTextMuted, fontSize: 15 }}>{LOCK_TEXT.signOut}</T>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
    </>
  );
}
