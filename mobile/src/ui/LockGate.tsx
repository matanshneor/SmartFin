/**
 * The locked app (Matan, 7.12): when the lock is on, this stands over
 * everything until the phone recognises its owner. It asks by itself when the
 * app opens and when it comes back after more than a minute; "פתיחה" asks
 * again, and "התנתקות" is the way to another account.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../lib/auth';
import { tick } from '../lib/haptics';
import { LOCK_TEXT, locksOnReturn } from '../lib/lock';
import { lockOn, recognise } from '../lib/lockStore';
import { useTheme } from '../theme';
import { T } from './T';
import { Mark, Top } from './Top';

export function LockGate() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  // Locked from the first frame: the screens under it are never seen first
  const [locked, setLocked] = useState(lockOn);
  // Out of sight while the app is away, whether or not it comes back locked
  const [covered, setCovered] = useState(false);
  const lockedNow = useRef(locked);
  lockedNow.current = locked;
  const asking = useRef(false);
  const leftAt = useRef<number | null>(null);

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
      // ("inactive"): only a real leaving counts
      if (state === 'background') {
        if (leftAt.current === null) leftAt.current = Date.now();
        if (lockOn()) setCovered(true);
        return;
      }
      if (state !== 'active' || leftAt.current === null) return;
      const away = Date.now() - leftAt.current;
      leftAt.current = null;
      setCovered(false);
      if (!lockOn()) return;
      if (lockedNow.current || locksOnReturn(away)) {
        setLocked(true);
        ask();
      }
    });
    return () => listening.remove();
  }, [ask]);

  if (!locked && !covered) return null;
  return (
    <>
      {/* Under the window below, which takes a frame to arrive */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }]} />
      {/* `transparent`: an opaque window takes the screens under it off the
          phone's display, and they come back with pieces missing */}
      <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
        <View style={{ flex: 1, direction: 'rtl', backgroundColor: theme.bg }}>
          <Top theme={theme} style={{ paddingTop: insets.top + 64, paddingBottom: 56, alignItems: 'center', gap: 14 }}>
            <Mark theme={theme} size={68} />
            <T weight="bold" style={{ color: theme.text, fontSize: 26, writingDirection: 'ltr' }}>SmartFin+</T>
          </Top>
          {locked ? (
            <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 44, paddingBottom: insets.bottom + 20 }}>
              <T weight="semibold" style={{ fontSize: 19 }}>{LOCK_TEXT.locked}</T>
              <Pressable
                accessibilityRole="button" onPress={() => { tick(); ask(); }}
                style={({ pressed }) => ({
                  alignSelf: 'stretch', marginTop: 28, minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: theme.submit, opacity: pressed ? 0.85 : 1,
                })}>
                <T weight="bold" style={{ color: theme.submitText, fontSize: 17 }}>{LOCK_TEXT.open}</T>
              </Pressable>
              <View style={{ flex: 1 }} />
              <Pressable
                accessibilityRole="button" hitSlop={10} onPress={() => { tick(); signOut(); }}
                style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                <T weight="semibold" style={{ color: theme.textMuted, fontSize: 15 }}>{LOCK_TEXT.signOut}</T>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
