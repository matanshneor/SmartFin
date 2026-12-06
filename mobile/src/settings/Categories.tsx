/**
 * The settings' categories (the site's group in `settings_view.html`, with
 * `settings.js` and `core.js`): one tab for each of expenses, income and
 * savings. Each row shows its average a month and, for an expense, a link to
 * its budget (the budgets sheet, opened on it).
 *
 * "ניהול" turns the list into the managing one: ▲▼ move a category a place
 * (saved at once), a category the family made can be renamed, and the
 * family's manager may delete one (the server asks where its transactions go,
 * the same question as a project's). Under the list: adding a category to
 * the tab shown, and restoring the default categories (only what is missing,
 * named in the question).
 *
 * Every change asks again for everything held (`screens.invalidate`): the
 * add window's lists carry the categories and their order.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Svg, { Path, Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import {
  CAT_TYPES, CATEGORY_TEXT as C, deletedToast, moved, ordered, restoredToast, restoreMessage,
  type CatLists, type CatType, type CatView,
} from '../lib/categories';
import { tick } from '../lib/haptics';
import { askIcon } from '../lib/iconPick';
import { iconForName, type IconField } from '../lib/icons';
import { deletionMessage, deletionTitle, type CategoryUsage } from '../lib/projectEdit';
import { font, type Theme } from '../theme';
import { IconInput } from '../ui/IconPicker';
import { hebrewField } from '../ui/kit';
import { useOverlays } from '../ui/overlays';
import { T } from '../ui/T';

type Editing = { id: string; icon: IconField; name: string; error: string; saving: boolean };
type Typing = 'new' | 'edit' | null;
const NEW_ICON: IconField = { value: '🏷', by: null };

export function Categories({ theme, cats, manager, onChanged }: {
  theme: Theme; cats: CatLists; manager: boolean;
  /** Something was saved: the settings are asked again. */
  onChanged: () => void;
}) {
  const router = useRouter();
  const { api } = useAuth();
  const overlays = useOverlays();
  const [tab, setTab] = useState<CatType>('expense');
  const [managing, setManaging] = useState(false);
  const [order, setOrder] = useState<Partial<Record<CatType, string[]>>>({});
  const [newCat, setNewCat] = useState({ icon: NEW_ICON, name: '' });
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [typing, setTyping] = useState<Typing>(null);
  const busy = useRef(false);

  // What the server sent is the order again once it arrives
  useEffect(() => setOrder({}), [cats]);

  const shown = ordered(cats[tab] ?? [], order[tab]);
  const saved = () => {
    screens.invalidate();
    onChanged();
  };
  const fail = (e: unknown, fallback: string) => overlays.toast(failureText(e instanceof ApiError ? e : null, fallback), { error: true });

  const pickIcon = async (target: Exclude<Typing, null>) => {
    const answer = await askIcon(() => router.push('/icon-pick'));
    if (!answer) return;
    if (answer === 'other') {
      setTyping(target);
      return;
    }
    const field: IconField = { value: answer.icon, by: 'hand' };
    if (target === 'new') setNewCat((held) => ({ ...held, icon: field }));
    else setEditing((held) => (held ? { ...held, icon: field } : held));
  };

  const switchTab = (next: CatType) => {
    tick();
    setTab(next);
    setEditing(null);
    setAddError('');
  };

  const add = async () => {
    const name = newCat.name.trim();
    if (!name) {
      setAddError(C.needName);
      return;
    }
    if (adding) return;
    tick();
    setAdding(true);
    setAddError('');
    try {
      await api.post('/api/categories', { name, icon: newCat.icon.value.trim() || '🏷', type: tab });
      setNewCat({ icon: NEW_ICON, name: '' });
      saved();
    } catch (e) {
      setAddError(failureText(e instanceof ApiError ? e : null, C.addFailed));
    } finally {
      setAdding(false);
    }
  };

  const saveEdit = async () => {
    if (!editing || editing.saving) return;
    const name = editing.name.trim();
    if (!name) {
      setEditing({ ...editing, error: C.needName });
      return;
    }
    tick();
    setEditing({ ...editing, saving: true, error: '' });
    try {
      await api.put(`/api/categories/${encodeURIComponent(editing.id)}`, { name, icon: editing.icon.value.trim() || '📦' });
      setEditing(null);
      overlays.toast(C.updated);
      saved();
    } catch (e) {
      setEditing((held) => (held ? { ...held, saving: false, error: failureText(e instanceof ApiError ? e : null, C.updateFailed) } : held));
    }
  };

  const move = async (c: CatView, step: -1 | 1) => {
    const was = shown.map((x) => x.id);
    const next = moved(was, c.id, step);
    if (!next) return;
    tick();
    setOrder((held) => ({ ...held, [tab]: next }));
    try {
      await api.put('/api/categories/reorder', { type: tab, order: next });
      // The order also decides the order in the add window
      screens.invalidate();
    } catch (e) {
      setOrder((held) => ({ ...held, [tab]: was }));
      fail(e, C.orderFailed);
    }
  };

  const remove = async (c: CatView) => {
    // A second touch while the first one is still asking is dropped
    if (busy.current) return;
    busy.current = true;
    try {
      const base = `/api/categories/${encodeURIComponent(c.id)}`;
      const usage = await api.get<CategoryUsage>(`${base}/usage`);
      if (usage.blocked) {
        overlays.toast(usage.blocked, { error: true });
        return;
      }
      let target: string | null = null;
      if (usage.count) {
        target = await overlays.choose({
          title: deletionTitle(c.name), message: deletionMessage(usage.count),
          choices: usage.alternatives.map((a) => ({ key: a.id, label: `${a.icon} ${a.name}` })),
        });
        if (!target) return;
      } else if (!(await overlays.confirm({ title: deletionTitle(c.name), message: deletionMessage(0), yes: C.remove, danger: true }))) {
        return;
      }
      await api.delete(target ? `${base}?move_to=${encodeURIComponent(target)}` : base);
      const dest = target ? usage.alternatives.find((a) => a.id === target)?.name ?? null : null;
      overlays.toast(deletedToast(usage.count, dest));
      saved();
    } catch (e) {
      fail(e, C.deleteFailed);
    } finally {
      busy.current = false;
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
      saved();
    } catch (e) {
      fail(e, C.restoreFailed);
    } finally {
      busy.current = false;
    }
  };

  const field = [hebrewField, {
    fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
    borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
  }];

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View accessibilityRole="tablist" accessibilityLabel={C.tabs} style={{ flex: 1, flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11, backgroundColor: theme.field }}>
          {CAT_TYPES.map((t) => (
            <Pressable
              key={t.key} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} onPress={() => switchTab(t.key)}
              style={{ flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t.key ? theme.card : 'transparent' }}>
              <T weight={tab === t.key ? 'semibold' : 'regular'} style={{ fontSize: 14, color: tab === t.key ? theme.goldText : theme.textSoft }}>{t.label}</T>
            </Pressable>
          ))}
        </View>
        <Small
          theme={theme} label={managing ? C.done : C.manage} primary={managing}
          onPress={() => { tick(); setManaging((m) => !m); setEditing(null); setTyping(null); setAddError(''); }}
        />
      </View>

      <View style={{ gap: 6 }}>
        {shown.length ? null : <T style={{ color: theme.textMuted, fontSize: 14 }}>{C.empty}</T>}
        {shown.map((c, i) => (editing?.id === c.id ? (
          <View key={c.id} style={{ gap: 8, padding: 10, borderRadius: 12, backgroundColor: theme.track }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconInput
                theme={theme} field={editing.icon} typing={typing === 'edit'} placeholder="📦"
                onChange={(icon) => setEditing({ ...editing, icon })} onOpen={() => pickIcon('edit')} onTyped={() => setTyping(null)}
              />
              <TextInput
                accessibilityLabel={C.name} value={editing.name} maxLength={30} autoFocus
                onChangeText={(name) => setEditing({ ...editing, name, error: '' })}
                onSubmitEditing={saveEdit} returnKeyType="done"
                style={[...field, { flex: 1 }]}
              />
            </View>
            {editing.error ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{editing.error}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Small theme={theme} label={C.save} primary disabled={editing.saving} onPress={saveEdit} />
              <Small theme={theme} label={C.cancel} onPress={() => { setEditing(null); setTyping(null); }} />
            </View>
          </View>
        ) : (
          <Row
            key={c.id} theme={theme} cat={c} managing={managing} canDelete={manager && c.custom}
            first={i === 0} last={i === shown.length - 1}
            onBudget={() => { tick(); router.push({ pathname: '/budgets', params: { cat: c.id } }); }}
            onUp={() => move(c, -1)} onDown={() => move(c, 1)}
            onEdit={() => { tick(); setTyping(null); setEditing({ id: c.id, icon: { value: c.icon, by: null }, name: c.name, error: '', saving: false }); }}
            onDelete={() => remove(c)}
          />
        )))}
      </View>

      {managing ? (
        <>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconInput
                theme={theme} field={newCat.icon} typing={typing === 'new'} placeholder="🏷"
                onChange={(icon) => setNewCat({ ...newCat, icon })} onOpen={() => pickIcon('new')} onTyped={() => setTyping(null)}
              />
              <TextInput
                accessibilityLabel={C.newName} value={newCat.name} maxLength={30}
                onChangeText={(name) => { setAddError(''); setNewCat((held) => ({ name, icon: iconForName(held.icon, name) })); }}
                onSubmitEditing={add} returnKeyType="done"
                placeholder={C.newName} placeholderTextColor={theme.textMuted}
                style={[...field, { flex: 1 }]}
              />
              <Small theme={theme} label={C.add} primary disabled={adding} onPress={add} />
            </View>
            {addError ? <T accessibilityRole="alert" style={{ color: theme.expense, fontSize: 13 }}>{addError}</T> : null}
          </View>
          <View style={{ height: 1, backgroundColor: theme.divider }} />
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Small theme={theme} label={C.restore} onPress={restore} />
            <T center style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>{C.restoreHint}</T>
          </View>
        </>
      ) : null}
    </View>
  );
}

