/**
 * A new project (the site's `project_new.html` and `projects.js`): which kind
 * it is, its icon and name, a description, a budget or a goal, and whether it
 * is the family's or only mine. "יצירת הפרויקט" stays at the bottom of the
 * screen; after it, straight into the new project.
 *
 * `?icon=✈️&name=טיול`: from the ideas on the list, which fill the form.
 * The rules are in `lib/projects.ts`; the icon's suggestion by name in
 * `lib/icons.ts`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import { iconForName } from '../lib/icons';
import { NEW_TEXT, newForm, projectBody, projectError, PROJECTS_TEXT, type ProjectForm, type ProjectKind } from '../lib/projects';
import { formatAmountInput } from '../lib/tx';
import { font, useTheme, type Theme } from '../theme';
import { IconInput, IconSheet } from '../ui/IconPicker';
import { hebrewField } from '../ui/kit';
import { T } from '../ui/T';

export default function NewProjectScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { api } = useAuth();
  const asked = useLocalSearchParams<{ icon?: string; name?: string }>();
  const [form, setForm] = useState<ProjectForm>(() => newForm(asked));
  const [picking, setPicking] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/projects'));
  const set = (patch: Partial<ProjectForm>) => setForm((held) => ({ ...held, ...patch }));

  const create = async () => {
    if (saving) return;
    const stop = projectError(form);
    if (stop) {
      setError(stop);
      return;
    }
    tick();
    setError('');
    setSaving(true);
    try {
      const made = await api.post<{ id?: string }>('/api/projects', projectBody(form));
      screens.invalidate();
      if (made?.id) router.replace({ pathname: '/project/[id]', params: { id: made.id } });
      else leave();
    } catch (e) {
      setSaving(false);
      setError(failureText(e instanceof ApiError ? e : null, NEW_TEXT.failed));
    }
  };

  const field = [hebrewField, {
    fontFamily: font.regular, fontSize: 16, color: theme.text, backgroundColor: theme.input,
    borderWidth: 1, borderColor: theme.inputBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12,
  }];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: theme.heroBg, paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 18 }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={PROJECTS_TEXT.back} onPress={leave} hitSlop={6}
          style={({ pressed }) => ({
            width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
            backgroundColor: theme.heroTrack, opacity: pressed ? 0.6 : 1,
          })}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="9 18 15 12 9 6" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1, paddingTop: 4 }}>
          <T weight="bold" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 22 }}>{NEW_TEXT.title}</T>
          <T style={{ color: theme.heroTextMuted, fontSize: 14, marginTop: 2 }}>{NEW_TEXT.subtitle}</T>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16 }}>
          <View style={{ backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 18 }}>
            <View style={{ gap: 8 }}>
              <Label theme={theme} text={NEW_TEXT.kind} />
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
                {(['expense', 'savings'] as ProjectKind[]).map((kind) => (
                  <KindCard key={kind} theme={theme} kind={kind} on={form.kind === kind} onPress={() => { tick(); set({ kind }); }} />
                ))}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Label theme={theme} text={NEW_TEXT.iconAndName} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <IconInput
                  theme={theme} field={form.icon} typing={typing}
                  onChange={(icon) => set({ icon })} onOpen={() => setPicking(true)} onTyped={() => setTyping(false)}
                />
                <TextInput
                  accessibilityLabel={NEW_TEXT.iconAndName} value={form.name} maxLength={50}
                  onChangeText={(name) => { setError(''); setForm((held) => ({ ...held, name, icon: iconForName(held.icon, name) })); }}
                  placeholder={NEW_TEXT.namePlaceholder[form.kind]} placeholderTextColor={theme.textMuted}
                  returnKeyType="next" style={[...field, { flex: 1 }]}
                />
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Label theme={theme} text={NEW_TEXT.description} />
              <TextInput
                accessibilityLabel={NEW_TEXT.description} value={form.description} maxLength={200} multiline
                onChangeText={(description) => set({ description })}
                placeholder={NEW_TEXT.descriptionPlaceholder} placeholderTextColor={theme.textMuted}
                style={[...field, { minHeight: 64, textAlignVertical: 'top' }]}
              />
            </View>

            <View style={{ gap: 8 }}>
              <Label theme={theme} text={NEW_TEXT.budget[form.kind]} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  accessibilityLabel={NEW_TEXT.budget[form.kind]} value={form.budget} keyboardType="number-pad"
                  onChangeText={(text) => set({ budget: formatAmountInput(text.replace(/\./g, '')) })}
                  placeholder="0" placeholderTextColor={theme.textMuted}
                  style={[...field, { flex: 1, writingDirection: 'ltr', textAlign: 'right', fontVariant: ['tabular-nums'] }]}
                />
                <T weight="semibold" style={{ color: theme.textMuted, fontSize: 18 }}>₪</T>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Label theme={theme} text={NEW_TEXT.ownership} />
              <View style={{ flexDirection: 'row', backgroundColor: theme.track, borderRadius: 14, padding: 4, gap: 4 }}>
                {([[false, NEW_TEXT.shared], [true, NEW_TEXT.personal]] as [boolean, string][]).map(([personal, label]) => (
                  <Pressable
                    key={label} accessibilityRole="button" accessibilityState={{ selected: form.personal === personal }}
                    onPress={() => { tick(); set({ personal }); }}
                    style={{
                      flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
                      backgroundColor: form.personal === personal ? theme.card : 'transparent',
                    }}>
                    <T center weight={form.personal === personal ? 'semibold' : 'regular'} style={{ fontSize: 14 }}>{label}</T>
                  </Pressable>
                ))}
              </View>
              <T style={{ color: theme.textMuted, fontSize: 13 }}>{NEW_TEXT.ownershipHint}</T>
            </View>
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.bg }}>
          {error ? <T center accessibilityRole="alert" style={{ color: theme.expense, fontSize: 14, marginBottom: 8 }}>{error}</T> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              accessibilityRole="button" disabled={saving} onPress={create}
              style={({ pressed }) => ({
                flex: 1, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                backgroundColor: theme.button, opacity: saving ? 0.6 : pressed ? 0.8 : 1,
              })}>
              <T weight="bold" style={{ color: theme.buttonText, fontSize: 16 }}>{saving ? NEW_TEXT.creating : NEW_TEXT.create}</T>
            </Pressable>
            <Pressable
              accessibilityRole="button" onPress={leave}
              style={({ pressed }) => ({
                minWidth: 96, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                backgroundColor: theme.track, opacity: pressed ? 0.6 : 1,
              })}>
              <T weight="semibold" style={{ fontSize: 16 }}>{NEW_TEXT.cancel}</T>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <IconSheet
        theme={theme} visible={picking} onClose={() => setPicking(false)}
        onPick={(icon) => { set({ icon: { value: icon, by: 'hand' } }); setPicking(false); }}
        onOther={() => { setPicking(false); setTyping(true); }}
      />
    </View>
  );
}

function Label({ theme, text }: { theme: Theme; text: string }) {
  return <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{text}</T>;
}

function KindCard({ theme, kind, on, onPress }: { theme: Theme; kind: ProjectKind; on: boolean; onPress: () => void }) {
  const words = NEW_TEXT.kinds[kind];
  return (
    <Pressable
      accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${words.name}. ${words.text} ${words.rule}`}
      onPress={onPress}
      style={{
        flex: 1, gap: 4, padding: 12, borderRadius: 16, borderWidth: 1.5,
        borderColor: on ? theme.gold : theme.border, backgroundColor: on ? theme.goldDim : theme.card,
      }}>
      <T style={{ fontSize: 22 }}>{words.icon}</T>
      <T weight="bold" style={{ fontSize: 15 }}>{words.name}</T>
      <T style={{ color: theme.textMuted, fontSize: 12, lineHeight: 17 }}>{words.text}</T>
      <T weight="semibold" style={{ color: theme.goldText, fontSize: 11, marginTop: 2 }}>{words.rule}</T>
    </Pressable>
  );
}
