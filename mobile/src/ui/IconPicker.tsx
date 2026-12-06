/**
 * An icon field (the site's `.emoji-input` with `icon-picker.js`): a touch
 * opens a grid of icons by topic instead of the keyboard; "אימוג׳י אחר
 * מהמקלדת" turns it into a field typed with the phone's own emoji keyboard.
 * Which icon a name suggests is `lib/icons.ts`.
 */
import { useEffect, useRef, type ComponentRef } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';

import { tick } from '../lib/haptics';
import { ICON_GROUPS, ICON_TEXT, typedIcon, type IconField } from '../lib/icons';
import { font, type Theme } from '../theme';
import { Sheet } from './overlays';
import { T } from './T';

/**
 * The square field beside a name. A touch calls `onOpen` (the screen shows
 * `IconSheet`, which covers the whole screen and so is drawn at its root);
 * `typing`: "another emoji" was chosen, and the field takes the keyboard.
 */
export function IconInput({ theme, field, typing, placeholder = '🎯', label = ICON_TEXT.field, onChange, onOpen, onTyped }: {
  theme: Theme; field: IconField; typing: boolean; placeholder?: string; label?: string;
  onChange: (next: IconField) => void; onOpen: () => void; onTyped: () => void;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    // After the sheet has gone: a keyboard asked for under it does not come up
    if (typing) setTimeout(() => input.current?.focus(), 350);
  }, [typing]);

  const box = {
    width: 52, height: 48, borderRadius: 12, borderWidth: 1, borderColor: theme.inputBorder,
    backgroundColor: theme.input, alignItems: 'center', justifyContent: 'center',
  } as const;
  return typing ? (
    <TextInput
      ref={input} accessibilityLabel={label} value={field.value}
      onChangeText={(text) => onChange({ value: typedIcon(text), by: 'hand' })}
      onBlur={onTyped}
      placeholder={placeholder} placeholderTextColor={theme.textMuted}
      style={[box, { fontFamily: font.regular, fontSize: 22, textAlign: 'center', color: theme.text }]}
    />
  ) : (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${label}: ${field.value || placeholder}`}
      onPress={() => { tick(); Keyboard.dismiss(); onOpen(); }}
      style={({ pressed }) => [box, { opacity: pressed ? 0.6 : 1 }]}>
      <T style={{ fontSize: 22, opacity: field.value ? 1 : 0.45 }}>{field.value || placeholder}</T>
    </Pressable>
  );
}

/** The grid of icons, in a sheet. `onOther`: the phone's own emoji keyboard instead. */
export function IconSheet({ theme, visible, onClose, onPick, onOther, onGone }: {
  theme: Theme; visible: boolean; onClose: () => void; onPick: (icon: string) => void; onOther: () => void;
  /** Once it has slid away (the screen of its own in `app/icon-pick.tsx` leaves then). */
  onGone?: () => void;
}) {
  return (
    <Sheet
      visible={visible} onClose={onClose} onGone={onGone} title={ICON_TEXT.title}
      footer={(
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Plain theme={theme} label={ICON_TEXT.other} onPress={onOther} />
          <Plain theme={theme} label={ICON_TEXT.cancel} onPress={onClose} />
        </View>
      )}>
      {ICON_GROUPS.map(([group, icons]) => (
        <View key={group} style={{ gap: 6 }}>
          <T weight="semibold" style={{ color: theme.textMuted, fontSize: 13 }}>{group}</T>
          {/* A topic's eight icons in one row, whatever the phone's width */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>
            {icons.map((icon) => (
              <Pressable
                key={icon} accessibilityRole="button" accessibilityLabel={`${group} ${icon}`}
                onPress={() => { tick(); onPick(icon); }}
                style={({ pressed }) => ({
                  width: '11.4%', aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: pressed ? theme.goldDim : theme.track,
                })}>
                <T style={{ fontSize: 21 }}>{icon}</T>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

function Plain({ theme, label, onPress }: { theme: Theme; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, minHeight: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center',
        backgroundColor: theme.track, opacity: pressed ? 0.6 : 1,
      })}>
      <T weight="semibold" style={{ fontSize: 15 }}>{label}</T>
    </Pressable>
  );
}
