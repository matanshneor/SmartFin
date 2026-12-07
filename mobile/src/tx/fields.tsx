/**
 * The pieces the transaction window is built from, each drawn as the site
 * draws it (`#modalOverlay` in `frontend/static/css/style.css`).
 */
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Animated, Easing, Image, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent, type TextInputProps,
} from 'react-native';
import Svg, { Line, Path, Polyline, Rect } from 'react-native-svg';

import { type Category, type Kind } from '../lib/tx';
import { font, type Theme } from '../theme';
import { SwitchMark, useReducedMotion } from '../ui/kit';
import { T } from '../ui/T';

export function kindColor(theme: Theme, kind: Kind) {
  return kind === 'income' ? theme.income : kind === 'expense' ? theme.expense : theme.goldText;
}

const pill = { shadowColor: '#1F1808', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 } as const;

/**
 * One of a few, side by side: the chosen one is a light pill on a grey track.
 * `sub` is a second, smaller line under an option's name.
 */
export function Segments<K extends string>({
  theme, label, options, value, onChange, activeColor, tall,
}: {
  theme: Theme;
  /** What is being chosen, for a screen reader. */
  label: string;
  options: { key: K; label: string; sub?: string; icon?: ReactNode; wide?: boolean }[];
  value: K | null;
  onChange: (key: K) => void;
  activeColor?: string;
  tall?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup" accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, padding: 3, borderRadius: 11, backgroundColor: theme.field }}>
      {options.map((option) => {
        const on = option.key === value;
        const color = on ? activeColor ?? theme.goldText : theme.textSoft;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={option.sub ? `${option.label}, ${option.sub}` : option.label}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              {
                // A large family: three to a row, and the rest drop to the next
                flexGrow: option.wide ? 1.15 : 1, flexShrink: 1, flexBasis: options.length > 4 ? '30%' : 0,
                minHeight: tall ? 44 : 38, borderRadius: 8, paddingHorizontal: 4,
                alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.card : 'transparent',
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
              on ? pill : null,
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {option.icon}
              <T weight={on ? 'bold' : 'medium'} numberOfLines={1} style={{ color, fontSize: 14 }}>{option.label}</T>
            </View>
            {option.sub ? <T ltr weight="medium" style={{ color, fontSize: 12, opacity: 0.75 }}>{option.sub}</T> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The amount: large, in the middle, in the type's colour, with a line under it. */
export function AmountField({
  theme, kind, value, focused, tag, ref, ...input
}: {
  theme: Theme;
  kind: Kind;
  value: string;
  focused: boolean;
  /** A word beside the name: "מהקבלה" on an amount a scan filled in. */
  tag?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
} & Pick<TextInputProps, 'onChangeText' | 'onFocus' | 'onBlur' | 'editable'>) {
  const color = kindColor(theme, kind);
  // A field does not grow with what is typed in it, so the same digits are
  // drawn unseen and the field takes their width
  const [width, setWidth] = useState(0);
  const digits = { fontSize: 36, letterSpacing: -0.7, fontVariant: ['tabular-nums'] } as const;
  return (
    <View style={{ alignItems: 'center' }}>
      {/* No "סכום" heading (Matan, 7.12): the large number under the type says it */}
      {tag ? (
        <View style={{ paddingHorizontal: 8, paddingVertical: 1, borderRadius: 999, backgroundColor: theme.goldDim }}>
          <T weight="bold" style={{ color: theme.goldText, fontSize: 11 }}>{tag}</T>
        </View>
      ) : null}
      {/* Left to right whatever the screen's direction: the sign, then the number */}
      <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, alignSelf: 'stretch' }}>
        <T
          ltr weight="bold" numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no"
          onLayout={(e) => setWidth(Math.ceil(e.nativeEvent.layout.width))}
          style={[digits, { position: 'absolute', opacity: 0 }]}>
          {value || '0'}
        </T>
        <T ltr weight="semibold" style={{ color, fontSize: 20 }}>₪</T>
        <TextInput
          ref={ref}
          {...input}
          value={value}
          accessibilityLabel={tag ? `סכום, ${tag}` : 'סכום'}
          placeholder="0"
          placeholderTextColor={theme.textMuted}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
          autoCorrect={false}
          maxLength={14}
          selectTextOnFocus={false}
          style={[digits, {
            fontFamily: font.bold, color, padding: 0, width: Math.max(24, width + 6),
            textAlign: 'left', writingDirection: 'ltr',
          }]}
        />
      </View>
      <View style={{ width: 110, height: 2, borderRadius: 1, marginTop: 2, backgroundColor: tag ? theme.gold : color, opacity: tag ? 1 : focused ? 0.7 : 0.3 }} />
    </View>
  );
}

/**
 * The project, above the categories (the site's `.project-pick`; Matan, 7.12):
 * words on a hairline, a gold line under the chosen one. No boxes: the grid
 * right under it is all boxes. A long list scrolls sideways.
 */
export function ProjectPick({
  theme, options, value, onChange,
}: {
  theme: Theme;
  options: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: theme.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginEnd: 14 }}>
        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>פרויקט</T>
        {/* Clearly a divider: on a faint hairline "פרויקט" read as one more project in the row */}
        <View style={{ width: 2, height: 20, backgroundColor: theme.text, opacity: 0.22 }} />
      </View>
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        accessibilityRole="radiogroup" accessibilityLabel="פרויקט"
        style={{ flex: 1, marginBottom: -1 }} contentContainerStyle={{ gap: 20 }}>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Pressable
              key={o.key} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }}
              onPress={() => onChange(o.key)} hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={{
                minHeight: 44, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center',
                borderBottomWidth: 2, borderBottomColor: on ? theme.gold : 'transparent',
              }}>
              {/* The bold width is reserved, so the row doesn't jump when the choice moves */}
              <T weight="bold" numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 16, opacity: 0 }}>
                {o.label}
              </T>
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
                <T weight={on ? 'bold' : 'regular'} numberOfLines={1} style={{ fontSize: 16, color: on ? theme.text : theme.textMuted }}>
                  {o.label}
                </T>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** A gold line around what a scan filled in, until it is changed by hand. It takes its room whether it shows or not. */
export function ReceiptRing({ theme, on, children }: { theme: Theme; on: boolean; children: ReactNode }) {
  return (
    <View style={{ borderWidth: 2, borderColor: on ? theme.gold : 'transparent', borderRadius: 11, marginHorizontal: -6, paddingHorizontal: 4 }}>
      {children}
    </View>
  );
}

/** The photo being read: dimmed, in a frame, with a line going down and up it (the site's `.scanner-frame`). */
export function ScanFrame({ theme, photo, label }: { theme: Theme; photo: string; label: string }) {
  const reduced = useReducedMotion();
  const at = useRef(new Animated.Value(reduced ? 0.5 : 0)).current;
  useEffect(() => {
    if (reduced) {
      at.setValue(0.5);
      return;
    }
    const step = (toValue: number) => Animated.timing(at, { toValue, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [at, reduced]);
  const corner = { position: 'absolute', width: 16, height: 16, borderColor: theme.gold } as const;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ width: 150, height: 100, borderRadius: 11, backgroundColor: theme.goldDim, overflow: 'hidden' }}>
        {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={{ position: 'absolute', width: 150, height: 100, opacity: 0.55 }} /> : null}
        <Animated.View
          style={{
            position: 'absolute', top: 0, start: 8, end: 8, height: 2, backgroundColor: theme.gold,
            transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [10, 88] }) }],
          }}
        />
        <View style={[corner, { top: 6, start: 6, borderTopWidth: 2, borderStartWidth: 2, borderTopStartRadius: 6 }]} />
        <View style={[corner, { top: 6, end: 6, borderTopWidth: 2, borderEndWidth: 2, borderTopEndRadius: 6 }]} />
        <View style={[corner, { bottom: 6, start: 6, borderBottomWidth: 2, borderStartWidth: 2, borderBottomStartRadius: 6 }]} />
        <View style={[corner, { bottom: 6, end: 6, borderBottomWidth: 2, borderEndWidth: 2, borderBottomEndRadius: 6 }]} />
      </View>
      <T weight="medium" style={{ color: theme.goldText, fontSize: 13 }}>{label}</T>
    </View>
  );
}

