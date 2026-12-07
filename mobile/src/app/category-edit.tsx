/**
 * A category's sheet (the site's `#catSheet`; Matan, 7.12): a new category, or
 * the name and icon of an existing one, in the sign-up screens' sheet: a name
 * and a grid of icons. The settings' pencil opens it on a category
 * (`?type=expense&id=…`) and "＋ קטגוריה חדשה" opens it empty (`?type=…`).
 * Deleting is a quiet red line inside it, for the family's manager.
 *
 * A screen of its own, see-through, over the settings: so it also covers the
 * bar at the bottom, which is drawn outside every screen. The rules are in
 * `lib/categories.ts`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import {
  CATEGORY_TEXT as C, deletedToast, iconWhileTyping, NO_ICON, sheetCanSave, sheetIcons, type CatType, type CatView,
} from '../lib/categories';
import { done, refused, removed, tick } from '../lib/haptics';
import { deletionMessage, deletionTitle, type CategoryUsage } from '../lib/projectEdit';
import { SETTINGS_PATH, type SettingsView } from '../lib/settings';
import { font, useTheme } from '../theme';
import { hebrewField } from '../ui/kit';
import { Sheet, useOverlays } from '../ui/overlays';
import { T } from '../ui/T';

const TYPES: CatType[] = ['expense', 'income', 'savings'];
/** Eight icons a row, as the site's grid; three rows in view, the rest scroll. */
const PER_ROW = 8;
const GRID_HEIGHT = 132;

