/**
 * A row that is pulled aside to show "מחיקה" and "עריכה" behind it (Matan,
 * 7.12), as a mail row on the phone. One direction only: from the amount's
 * side inwards. The rules of the motion are in `lib/swipe.ts`.
 *
 * One row stands open at a moment: opening another, or touching the open one,
 * closes it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { tick } from '../lib/haptics';
import { holdScroll } from '../lib/scrollHold';
import { ACTIONS_WIDTH, dragged, settlesOpen } from '../lib/swipe';
import { type Theme } from '../theme';
import { prefersLessMotion } from './kit';
import { T } from './T';

export const SWIPE_TEXT = { remove: 'מחיקה', edit: 'עריכה' };

/** The row that stands open now: its way to close. */
let closeOpen: (() => void) | null = null;

export function SwipeRow({ theme, enabled = true, onEdit, onRemove, children }: {
  theme: Theme; enabled?: boolean; onEdit: () => void; onRemove: () => void; children: ReactNode;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const from = useRef(0);
  const [open, setOpen] = useState(false);
  // Whether this row holds the list still now: a row that goes away lets it go
  const holding = useRef(false);
  const hold = useRef((held: boolean) => {
    if (holding.current === held) return;
    holding.current = held;
    holdScroll(held);
  }).current;

  const go = (to: number, vx = 0) => {
    from.current = to;
    setOpen(to > 0);
    if (to > 0) {
      if (closeOpen !== shut) closeOpen?.();
      closeOpen = shut;
    } else if (closeOpen === shut) closeOpen = null;
    if (prefersLessMotion()) {
      x.setValue(to);
      return;
    }
    // Carrying on from the finger's speed, and coming to rest without a bounce
    Animated.spring(x, { toValue: to, velocity: vx * 1000, stiffness: 320, damping: 36, mass: 1, useNativeDriver: true }).start();
  };
  const shut = useRef(() => go(0)).current;
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => () => {
    if (closeOpen === shut) closeOpen = null;
    hold(false);
  }, [shut, hold]);

  const pan = useRef(
    PanResponder.create({
      // Sideways only: up and down belongs to the list
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      // The list under the row stands still for as long as the row is held
      onPanResponderGrant: () => { hold(true); x.stopAnimation(); },
      onPanResponderMove: (_, g) => x.setValue(dragged(from.current, g.dx, ACTIONS_WIDTH)),
      onPanResponderRelease: (_, g) => {
        hold(false);
        const at = dragged(from.current, g.dx, ACTIONS_WIDTH);
        const opens = settlesOpen(at, g.vx, ACTIONS_WIDTH);
        if (opens && from.current === 0) tick();
        goRef.current(opens ? ACTIONS_WIDTH : 0, g.vx);
      },
      onPanResponderTerminate: () => { hold(false); goRef.current(from.current); },
    }),
  ).current;

  if (!enabled) return <>{children}</>;

  const act = (what: () => void) => () => {
    tick();
    go(0);
    what();
  };
  const half = ACTIONS_WIDTH / 2;
  return (
    // Laid out by the screen's edges, whatever way the text reads: the
    // buttons wait past the left edge and come in with the row
    <View style={{ overflow: 'hidden', direction: 'ltr' }} {...pan.panHandlers}>
      <Animated.View
        accessibilityElementsHidden={!open} importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
        style={{
          position: 'absolute', left: 0, top: 0, bottom: 0, width: ACTIONS_WIDTH, flexDirection: 'row', paddingVertical: 5,
          transform: [{ translateX: Animated.subtract(x, ACTIONS_WIDTH) }],
        }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={SWIPE_TEXT.remove} onPress={act(onRemove)}
          style={({ pressed }) => ({
            width: half, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.expense,
            borderTopLeftRadius: 12, borderBottomLeftRadius: 12, opacity: pressed ? 0.8 : 1,
          })}>
          <T weight="semibold" style={{ color: '#FFFFFF', fontSize: 14 }}>{SWIPE_TEXT.remove}</T>
        </Pressable>
        <Pressable
          accessibilityRole="button" accessibilityLabel={SWIPE_TEXT.edit} onPress={act(onEdit)}
          style={({ pressed }) => ({
            width: half - 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.submit,
            borderTopRightRadius: 12, borderBottomRightRadius: 12, opacity: pressed ? 0.8 : 1,
          })}>
          <T weight="semibold" style={{ color: theme.submitText, fontSize: 14 }}>{SWIPE_TEXT.edit}</T>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ direction: 'rtl', transform: [{ translateX: x }] }}>
        {children}
        {/* Open, a touch on the row puts it back instead of opening the transaction */}
        {open ? <Pressable accessible={false} onPress={() => go(0)} style={StyleSheet.absoluteFill} /> : null}
      </Animated.View>
    </View>
  );
}
