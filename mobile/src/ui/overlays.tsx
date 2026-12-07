/**
 * What appears over a screen: a question that must be answered, a short
 * message at the bottom, and a sheet that slides up.
 *
 * Questions and messages are asked for from anywhere with `useOverlays()`;
 * there is one of each on the screen at a time, as on the site
 * (`appConfirm` and the toast in `frontend/static/js/core.js`).
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ComponentRef, type ReactNode, type Ref,
} from 'react';
import {
  Animated, BackHandler, Easing, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { closes, flung, pulled } from '../lib/sheet';
import { toastMs } from '../lib/tx';
import { useTheme, type Theme } from '../theme';
import { DOCK_GAP, DOCK_HEIGHT, useKeyboardHeight, useReducedMotion } from './kit';
import { T } from './T';

export type Choice<K extends string = string> = { key: K; label: string; danger?: boolean; primary?: boolean };

type Question = {
  title: string;
  message?: string;
  choices: Choice[];
  /** What tapping outside, or the back gesture, answers. */
  dismiss: string;
  /** A list to pick one of, with a mark on the current one, instead of buttons. */
  list?: { selected: string };
};

type ToastOptions = { action?: { label: string; run: () => void }; ms?: number; error?: boolean };
type Toast = ToastOptions & { text: string; ms: number; id: number };

type Overlays = {
  /** A yes/no question. Resolves `true` only on the confirming button. */
  confirm(q: { title: string; message?: string; yes: string; no?: string; danger?: boolean }): Promise<boolean>;
  /** A question with several answers. Resolves the chosen key, or `null` when dismissed. */
  choose<K extends string>(q: { title: string; message?: string; choices: Choice<K>[]; cancel?: string }): Promise<K | null>;
  /** One of a list, as a select does it. Resolves the chosen key, or `null` when dismissed. */
  pick(q: { title: string; options: { key: string; label: string }[]; selected: string }): Promise<string | null>;
  /** How long it stays is the site's rule (`toastMs`): longer when long, longest with an action. */
  toast(text: string, options?: ToastOptions): void;
};

const Context = createContext<Overlays | null>(null);

export function useOverlays(): Overlays {
  const value = useContext(Context);
  if (!value) throw new Error('useOverlays outside OverlayProvider');
  return value;
}

// `pick` answers with the option's key, which may be '' ("none"): its
// dismissal needs a value no option has
const DISMISSED = '\u0000dismissed';

