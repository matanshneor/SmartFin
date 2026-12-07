/**
 * Setting budgets: one sheet for all the expense categories (the site's sheet
 * in `month.js`). What went on each this month, and a field for its monthly
 * budget; an empty field is "no budget". One save sends only what changed.
 *
 * A screen of its own, see-through, over the month screen: so it also covers
 * the bar at the bottom, which is drawn outside every screen. The rules are
 * in `lib/budgets.ts`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';

import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  BUDGET_TEXT, changedLimits, fieldLabel, rowTitle, saveFailure, spentLine, startValue, typedBudget, type BudgetRow,
} from '../lib/budgets';
import { screens } from '../lib/cache';
import { done, refused, tick } from '../lib/haptics';
import { currentMonth, monthPath } from '../lib/month';
import type { Month } from '../lib/monthview';
import { useScreen } from '../lib/useScreen';
import { font, useTheme } from '../theme';
import { Sheet, useOverlays } from '../ui/overlays';
import { T } from '../ui/T';

export default function BudgetsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const overlays = useOverlays();
  const { api } = useAuth();
  /** `cat`: the category whose field the sheet opens on (from a category's row in the settings). */
  const asked = useLocalSearchParams<{ cat?: string }>();

  // The categories follow the month's data until a field is touched (what is
  // held may be old, and a category added a moment ago is not in it yet); from
  // then on they stay as they are: a refresh behind the sheet moves no field
  // under the finger
  const { state } = useScreen<Month>(monthPath(currentMonth()));
  const live = state.kind === 'ready' ? state.data.expense?.budgets ?? [] : null;
  const [held, setHeld] = useState<BudgetRow[] | null>(null);
  const rows = held ?? live;

  /** The fields that were touched, by category. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef(false);
  const limits = useMemo(() => changedLimits(rows ?? [], typed), [rows, typed]);
  const changed = Object.keys(limits).length > 0;

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef<Record<string, number>>({});
  const fields = useRef<Record<string, ComponentRef<typeof TextInput> | null>>({});
  const reveal = (id: string) => {
    // After the keyboard is up and the sheet has taken its new height
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, (places.current[id] ?? 0) - 14), animated: true }), 320);
  };

  // Opened on one category: its field takes the typing, with what it holds marked
  const wanted = rows?.some((row) => row.category_id === asked.cat) ? asked.cat : undefined;
  useEffect(() => {
    if (!wanted) return;
    // Once the sheet has come up
    const timer = setTimeout(() => fields.current[wanted]?.focus(), 450);
    return () => clearTimeout(timer);
  }, [wanted]);

  const close = () => {
    Keyboard.dismiss();
    setVisible(false);
  };
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/month');
    if (saved.current) overlays.toast(BUDGET_TEXT.saved);
  };

  const save = async () => {
    if (!changed || saving) return;
    tick();
    setSaving(true);
    setError('');
    try {
      await api.put('/api/family/settings', { limits });
      done();
      saved.current = true;
      // The month's bars, the home's alerts: all of them measure against these
      screens.invalidate();
      close();
    } catch (e) {
      // A session that ended moves to the sign-in screen by itself
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      refused();
      setError(saveFailure(e instanceof ApiError ? e : null));
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible} onClose={close} onGone={leave} scroll={scroll}
      // With the keyboard up, a touch outside puts it away; the sheet and what was typed stay
      onOutside={() => (Keyboard.isVisible() ? Keyboard.dismiss() : close())}
      title={BUDGET_TEXT.title} note={BUDGET_TEXT.hint}
      footer={
        <View style={{ gap: 8 }}>
          {error ? (
            <T accessibilityRole="alert" accessibilityLiveRegion="assertive" weight="medium" center style={{ color: theme.expense, fontSize: 14 }}>
              {error}
            </T>
          ) : null}
          {/* One main button; closing is the ✕ at the top (Matan, 7.12). Nothing
              to save until a field holds something else than it started with */}
          <Pressable
            accessibilityRole="button" accessibilityState={{ disabled: !changed || saving, busy: saving }}
            disabled={!changed || saving} onPress={save}
            style={({ pressed }) => ({
              minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10,
              backgroundColor: changed ? theme.submit : theme.switchOff,
              opacity: saving ? 0.6 : !changed ? 0.55 : pressed ? 0.85 : 1,
            })}>
            {saving ? <ActivityIndicator color={theme.submitText} /> : null}
            <T weight="bold" style={{ color: theme.submitText, fontSize: 16, letterSpacing: 0.3 }}>
              {saving ? BUDGET_TEXT.saving : BUDGET_TEXT.save}
            </T>
          </Pressable>
        </View>
      }>
      {rows === null ? <ActivityIndicator color={theme.gold} style={{ paddingVertical: 30 }} /> : null}
      <View pointerEvents={saving ? 'none' : 'auto'}>
        {/* A heading over each column; the fields say theirs to a screen reader themselves */}
        {rows?.length ? (
          <View
            accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
            style={{
              flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6,
              borderBottomWidth: 1, borderBottomColor: theme.divider,
            }}>
            <T weight="bold" style={{ color: theme.textMuted, fontSize: 12 }}>{BUDGET_TEXT.colName}</T>
            <T weight="bold" style={{ color: theme.textMuted, fontSize: 12 }}>{BUDGET_TEXT.colBudget}</T>
          </View>
        ) : null}
        {(rows ?? []).map((row, i) => (
          <View
            key={row.category_id}
            onLayout={(e) => { places.current[row.category_id] = e.nativeEvent.layout.y; }}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
              borderTopWidth: i === 0 ? 0 : 1, borderTopColor: theme.divider,
            }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T weight="semibold" numberOfLines={1}>{rowTitle(row)}</T>
              <T style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{spentLine(row)}</T>
            </View>
            {/* Left to right whatever the screen's direction: the sign, then the
                box. The sign stands outside the box (Matan, 7.12), the number
                in the box's middle */}
            <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T ltr weight="bold" style={{ color: theme.textMuted, fontSize: 16 }}>₪</T>
              <Pressable
                accessible={false} onPress={() => fields.current[row.category_id]?.focus()}
                style={{
                  width: 96, minHeight: 44, justifyContent: 'center', paddingHorizontal: 6,
                  borderRadius: 12, borderWidth: 1, borderColor: theme.inputBorder, backgroundColor: theme.input,
                }}>
                <TextInput
                  ref={(node) => { fields.current[row.category_id] = node; }}
                  accessibilityLabel={fieldLabel(row)}
                  value={typed[row.category_id] ?? startValue(row)}
                  onChangeText={(text) => setTyped((was) => ({ ...was, [row.category_id]: typedBudget(text) }))}
                  onFocus={() => {
                    if (!held) setHeld(rows);
                    reveal(row.category_id);
                  }}
                  keyboardType="number-pad" inputMode="numeric" autoComplete="off" autoCorrect={false}
                  maxLength={10} selectTextOnFocus={row.category_id === wanted}
                  style={{
                    padding: 0, fontFamily: font.medium, fontSize: 16, color: theme.text,
                    textAlign: 'center', writingDirection: 'ltr', fontVariant: ['tabular-nums'],
                  }}
                />
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  );
}