function Row({ theme, cat, managing, canDelete, first, last, onBudget, onUp, onDown, onEdit, onDelete }: {
  theme: Theme; cat: CatView; managing: boolean; canDelete: boolean; first: boolean; last: boolean;
  onBudget: () => void; onUp: () => void; onDown: () => void; onEdit: () => void; onDelete: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 10, borderRadius: 12, backgroundColor: theme.track }}>
      <T style={{ fontSize: 20 }}>{cat.icon}</T>
      <View style={{ flex: 1, paddingVertical: 6 }}>
        <T numberOfLines={1} style={{ fontSize: 15 }}>{cat.name}</T>
        {cat.avg ? <T style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{cat.avg}</T> : null}
      </View>
      {managing ? (
        <>
          {cat.custom ? (
            <IconButton theme={theme} label={`${C.edit}: ${cat.name}`} onPress={onEdit}>
              <Path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
            </IconButton>
          ) : null}
          {canDelete ? (
            <Pressable
              accessibilityRole="button" accessibilityLabel={`${C.remove}: ${cat.name}`} onPress={onDelete} hitSlop={4}
              style={({ pressed }) => ({ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
              <T weight="semibold" style={{ color: theme.expense, fontSize: 16 }}>✕</T>
            </Pressable>
          ) : null}
          <View>
            <IconButton theme={theme} label={`${C.up}: ${cat.name}`} disabled={first} onPress={onUp} small>
              <Polyline points="18 15 12 9 6 15" />
            </IconButton>
            <IconButton theme={theme} label={`${C.down}: ${cat.name}`} disabled={last} onPress={onDown} small>
              <Polyline points="6 9 12 15 18 9" />
            </IconButton>
          </View>
        </>
      ) : cat.budget ? (
        <Pressable
          accessibilityRole="link" accessibilityLabel={cat.budget.label} onPress={onBudget} hitSlop={6}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
          <T weight="semibold" style={{ fontSize: 13, color: cat.budget.set ? theme.goldText : theme.textMuted }}>{cat.budget.text}</T>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={cat.budget.set ? theme.goldText : theme.textMuted} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="15 18 9 12 15 6" />
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}

function IconButton({ theme, label, disabled, small, onPress, children }: {
  theme: Theme; label: string; disabled?: boolean; small?: boolean; onPress: () => void; children: ReactNode;
}) {
  const size = small ? 24 : 34;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={small ? 2 : 4}
      style={({ pressed }) => ({ width: 34, height: size, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.25 : pressed ? 0.5 : 1 })}>
      <Svg width={small ? 16 : 17} height={small ? 16 : 17} viewBox="0 0 24 24" fill="none" stroke={theme.textSoft} strokeWidth={small ? 2.5 : 2} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </Svg>
    </Pressable>
  );
}

function Small({ theme, label, primary, disabled, onPress }: {
  theme: Theme; label: string; primary?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 42, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? theme.button : theme.card, borderWidth: primary ? 0 : 1, borderColor: theme.border,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 14, color: primary ? theme.buttonText : theme.text }}>{label}</T>
    </Pressable>
  );
}