export function OverlayProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [question, setQuestion] = useState<Question | null>(null);
  const answer = useRef<((key: string) => void) | null>(null);
  const asked = useRef<Question | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);

  const ask = useCallback((q: Question) => {
    // A second question while one is open answers the first as dismissed
    answer.current?.(asked.current?.dismiss ?? '');
    return new Promise<string>((resolve) => {
      answer.current = resolve;
      asked.current = q;
      setQuestion(q);
    });
  }, []);

  const reply = useCallback((key: string) => {
    const resolve = answer.current;
    answer.current = null;
    asked.current = null;
    setQuestion(null);
    resolve?.(key);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((held) => (held?.id === toast.id ? null : held)), toast.ms);
    return () => clearTimeout(timer);
  }, [toast]);

  const value = useMemo<Overlays>(
    () => ({
      async confirm({ title, message, yes, no = 'ביטול', danger }) {
        const key = await ask({
          title, message, dismiss: 'no',
          choices: [{ key: 'no', label: no }, { key: 'yes', label: yes, danger, primary: !danger }],
        });
        return key === 'yes';
      },
      async choose({ title, message, choices, cancel = 'ביטול' }) {
        const key = await ask({
          title, message, dismiss: '',
          choices: [...choices, { key: '', label: cancel }],
        });
        return (key || null) as never;
      },
      async pick({ title, options, selected }) {
        const key = await ask({ title, dismiss: DISMISSED, choices: options, list: { selected } });
        return key === DISMISSED ? null : key;
      },
      toast(text, options) {
        setToast({
          text, action: options?.action, error: options?.error,
          ms: options?.ms ?? toastMs(text, Boolean(options?.action)), id: ++toastId.current,
        });
      },
    }),
    [ask],
  );

  return (
    <Context.Provider value={value}>
      {children}

      <Modal visible={question !== null} transparent animationType="fade" onRequestClose={() => { if (question) reply(question.dismiss); }}>
        {question ? (
          <Pressable
            accessibilityLabel="סגירה" onPress={() => reply(question.dismiss)}
            style={{ flex: 1, direction: 'rtl', backgroundColor: 'rgba(8, 6, 3, 0.55)', justifyContent: 'center', padding: 28 }}>
            {/* A press inside the card is not a press on the backdrop */}
            <Pressable
              accessibilityRole="alert" accessibilityViewIsModal onPress={() => {}}
              style={{ backgroundColor: theme.card, borderRadius: 22, padding: 22, gap: 10, maxHeight: height - insets.top - insets.bottom - 56 }}>
              <T weight="bold" style={{ fontSize: 19 }} accessibilityRole="header">{question.title}</T>
              {question.message ? <T style={{ color: theme.textSoft, fontSize: 15, lineHeight: 22 }}>{question.message}</T> : null}
              {question.list ? (
                <>
                  <ScrollView style={{ flexGrow: 0 }} accessibilityRole="radiogroup">
                    {question.choices.map((choice, i) => {
                      const on = choice.key === question.list!.selected;
                      return (
                        <Pressable
                          key={choice.key || 'none'} accessibilityRole="radio" accessibilityState={{ checked: on }}
                          onPress={() => reply(choice.key)}
                          style={({ pressed }) => ({
                            flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 8,
                            borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, opacity: pressed ? 0.6 : 1,
                          })}>
                          <T weight={on ? 'bold' : 'regular'} style={{ flex: 1, fontSize: 16, color: on ? theme.goldText : theme.text }}>
                            {choice.label}
                          </T>
                          {on ? <T weight="bold" style={{ color: theme.goldText, fontSize: 17 }}>✓</T> : null}
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <ChoiceButton theme={theme} choice={{ key: DISMISSED, label: 'ביטול' }} wide={false} onPress={() => reply(DISMISSED)} />
                </>
              ) : (
                <View style={question.choices.length === 2 ? { flexDirection: 'row', gap: 10, marginTop: 10 } : { gap: 10, marginTop: 10 }}>
                  {question.choices.map((choice) => (
                    <ChoiceButton key={choice.key || 'cancel'} theme={theme} choice={choice} wide={question.choices.length === 2} onPress={() => reply(choice.key)} />
                  ))}
                </View>
              )}
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>

      {toast ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + DOCK_GAP + DOCK_HEIGHT + 14, alignItems: 'center' }}>
          <View
            accessibilityRole="alert" accessibilityLiveRegion={toast.error ? 'assertive' : 'polite'}
            style={{
              direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: 460,
              backgroundColor: toast.error ? '#7A1D1D' : '#24201A', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 18,
              shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10,
            }}>
            <T weight="medium" style={{ color: toast.error ? '#FDECEC' : '#FFF8E7', fontSize: 15, flexShrink: 1 }}>{toast.text}</T>
            {toast.action ? (
              <Pressable
                accessibilityRole="button" hitSlop={10}
                onPress={() => {
                  const run = toast.action!.run;
                  setToast(null);
                  run();
                }}>
                <T weight="bold" style={{ color: theme.goldBright, fontSize: 15 }}>{toast.action.label}</T>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Context.Provider>
  );
}

function ChoiceButton({ theme, choice, wide, onPress }: { theme: Theme; choice: Choice; wide: boolean; onPress: () => void }) {
  const filled = choice.primary || choice.danger;
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({
        flex: wide ? 1 : undefined, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 14, opacity: pressed ? 0.75 : 1,
        backgroundColor: choice.danger ? theme.expense : choice.primary ? theme.button : 'transparent',
        borderWidth: filled ? 0 : 1, borderColor: theme.inputBorder,
      })}>
      <T weight="bold" center style={{ color: filled ? '#FFFFFF' : theme.text, fontSize: 16 }}>{choice.label}</T>
    </Pressable>
  );
}

// The site's sheet curve (`--ease-sheet`)
const SHEET_EASE = Easing.bezier(0.32, 0.72, 0, 1);

/**
 * How a sheet moves: up from the bottom as it opens, away as it closes or is
 * pulled down by its top, and the phone's back button closes it. `Sheet`
 * stands on this, and so does the summary's sheet (`recap/StorySheet.tsx`).
 *
 * `handle` goes on the part that pulls the sheet; `moving` on the sheet itself.
 */
/** The most a sheet stretches upwards when pulled that way. */
export const SHEET_STRETCH = 130;

/**
 * Under a sheet's bottom edge, in its own colour: stretched upwards, the
 * sheet shows this instead of the screen behind it.
 */
export function SheetUnder({ color }: { color: string }) {
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '100%', height: SHEET_STRETCH, backgroundColor: color }} />;
}

export function useSheetMotion({ visible, onClose, onGone }: {
  visible: boolean; onClose: () => void; onGone?: () => void;
}) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const open = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const thrownAway = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  const gone = useRef(onGone);
  gone.current = onGone;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) drag.setValue(0);
    // Thrown down, the sheet leaves at speed; closed any other way, it starts from rest
    const thrown = thrownAway.current;
    thrownAway.current = false;
    const motion = Animated.timing(open, {
      toValue: visible ? 1 : 0,
      duration: reduced ? 140 : visible ? 400 : 240,
      easing: visible ? SHEET_EASE : thrown ? Easing.out(Easing.quad) : Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    motion.start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
        gone.current?.();
      }
    });
    return () => motion.stop();
  }, [mounted, visible, reduced, open, drag]);

  useEffect(() => {
    if (!visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current();
      return true;
    });
    return () => back.remove();
  }, [visible]);

  /** Back to its place, carrying on from the finger's speed (points a millisecond). */
  const settle = (vy: number) => {
    Animated.spring(drag, {
      toValue: 0, velocity: vy * 1000, stiffness: 320, damping: 36, mass: 1, useNativeDriver: true,
    }).start();
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      // Down with the finger; up it stretches a little and resists
      onPanResponderMove: (_, g) => drag.setValue(pulled(g.dy, SHEET_STRETCH)),
      onPanResponderRelease: (_, g) => {
        if (closes(g.dy, g.vy)) {
          thrownAway.current = flung(g.vy);
          close.current();
        } else settleRef.current(g.dy > 0 ? g.vy : 0);
      },
      onPanResponderTerminate: () => settleRef.current(0),
    }),
  ).current;

  const slide = reduced ? drag : Animated.add(open.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag);
  return {
    mounted,
    /** 0 closed, 1 open: what is behind the sheet darkens with it. */
    open,
    height,
    handle: pan.panHandlers,
    moving: { opacity: reduced ? open : 1, transform: [{ translateY: slide }] },
  };
}

