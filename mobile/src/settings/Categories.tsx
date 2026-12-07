/**
 * The settings' categories (the site's group in `settings_view.html`, with
 * `settings.js`): one tab for each of expenses, income and savings. Each row
 * shows its average a month and, for an expense, its budget: "קביעת תקציב",
 * or the amount once one is set. A tap opens a field under the row itself
 * (Matan, 7.12: "אני לא רוצה שזה ישלח למסך החודש"), one at a time.
 *
 * "ניהול" turns the list into the managing one: a handle to drag a category
 * to another place (saved when dropped), and a pencil on a category the
 * family made. The pencil, and "＋ קטגוריה חדשה" under the list, open one
 * sheet (`app/category-edit.tsx`: a name and an icon, and deleting for the
 * family's manager). Last, a quiet link restores the default categories
 * (only what is missing, named in the question).
 *
 * Every change asks again for everything held (`screens.invalidate`): the
 * add window's lists carry the categories and their order.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { typedBudget } from '../lib/budgets';
import { screens } from '../lib/cache';
import {
  budgetLink, budgetSave, budgetStart, CAT_TYPES, CATEGORY_TEXT as C, moved, movedTo, ordered, restoredToast, restoreMessage,
  type CatLists, type CatType, type CatView,
} from '../lib/categories';
import { done, refused, tick } from '../lib/haptics';
import { font, type Theme } from '../theme';
import { useOverlays } from '../ui/overlays';
import { LARGEST_TEXT, T } from '../ui/T';

type Drag = { id: string; from: number; to: number };
type Budget = { id: string; typed: string; error: string; saving: boolean };

export function Categories({ theme, cats, manager, onChanged, onDragging }: {
  theme: Theme; cats: CatLists; manager: boolean;
  /** Something was saved: the settings are asked again. */
  onChanged: () => void;
  /** A category is being dragged: the screen behind must not scroll with the finger. */
  onDragging?: (on: boolean) => void;
}) {
  const router = useRouter();
  const { api } = useAuth();
  const overlays = useOverlays();
  const { fontScale } = useWindowDimensions();
  const [tab, setTab] = useState<CatType>('expense');
  const [managing, setManaging] = useState(false);
  const [order, setOrder] = useState<Partial<Record<CatType, string[]>>>({});
  const [budget, setBudget] = useState<Budget | null>(null);
  /** A budget saved a moment ago, until the server's answer carries it. */
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const held = useRef<Drag | null>(null);
  const busy = useRef(false);

  // What the server sent is the truth again once it arrives
  useEffect(() => { setOrder({}); setSaved({}); }, [cats]);

  // Every row is one height, so a dragged one knows how many places it passed
  const rowHeight = Math.round(56 * Math.min(Math.max(fontScale, 1), LARGEST_TEXT));
  const shown = ordered(cats[tab] ?? [], order[tab]);
  const changed = () => {
    screens.invalidate();
    onChanged();
  };
  const fail = (e: unknown, fallback: string) => overlays.toast(failureText(e instanceof ApiError ? e : null, fallback), { error: true });

  const switchTab = (next: CatType) => {
    tick();
    setTab(next);
    setBudget(null);
  };

  const reorder = async (next: string[] | null) => {
    if (!next) return;
    const was = shown.map((x) => x.id);
    tick();
    setOrder((o) => ({ ...o, [tab]: next }));
    try {
      await api.put('/api/categories/reorder', { type: tab, order: next });
      // The order also decides the order in the add window
      screens.invalidate();
    } catch (e) {
      setOrder((o) => ({ ...o, [tab]: was }));
      fail(e, C.orderFailed);
    }
  };

  const dragStart = (id: string) => {
    const from = shown.findIndex((c) => c.id === id);
    if (from < 0) return;
    tick();
    dragY.setValue(0);
    held.current = { id, from, to: from };
    setDrag(held.current);
    onDragging?.(true);
  };
  const dragMove = (dy: number) => {
    const now = held.current;
    if (!now) return;
    // Never past the list's own ends
    const y = Math.max(-now.from * rowHeight, Math.min((shown.length - 1 - now.from) * rowHeight, dy));
    dragY.setValue(y);
    const to = now.from + Math.round(y / rowHeight);
    if (to !== now.to) {
      held.current = { ...now, to };
      setDrag(held.current);
    }
  };
  const dragEnd = () => {
    const now = held.current;
    held.current = null;
    setDrag(null);
    dragY.setValue(0);
    onDragging?.(false);
    if (now) reorder(movedTo(shown.map((c) => c.id), now.id, now.to));
  };

  const amountOf = (c: CatView) => (c.id in saved ? saved[c.id] : c.budget?.amount ?? null);

  const toggleBudget = (c: CatView) => {
    tick();
    setBudget((open) => (open?.id === c.id ? null : { id: c.id, typed: budgetStart(amountOf(c)), error: '', saving: false }));
  };

  const saveBudget = async (c: CatView) => {
    if (!budget || budget.saving) return;
    const save = budgetSave(c.id, budget.typed, { amount: amountOf(c), alert: c.budget?.alert });
    if (!save) { setBudget(null); return; }
    tick();
    setBudget({ ...budget, saving: true, error: '' });
    try {
      await api.put('/api/family/settings', save.body);
      done();
      setSaved((s) => ({ ...s, [c.id]: save.amount }));
      setBudget(null);
      overlays.toast(save.toast);
      // The month's bars, the home's alerts: all of them measure against these
      changed();
    } catch (e) {
      refused();
      setBudget((open) => (open ? { ...open, saving: false, error: failureText(e instanceof ApiError ? e : null, C.budgetFailed) } : open));
    }
  };

  const restore = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { missing } = await api.get<{ missing: { icon: string; name: string }[] }>('/api/categories/defaults');
      if (!missing?.length) {
        overlays.toast(C.restoreNone);
        return;
      }
      if (!(await overlays.confirm({ title: C.restoreTitle, message: restoreMessage(missing), yes: C.restoreYes }))) return;
      const done = await api.post<{ added: number }>('/api/categories/defaults');
      overlays.toast(restoredToast(done?.added ?? missing.length));
      changed();
    } catch (e) {
      fail(e, C.restoreFailed);
    } finally {
      busy.current = false;
    }
  };

  const openSheet = (id?: string) => {
    tick();
    router.push({ pathname: '/category-edit', params: id ? { type: tab, id } : { type: tab } });
  };

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <View accessibilityRole="tablist" accessibilityLabel={C.tabs} style={{ flex: 1, flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11, backgroundColor: theme.field }}>
          {CAT_TYPES.map((t) => (
            <Pressable
              key={t.key} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} onPress={() => switchTab(t.key)}
              style={{ flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t.key ? theme.card : 'transparent' }}>
              <T weight={tab === t.key ? 'semibold' : 'regular'} style={{ fontSize: 14, color: tab === t.key ? theme.goldText : theme.textSoft }}>{t.label}</T>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button" accessibilityState={{ selected: managing }}
          onPress={() => { tick(); setManaging((m) => !m); setBudget(null); }}
          style={({ pressed }) => ({
            minHeight: 42, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
            backgroundColor: managing ? theme.button : 'transparent', borderWidth: managing ? 0 : 1, borderColor: theme.border,
            opacity: pressed ? 0.7 : 1,
          })}>
          <T weight="semibold" style={{ fontSize: 14, color: managing ? theme.buttonText : theme.text }}>{managing ? C.done : C.manage}</T>
        </Pressable>
      </View>

      <View>
        {shown.length ? null : <T style={{ color: theme.textMuted, fontSize: 14, paddingVertical: 10 }}>{C.empty}</T>}
        {shown.map((c, i) => {
          const dragged = drag?.id === c.id;
          // The rows the dragged one has passed make room for it
          const shift = !drag || dragged ? 0
            : drag.from < i && i <= drag.to ? -rowHeight
              : drag.to <= i && i < drag.from ? rowHeight : 0;
          const amount = amountOf(c);
          const link = c.budget ? budgetLink(c.name, amount) : null;
          const open = budget?.id === c.id;
          return (
            <Animated.View
              key={c.id}
              style={[
                { borderTopWidth: i === 0 ? 0 : 1, borderTopColor: theme.divider, transform: [{ translateY: dragged ? dragY : shift }] },
                dragged ? {
                  zIndex: 5, borderTopWidth: 0, borderRadius: 12, backgroundColor: theme.card,
                  shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
                } : null,
              ]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: rowHeight }}>
                {managing ? (
                  <Handle
                    theme={theme} name={c.name} active={dragged}
                    onStart={() => dragStart(c.id)} onMove={dragMove} onEnd={dragEnd}
                    onStep={(step) => reorder(moved(shown.map((x) => x.id), c.id, step))}
                  />
                ) : null}
                <T style={{ fontSize: 20, minWidth: 26, textAlign: 'center' }}>{c.icon}</T>
                <View style={{ flex: 1 }}>
                  <T weight="medium" numberOfLines={1} style={{ fontSize: 15 }}>{c.name}</T>
                  {c.avg ? <T numberOfLines={1} style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{c.avg}</T> : null}
                </View>
                {managing ? (
                  c.custom ? (
                    <Pressable
                      accessibilityRole="button" accessibilityLabel={`${C.edit}: ${c.name}`} onPress={() => openSheet(c.id)} hitSlop={4}
                      style={({ pressed }) => ({ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
                      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={theme.textMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                      </Svg>
                    </Pressable>
                  ) : null
                ) : link ? (
                  // Small, light words: they say what the tap does (a bare arrow did not)
                  <Pressable
                    accessibilityRole="button" accessibilityLabel={link.label} accessibilityState={{ expanded: open }}
                    onPress={() => toggleBudget(c)} hitSlop={6}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 6, opacity: pressed ? 0.6 : 1 })}>
                    <T weight={link.set ? 'semibold' : 'medium'} style={{ fontSize: 13, color: link.set ? theme.goldText : theme.textMuted }}>{link.text}</T>
                    <Svg
                      width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={link.set ? theme.goldText : theme.textMuted}
                      strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ transform: [{ rotate: open ? '-90deg' : '0deg' }] }}>
                      <Polyline points="15 18 9 12 15 6" />
                    </Svg>
                  </Pressable>
                ) : null}
              </View>
              {open && budget ? (
                <View style={{ paddingStart: 36, paddingBottom: 12, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T style={{ flex: 1, color: theme.textMuted, fontSize: 13 }}>{C.budgetField}</T>
                    {/* Left to right whatever the screen's direction: the sign, then the box */}
                    <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <T ltr weight="bold" style={{ color: theme.textMuted, fontSize: 16 }}>₪</T>
                      <TextInput
                        accessibilityLabel={`${C.budgetField}: ${c.name}`} autoFocus selectTextOnFocus
                        value={budget.typed} onChangeText={(text) => setBudget({ ...budget, typed: typedBudget(text), error: '' })}
                        onSubmitEditing={() => saveBudget(c)} returnKeyType="done"
                        keyboardType="number-pad" inputMode="numeric" autoComplete="off" autoCorrect={false} maxLength={10}
                        style={{
                          width: 96, minHeight: 44, paddingVertical: 0, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1,
                          borderColor: theme.inputBorder, backgroundColor: theme.input,
                          fontFamily: font.medium, fontSize: 16, color: theme.text,
                          textAlign: 'center', writingDirection: 'ltr', fontVariant: ['tabular-nums'],
                        }}
                      />
                    </View>
                    {/* Nothing to save until the field holds something else than it started with */}
                    <Pressable
                      accessibilityRole="button" onPress={() => saveBudget(c)}
                      accessibilityState={{ disabled: budget.saving || budget.typed === budgetStart(amount) }}
                      disabled={budget.saving || budget.typed === budgetStart(amount)}
                      style={({ pressed }) => ({
                        minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: theme.button,
                        opacity: budget.saving || budget.typed === budgetStart(amount) ? 0.45 : pressed ? 0.7 : 1,
                      })}>
                      <T weight="semibold" style={{ fontSize: 14, color: theme.buttonText }}>{C.save}</T>
                    </Pressable>
                  </View>
                  {budget.error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{budget.error}</T> : null}
                </View>
              ) : null}
            </Animated.View>
          );
        })}
      </View>

      {managing ? (
        <>
          {/* The sign-up screens' dashed row; it adds to the tab shown */}
          <Pressable
            accessibilityRole="button" accessibilityLabel={C.newTitle} onPress={() => openSheet()}
            style={({ pressed }) => ({
              marginTop: 12, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
              borderWidth: 1, borderStyle: 'dashed', borderColor: theme.inputBorder, borderRadius: 12, opacity: pressed ? 0.6 : 1,
            })}>
            <T weight="semibold" style={{ color: theme.goldText, fontSize: 15 }}>{`＋ ${C.addTile}`}</T>
          </Pressable>
          <Pressable
            accessibilityRole="button" onPress={() => { tick(); restore(); }} hitSlop={6}
            style={({ pressed }) => ({ alignSelf: 'center', marginTop: 10, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
            <T style={{ color: theme.textMuted, fontSize: 13, textDecorationLine: 'underline' }}>{C.restore}</T>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/**
 * The six dots a category is dragged by. A screen reader moves it a place at
 * a time instead (the site keeps its arrows off screen for the same reason).
 */
function Handle({ theme, name, active, onStart, onMove, onEnd, onStep }: {
  theme: Theme; name: string; active: boolean;
  onStart: () => void; onMove: (dy: number) => void; onEnd: () => void; onStep: (step: -1 | 1) => void;
}) {
  // The responder is made once; it reaches the latest handlers through this
  const now = useRef({ onStart, onMove, onEnd });
  now.current = { onStart, onMove, onEnd };
  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => now.current.onStart(),
    onPanResponderMove: (_e, g) => now.current.onMove(g.dy),
    onPanResponderRelease: () => now.current.onEnd(),
    onPanResponderTerminate: () => now.current.onEnd(),
  })).current;
  return (
    <View
      {...responder.panHandlers}
      accessible accessibilityRole="adjustable" accessibilityLabel={`${C.drag}: ${name}`}
      accessibilityActions={[{ name: 'increment', label: C.up }, { name: 'decrement', label: C.down }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? -1 : 1)}
      style={{ width: 28, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill={active ? theme.goldText : theme.textMuted}>
        <Circle cx={9} cy={6} r={1.6} /><Circle cx={15} cy={6} r={1.6} />
        <Circle cx={9} cy={12} r={1.6} /><Circle cx={15} cy={12} r={1.6} />
        <Circle cx={9} cy={18} r={1.6} /><Circle cx={15} cy={18} r={1.6} />
      </Svg>
    </View>
  );
}
