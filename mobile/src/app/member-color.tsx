/**
 * "הצבע שלי" (the site's colour sheet in `settings.js`): each colour shows my
 * name tag in it; a colour another family member has is taken. Picking one
 * saves it (`PUT /api/family/member-color`) and closes.
 *
 * A screen of its own, see-through, over the settings: so it also covers the
 * bar at the bottom, which is drawn outside every screen. The colours came
 * with the settings screen's data (`screens.peek`).
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ApiError, failureText } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import { SETTINGS_PATH, SETTINGS_TEXT as S, type SettingsView } from '../lib/settings';
import { useTheme } from '../theme';
import { Sheet, useOverlays } from '../ui/overlays';
import { T } from '../ui/T';

export default function MemberColorScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { api } = useAuth();
  const overlays = useOverlays();
  const [color] = useState(() => screens.peek<SettingsView>(SETTINGS_PATH)?.color ?? null);
  const [visible, setVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  // Opened with no settings behind it: nothing to choose from
  useEffect(() => {
    if (!color) leave();
    // Once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!color) return null;

  const close = () => setVisible(false);
  const pick = async (idx: number) => {
    if (saving) return;
    tick();
    setSaving(true);
    try {
      await api.put('/api/family/member-color', { member_id: color.member, color: idx });
      // Every screen shows the name tags: all of them are asked again
      screens.invalidate();
      overlays.toast(S.colorSaved);
      close();
    } catch (e) {
      setSaving(false);
      overlays.toast(failureText(e instanceof ApiError ? e : null, S.colorFailed), { error: true });
    }
  };

  return (
    <Sheet
      visible={visible} onClose={close} onGone={leave} title={S.myColor} note={S.myColorHint}
      footer={(
        <Pressable
          accessibilityRole="button" onPress={close}
          style={({ pressed }) => ({
            minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
            backgroundColor: theme.track, opacity: pressed ? 0.6 : 1,
          })}>
          <T weight="semibold" style={{ fontSize: 16 }}>{S.close}</T>
        </Pressable>
      )}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {color.options.map((o) => {
          const tone = theme.owner[o.idx % theme.owner.length];
          return (
            <Pressable
              key={o.idx} accessibilityRole="radio" accessibilityState={{ checked: o.current, disabled: o.taken }}
              accessibilityLabel={[o.name, o.note].filter(Boolean).join(', ')}
              disabled={o.taken || o.current || saving} onPress={() => pick(o.idx)}
              style={({ pressed }) => ({
                width: '47%', flexGrow: 1, minHeight: 74, padding: 12, borderRadius: 14, gap: 6, alignItems: 'flex-start',
                borderWidth: o.current ? 2 : 1, borderColor: o.current ? tone.fg : theme.border,
                backgroundColor: theme.card, opacity: o.taken ? 0.45 : pressed ? 0.7 : 1,
              })}>
              <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: tone.bg }}>
                <T weight="semibold" style={{ color: tone.fg, fontSize: 14 }}>{o.name}</T>
              </View>
              {o.note ? <T style={{ color: theme.textMuted, fontSize: 12 }}>{o.note}</T> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