/**
 * A sheet that slides up from the bottom and holds a form. The content
 * scrolls, the footer stays in sight, and the keyboard pushes both up instead
 * of covering them. Pulled down by its top, it closes.
 *
 * Drawn inside the screen's own tree, not in a window of its own: a question
 * and a message asked from inside it appear over it.
 */
export function Sheet({
  visible, onClose, onOutside, onGone, title, note, aside, children, footer, scroll,
}: {
  visible: boolean;
  onClose: () => void;
  /** A touch outside the sheet, when that is not simply "close". */
  onOutside?: () => void;
  /** The sheet has finished sliding away. */
  onGone?: () => void;
  title: string;
  /** A small line under the title. */
  note?: string;
  /** Beside the title: a small button. */
  aside?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: Ref<ComponentRef<typeof ScrollView>>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { mounted, open, height, handle, moving } = useSheetMotion({ visible, onClose, onGone });

  if (!mounted) return null;

  // iOS leaves the screen at its full height under the keyboard; Android
  // shrinks the window by itself
  const covered = Platform.OS === 'ios' ? keyboard : 0;

  return (
    <View pointerEvents={visible ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { direction: 'rtl' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8, 6, 3, 0.5)', opacity: open }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="סגירה" onPress={onOutside ?? onClose} style={{ flex: 1 }} />
      </Animated.View>
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          accessibilityViewIsModal onAccessibilityEscape={onClose}
          style={{
            // The sheet itself reaches the bottom of the screen and makes room
            // inside: a see-through keyboard then shows the sheet, not the screen behind
            maxHeight: height - insets.top - 10, backgroundColor: theme.sheet,
            borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingBottom: covered ? covered + 10 : insets.bottom + 10,
            ...moving,
            shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 24,
          }}>
          <SheetUnder color={theme.sheet} />
          <View {...handle}>
            <View style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 2 }}>
              <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: theme.inputBorder, opacity: 0.45 }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, minHeight: 50 }}>
              <View style={{ flex: 1 }}>
                <T weight="bold" accessibilityRole="header" style={{ fontSize: 20 }}>{title}</T>
                {note ? <T style={{ color: theme.textMuted, fontSize: 12, lineHeight: 16, marginTop: 1 }}>{note}</T> : null}
              </View>
              {aside}
              <Pressable
                accessibilityRole="button" accessibilityLabel="סגירה" onPress={onClose} hitSlop={10}
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theme.track, alignItems: 'center', justifyContent: 'center' }}>
                <T weight="bold" style={{ color: theme.textSoft, fontSize: 15 }}>✕</T>
              </Pressable>
            </View>
          </View>
          <ScrollView
            ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 14, gap: 16 }}>
            {children}
          </ScrollView>
          {footer ? (
            <View style={{ paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border }}>{footer}</View>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}