export default function CategoryEditScreen() {
  const theme = useTheme();
  const router = useRouter();
  const overlays = useOverlays();
  const { api } = useAuth();
  const asked = useLocalSearchParams<{ type?: string; id?: string }>();
  const type = TYPES.includes(asked.type as CatType) ? (asked.type as CatType) : 'expense';

  // What the settings hold: the category as it is when the sheet opens. It
  // stays so, whatever a refresh behind the sheet brings
  const view = screens.peek<SettingsView>(SETTINGS_PATH);
  const [cat] = useState<CatView | null>(() => view?.categories[type]?.find((c) => c.id === asked.id) ?? null);
  const manager = Boolean(view?.family.manager);

  const [name, setName] = useState(cat?.name ?? '');
  const [icon, setIcon] = useState(cat ? cat.icon || '📦' : NO_ICON);
  // An existing icon is a choice already made
  const [byHand, setByHand] = useState(Boolean(cat));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [visible, setVisible] = useState(true);
  const toast = useRef('');
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const grid = useRef<ComponentRef<typeof ScrollView>>(null);
  const [gridWidth, setGridWidth] = useState(0);

  const icons = useMemo(() => sheetIcons(cat?.icon ?? ''), [cat]);
  const cell = gridWidth ? Math.floor((gridWidth - (PER_ROW - 1) * 6) / PER_ROW) : 0;
  const canSave = sheetCanSave({ name, icon }, cat ? { name: cat.name, icon: cat.icon } : null);

  // A new one starts with the keyboard; editing may be only about the icon
  useEffect(() => {
    if (cat) return;
    const timer = setTimeout(() => field.current?.focus(), 450);
    return () => clearTimeout(timer);
  }, [cat]);

  /** The chosen icon in view: a suggestion may be far down the grid. */
  const reveal = (which: string) => {
    if (!cell) return;
    const row = Math.floor(Math.max(0, icons.indexOf(which)) / PER_ROW);
    grid.current?.scrollTo({ y: Math.max(0, row * (cell + 6) - 4), animated: false });
  };
  // Once the grid knows its width
  useEffect(() => reveal(icon), [cell]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    Keyboard.dismiss();
    setVisible(false);
  };
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/settings');
    if (toast.current) overlays.toast(toast.current);
  };

  const typed = (text: string) => {
    setName(text);
    setError('');
    if (byHand) return;
    const suggested = iconWhileTyping(text);
    setIcon(suggested);
    reveal(suggested);
  };

  const save = async () => {
    if (saving) return;
    const clean = name.trim();
    if (!clean) { setError(C.needName); return; }
    if (!canSave) return;
    tick();
    setSaving(true);
    setError('');
    try {
      if (cat) await api.put(`/api/categories/${encodeURIComponent(cat.id)}`, { name: clean, icon });
      else await api.post('/api/categories', { name: clean, icon, type });
      done();
      toast.current = cat ? C.updated : C.added;
      // The add window's lists carry the categories too
      screens.invalidate();
      close();
    } catch (e) {
      // A session that ended moves to the sign-in screen by itself
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      refused();
      setError(failureText(e instanceof ApiError ? e : null, cat ? C.updateFailed : C.addFailed));
      setSaving(false);
    }
  };

  /**
   * Deleting: the sheet goes, then the server is asked where the category's
   * transactions go (the same question as a project's category).
   */
  const remove = async () => {
    if (!cat || saving) return;
    tick();
    close();
    try {
      const base = `/api/categories/${encodeURIComponent(cat.id)}`;
      const usage = await api.get<CategoryUsage>(`${base}/usage`);
      if (usage.blocked) {
        overlays.toast(usage.blocked, { error: true });
        return;
      }
      let target: string | null = null;
      if (usage.count) {
        target = await overlays.choose({
          title: deletionTitle(cat.name), message: deletionMessage(usage.count),
          choices: usage.alternatives.map((a) => ({ key: a.id, label: `${a.icon} ${a.name}` })),
        });
        if (!target) return;
      } else if (!(await overlays.confirm({ title: deletionTitle(cat.name), message: deletionMessage(0), yes: C.remove, danger: true }))) {
        return;
      }
      await api.delete(target ? `${base}?move_to=${encodeURIComponent(target)}` : base);
      removed();
      const dest = target ? usage.alternatives.find((a) => a.id === target)?.name ?? null : null;
      screens.invalidate();
      overlays.toast(deletedToast(usage.count, dest));
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      refused();
      overlays.toast(failureText(e instanceof ApiError ? e : null, C.deleteFailed), { error: true });
    }
  };

  return (
    <Sheet
      visible={visible} onClose={close} onGone={leave}
      // With the keyboard up, a touch outside puts it away; the sheet and what was typed stay
      onOutside={() => (Keyboard.isVisible() ? Keyboard.dismiss() : close())}
      title={cat ? C.editTitle : C.newTitle}
      footer={
        <View style={{ gap: 8 }}>
          {error ? (
            <T accessibilityRole="alert" accessibilityLiveRegion="assertive" weight="medium" center style={{ color: theme.expense, fontSize: 14 }}>
              {error}
            </T>
          ) : null}
          <Pressable
            accessibilityRole="button" accessibilityState={{ disabled: !canSave || saving, busy: saving }}
            disabled={!canSave || saving} onPress={save}
            style={({ pressed }) => ({
              minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10,
              backgroundColor: canSave ? theme.submit : theme.switchOff,
              opacity: saving ? 0.6 : !canSave ? 0.55 : pressed ? 0.85 : 1,
            })}>
            {saving ? <ActivityIndicator color={theme.submitText} /> : null}
            <T weight="bold" style={{ color: theme.submitText, fontSize: 16, letterSpacing: 0.3 }}>{cat ? C.save : C.add}</T>
          </Pressable>
          {/* Deleting is rare and final: a quiet line, not a button in view */}
          {cat && cat.custom && manager ? (
            <Pressable
              accessibilityRole="button" onPress={remove} hitSlop={6}
              style={({ pressed }) => ({ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 10, opacity: pressed ? 0.6 : 1 })}>
              <T style={{ color: theme.expense, fontSize: 14 }}>{C.remove}</T>
            </Pressable>
          ) : null}
        </View>
      }>
      <View style={{ gap: 6 }}>
        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{C.name}</T>
        <TextInput
          ref={field} accessibilityLabel={C.name} value={name} maxLength={30} autoComplete="off"
          onChangeText={typed} onSubmitEditing={save} returnKeyType="done"
          style={[hebrewField, {
            fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
            borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
          }]}
        />
      </View>
      <View style={{ gap: 6 }}>
        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 13 }}>{C.icon}</T>
        <ScrollView
          ref={grid} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ height: GRID_HEIGHT }}
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          <View accessibilityRole="radiogroup" accessibilityLabel={C.icon} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {cell ? icons.map((one) => (
              <Pressable
                key={one} accessibilityRole="radio" accessibilityLabel={one} accessibilityState={{ checked: one === icon }}
                onPress={() => { tick(); setByHand(true); setIcon(one); }}
                style={{
                  width: cell, height: cell, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                  borderWidth: 2, borderColor: one === icon ? theme.gold : 'transparent',
                  backgroundColor: one === icon ? theme.goldDim : theme.track,
                }}>
                <T style={{ fontSize: 20 }}>{one}</T>
              </Pressable>
            )) : null}
          </View>
        </ScrollView>
      </View>
    </Sheet>
  );
}