/** Four to a row, each with its sign and full name. */
export function CategoryGrid({
  theme, cats, value, onChange,
}: { theme: Theme; cats: Category[]; value: string; onChange: (id: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="בחירת קטגוריה" style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}>
      {cats.map((cat) => {
        const on = cat.id === value;
        return (
          <View key={cat.id} style={{ width: '25%', padding: 4 }}>
            <Pressable
              accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={cat.name}
              onPress={() => onChange(cat.id)}
              style={({ pressed }) => ({
                // As tall as the tallest in its row, so a two-line name does not leave its neighbours short
                flexGrow: 1, minHeight: 76, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 3, gap: 4,
                alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                backgroundColor: on ? theme.goldDim : theme.card, borderColor: on ? theme.gold : theme.border,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              })}>
              <T style={{ fontSize: 24, lineHeight: 30 }}>{cat.icon}</T>
              <T weight={on ? 'bold' : 'medium'} center style={{ fontSize: 12, lineHeight: 15, color: on ? theme.goldText : theme.textSoft }}>
                {cat.name}
              </T>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** The details: one block, a row per detail, a thin line between them. */
export function Details({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: theme.card, borderRadius: 14, borderWidth: 1, borderColor: theme.border }}>{children}</View>
  );
}

/**
 * A row of the block: its name on one side, at the same width in every row,
 * and its control on the other. `below` drops under both, at full width.
 */
export function DetailRow({
  theme, label, first, children, below, onLayout,
}: {
  theme: Theme;
  label?: string;
  first?: boolean;
  children: ReactNode;
  below?: ReactNode;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  return (
    <View
      onLayout={onLayout}
      style={{ paddingHorizontal: 14, paddingVertical: 6, borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}>
        {label ? <T weight="semibold" style={{ width: 100, color: theme.textSoft, fontSize: 14 }}>{label}</T> : null}
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      {below}
    </View>
  );
}

/** A switch with its name and, when there is one, a line on what it does. */
export function SwitchRow({
  theme, label, hint, value, onChange, disabled,
}: { theme: Theme; label: string; hint?: string; value: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    // The whole row is the switch, as the site's label is
    <Pressable
      accessibilityRole="switch" accessibilityLabel={hint ? `${label}, ${hint}` : label}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled} onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, opacity: disabled ? 0.55 : 1 }}>
      <View style={{ flex: 1 }}>
        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14 }}>{label}</T>
        {hint ? <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{hint}</T> : null}
      </View>
      <SwitchMark theme={theme} on={value} />
    </Pressable>
  );
}

/** A field that opens a list or a calendar: its value, and a sign that it opens. */
export function OpenButton({
  theme, label, text, empty, icon, onPress, disabled,
}: {
  theme: Theme;
  label: string;
  text: string;
  empty?: boolean;
  icon: 'calendar' | 'down';
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${label}: ${text}`} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 12, borderRadius: 11,
        backgroundColor: theme.field, opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}>
      <T numberOfLines={1} style={{ flex: 1, fontSize: 16, color: empty ? theme.textMuted : theme.text }}>{text}</T>
      <Icon name={icon} color={theme.textMuted} size={18} />
    </Pressable>
  );
}

/** A small text button, as a link reads: "שכפול העסקה". */
export function LinkButton({
  theme, label, onPress, color, disabled,
}: { theme: Theme; label: string; onPress: () => void; color?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={8}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.6 : 1 })}>
      <T weight="semibold" style={{ color: color ?? theme.textSoft, fontSize: 14 }}>{label}</T>
    </Pressable>
  );
}

/** The site's icons (`ui_icon` in the templates), the few this window uses. */
export function Icon({ name, color, size = 16 }: { name: 'calendar' | 'down' | 'repeat' | 'camera' | 'receipt'; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'calendar' ? (
        <>
          <Rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <Line x1="16" y1="2" x2="16" y2="6" />
          <Line x1="8" y1="2" x2="8" y2="6" />
          <Line x1="3" y1="10" x2="21" y2="10" />
        </>
      ) : name === 'down' ? (
        <Polyline points="6 9 12 15 18 9" />
      ) : name === 'repeat' ? (
        <>
          <Polyline points="17 1 21 5 17 9" />
          <Path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <Polyline points="7 23 3 19 7 15" />
          <Path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </>
      ) : name === 'camera' ? (
        <>
          <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <Path d="M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
        </>
      ) : (
        <>
          <Path d="M4 2v20l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V2l-3 2-2.5-2L12 4 9.5 2 7 4z" />
          <Line x1="8" y1="10" x2="16" y2="10" />
          <Line x1="8" y1="14" x2="14" y2="14" />
        </>
      )}
    </Svg>
  );
}
