/**
 * What appears over a screen: a question that must be answered, a short
 * message at the bottom, and a sheet that slides up.
 *
 * Questions and messages are asked for from anywhere with `useOverlays()`;
 * there is one of each on the screen at a time, as on the site
 * (`appConfirm` and the toast in `frontend/static/js/core.js`).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type Theme } from '../theme';
import { DOCK_GAP, DOCK_HEIGHT } from './kit';
import { T } from './T';

export type Choice<K extends string = string> = { key: K; label: string; danger?: boolean; primary?: boolean };

type Question = {
  title: string;
  message?: string;
  choices: Choice[];
  /** What tapping outside, or the back gesture, answers. */
  dismiss: string;
};

type Toast = { text: string; action?: { label: string; run: () => void }; ms: number; id: number };

type Overlays = {
  /** A yes/no question. Resolves `true` only on the confirming button. */
  confirm(q: { title: string; message?: string; yes: string; no?: string; danger?: boolean }): Promise<boolean>;
  /** A question with several answers. Resolves the chosen key, or `null` when dismissed. */
  choose<K extends string>(q: { title: string; message?: string; choices: Choice<K>[]; cancel?: string }): Promise<K | null>;
  toast(text: string, options?: { action?: { label: string; run: () => void }; ms?: number }): void;
};

const Context = createContext<Overlays | null>(null);

export function useOverlays(): Overlays {
  const value = useContext(Context);
  if (!value) throw new Error('useOverlays outside OverlayProvider');
  return value;
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState<Question | null>(null);
  const answer = useRef<((key: string) => void) | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);

  const ask = useCallback((q: Question) => {
    // A second question while one is open answers the first as dismissed
    answer.current?.(question?.dismiss ?? '');
    return new Promise<string>((resolve) => {
      answer.current = resolve;
      setQuestion(q);
    });
  }, [question]);

  const reply = useCallback((key: string) => {
    const resolve = answer.current;
    answer.current = null;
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
      toast(text, options) {
        setToast({ text, action: options?.action, ms: options?.ms ?? 3000, id: ++toastId.current });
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
              style={{ backgroundColor: theme.card, borderRadius: 22, padding: 22, gap: 10 }}>
              <T weight="bold" style={{ fontSize: 19 }} accessibilityRole="header">{question.title}</T>
              {question.message ? <T style={{ color: theme.textSoft, fontSize: 15, lineHeight: 22 }}>{question.message}</T> : null}
              <View style={question.choices.length === 2 ? { flexDirection: 'row', gap: 10, marginTop: 10 } : { gap: 10, marginTop: 10 }}>
                {question.choices.map((choice) => (
                  <ChoiceButton key={choice.key || 'cancel'} theme={theme} choice={choice} wide={question.choices.length === 2} onPress={() => reply(choice.key)} />
                ))}
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>

      {toast ? (
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + DOCK_GAP + DOCK_HEIGHT + 12, alignItems: 'center' }}>
          <View
            accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={{
              direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: 460,
              backgroundColor: theme.heroBg, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 18,
              shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10,
            }}>
            <T weight="medium" style={{ color: theme.heroText, fontSize: 15, flexShrink: 1 }}>{toast.text}</T>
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

/**
 * A sheet that slides up from the bottom and holds a form. The content
 * scrolls, and the keyboard pushes it up instead of covering it.
 */
export function Sheet({
  visible, onClose, title, children, footer,
}: { visible: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, direction: 'rtl' }}>
        <Pressable accessibilityLabel="סגירה" onPress={onClose} style={{ flex: 1, minHeight: insets.top + 24, backgroundColor: 'rgba(8, 6, 3, 0.45)' }} />
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '92%', backgroundColor: theme.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
            marginTop: -24, paddingBottom: insets.bottom + 12,
          }}>
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.inputBorder, opacity: 0.5 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 }}>
            <T weight="bold" accessibilityRole="header" style={{ flex: 1, fontSize: 21 }}>{title}</T>
            <Pressable
              accessibilityRole="button" accessibilityLabel="סגירה" onPress={onClose} hitSlop={10}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theme.track, alignItems: 'center', justifyContent: 'center' }}>
              <T weight="bold" style={{ color: theme.textSoft, fontSize: 15 }}>✕</T>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 16 }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
