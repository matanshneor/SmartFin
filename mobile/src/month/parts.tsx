/**
 * The pieces the month screen is built from: a card with a title, a line of a
 * breakdown that opens to its transactions, the bar that stays at the top.
 * What they show arrives ready from the server (`lib/monthview.ts`).
 */
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Animated, Easing, Pressable, View, type ViewProps } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { MONTH_TEXT, type Kind, type Month } from '../lib/monthview';
import { type Theme } from '../theme';
import { card, Chevron, useReducedMotion } from '../ui/kit';
import { Rows, type Row } from '../ui/Rows';
import { T } from '../ui/T';

/**
 * The gold ring around what an address landed on: whole for a moment, then
 * fading (the site's `breakdown-flash`). `on` is 0 for none, and a new number
 * on every landing, so landing twice on the same place rings twice.
 */
export function FlashRing({ theme, on, radius }: { theme: Theme; on: number; radius: number }) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    opacity.setValue(1);
    // With less motion asked for, the ring stands and then goes, with no fading
    const fade = Animated.sequence([
      Animated.delay(reduced ? 1600 : 480),
      Animated.timing(opacity, { toValue: 0, duration: reduced ? 1 : 1120, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]);
    fade.start();
    return () => fade.stop();
  }, [on, opacity, reduced]);
  if (!on) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', inset: -3, borderRadius: radius + 3, borderWidth: 3, borderColor: theme.gold, opacity }}
    />
  );
}

export function Arrow({ theme, label, points, onPress }: { theme: Theme; label: string; points: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.heroTrack, opacity: pressed ? 0.6 : 1,
      })}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.heroText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Polyline points={points} />
      </Svg>
    </Pressable>
  );
}

/** A card of the screen. `flash` rings it (`FlashRing`); `ref` is how the screen finds where it stands. */
export function Section({
  theme, title, note, aside, flash = 0, ref, onLayout, children,
}: {
  theme: Theme; title: string; note?: string;
  /** At the end of the title's line: a small link. */
  aside?: ReactNode;
  flash?: number; ref?: Ref<ComponentRef<typeof View>>; children: ReactNode;
} & Pick<ViewProps, 'onLayout'>) {
  return (
    <View ref={ref} onLayout={onLayout} style={[card(theme), { paddingVertical: 8 }]}>
      <View style={{ paddingVertical: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <T weight="bold" accessibilityRole="header" style={{ flex: 1, fontSize: 18 }}>{title}</T>
          {aside}
        </View>
        {note ? <T style={{ color: theme.textMuted, fontSize: 13 }}>{note}</T> : null}
      </View>
      {children}
      <FlashRing theme={theme} on={flash} radius={18} />
    </View>
  );
}

/** A type with no transaction this month: one row that says so, and "+ הוספה" on that type. */
export function EmptyRow({
  theme, text, flash = 0, ref, onLayout, onAdd,
}: { theme: Theme; text: string; flash?: number; ref?: Ref<ComponentRef<typeof View>>; onAdd: () => void } & Pick<ViewProps, 'onLayout'>) {
  return (
    <View
      ref={ref} onLayout={onLayout}
      style={[card(theme), { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingEnd: 8 }]}>
      <T style={{ flex: 1, color: theme.textMuted, fontSize: 15 }}>{text}</T>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${MONTH_TEXT.add}, ${text}`} onPress={onAdd} hitSlop={6}
        style={({ pressed }) => ({
          minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center',
          backgroundColor: theme.goldDim, opacity: pressed ? 0.6 : 1,
        })}>
        <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{MONTH_TEXT.add}</T>
      </Pressable>
      <FlashRing theme={theme} on={flash} radius={18} />
    </View>
  );
}

export function Pair({ theme, label, value }: { theme: Theme; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
      <T style={{ color: theme.textMuted, fontSize: 13 }}>{label}</T>
      <T weight="bold" ltr style={{ fontSize: 14, fontVariant: ['tabular-nums'] }}>{value}</T>
    </View>
  );
}

/** What a chart's card says when there is nothing to draw. */
export function Nothing({ theme, text }: { theme: Theme; text: string }) {
  return <T center style={{ color: theme.textMuted, fontSize: 14, paddingVertical: 16 }}>{text}</T>;
}

/**
 * One line of a breakdown: its colour, name, share and amount; opens to its
 * transactions. `opened` opens it from outside (an alert about the category
 * led here): a new number on every arrival; `flash` rings it.
 */
export function LegendRow({
  theme, first, dot, icon, name, pct, amount, rows, under, more, opened = 0, flash = 0, ref,
}: {
  theme: Theme; first: boolean; dot: string; icon: string; name: string; pct: string; amount: string;
  rows?: Row[]; under?: ReactNode;
  /** A line under the opened rows that leads elsewhere. */
  more?: { label: string; onPress: () => void } | null;
  opened?: number; flash?: number; ref?: Ref<ComponentRef<typeof View>>;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (opened) setOpen(true);
  }, [opened]);
  const opens = Boolean(rows && rows.length);
  return (
    <View ref={ref} style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens}
        accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        accessibilityLabel={`${name}, ${pct}, ${amount}`}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, minHeight: 48 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" numberOfLines={1}>{icon} {name}</T>
          {under}
        </View>
        <T style={{ color: theme.textMuted, fontSize: 13 }}>{pct}</T>
        <T weight="bold" ltr style={{ fontVariant: ['tabular-nums'] }}>{amount}</T>
        <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
      </Pressable>
      {open && opens ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={rows!} />
          {more ? (
            <Pressable
              accessibilityRole="link" onPress={more.onPress} hitSlop={4}
              style={({ pressed }) => ({
                minHeight: 40, justifyContent: 'center', alignItems: 'flex-start', paddingBottom: 4,
                borderTopWidth: 1, borderTopColor: theme.divider, opacity: pressed ? 0.6 : 1,
              })}>
              <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{more.label}</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <FlashRing theme={theme} on={flash} radius={10} />
    </View>
  );
}

export function Zero({ theme, zero }: { theme: Theme; zero: NonNullable<NonNullable<Month['expense']>['zero']> }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: theme.border }}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 }}>
        <T style={{ flex: 1, color: theme.textMuted, fontSize: 14 }}>{zero.label}</T>
        <Chevron color={theme.textMuted} open={open} />
      </Pressable>
      {open ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
          {zero.items.map((item, i) => (
            <View key={`${item.name}-${i}`} style={{ backgroundColor: theme.bg, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10 }}>
              <T style={{ color: theme.textSoft, fontSize: 13 }}>{item.icon} {item.name}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function MemberRow({
  theme, member, first,
}: { theme: Theme; member: NonNullable<Month['members']>[number]['rows'][number]; first: boolean }) {
  const [open, setOpen] = useState(false);
  const opens = member.rows.length > 0;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens} accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        accessibilityLabel={`${member.name}, ${member.amount}`}
        onPress={() => setOpen(!open)} style={{ paddingVertical: 12, gap: 7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T weight="semibold" style={{ flex: 1 }}>{member.name}</T>
          <T weight="bold" ltr style={{ fontVariant: ['tabular-nums'] }}>{member.amount}</T>
          <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.track }}>
          <View style={{ height: 8, borderRadius: 4, width: `${member.width}%`, backgroundColor: member.color }} />
        </View>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={member.rows} />
        </View>
      ) : null}
    </View>
  );
}

export function Project({
  theme, project, first, kindColor,
}: { theme: Theme; project: NonNullable<Month['projects']>[number]; first: boolean; kindColor: (kind: Kind) => string }) {
  const [open, setOpen] = useState(false);
  const opens = project.rows.length > 0;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: theme.border }}>
      <Pressable
        disabled={!opens} accessibilityRole={opens ? 'button' : undefined}
        accessibilityState={opens ? { expanded: open } : undefined}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="semibold" numberOfLines={1}>{project.icon} {project.name}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
            {project.amounts.map((amount) => (
              <T key={amount.kind} style={{ color: theme.textMuted, fontSize: 13 }}>
                {amount.word}{' '}
                <T weight="bold" style={{ color: kindColor(amount.kind), fontSize: 13 }}>{amount.value}</T>
              </T>
            ))}
          </View>
        </View>
        <View style={{ width: 16 }}>{opens ? <Chevron color={theme.textMuted} open={open} /> : null}</View>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 }}>
          <Rows theme={theme} rows={project.rows} />
        </View>
      ) : null}
    </View>
  );
}

/** How tall the bar that stays at the top is, under the clock: the screen leaves this much above what it scrolls to. */
export function stickyHeight(hasJumps: boolean) {
  return 44 + (hasJumps ? 46 : 0);
}

/**
 * The bar that stays at the top once the balance has scrolled away (the
 * site's `.month-sticky`): the month and its balance, a tap on which goes
 * back up, and under them shortcuts to the screen's parts, all in one row.
 */
export function StickyBar({
  theme, top, title, net, jumps, current, onTop, onJump,
}: {
  theme: Theme; top: number; title: string; net: Month['hero']['net'];
  jumps: { id: string; label: string }[]; current: string | null;
  onTop: () => void; onJump: (id: string) => void;
}) {
  return (
    <View
      style={{
        position: 'absolute', top: 0, start: 0, end: 0, paddingTop: top, backgroundColor: theme.heroBg,
        shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6,
      }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${MONTH_TEXT.toTop}, ${title}, ${net.text}`} onPress={onTop}
        style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18 }}>
        <T weight="bold" numberOfLines={1} style={{ flex: 1, color: theme.heroText, fontSize: 16 }}>{title}</T>
        <T
          weight="bold" ltr
          style={{
            fontSize: 16, fontVariant: ['tabular-nums'],
            color: net.kind === 'surplus' ? theme.incomeLight : net.kind === 'deficit' ? theme.expenseLight : theme.heroText,
          }}>
          {net.text}
        </T>
      </Pressable>
      {jumps.length ? (
        <View accessibilityLabel={MONTH_TEXT.jumps} style={{ height: 46, flexDirection: 'row', gap: 5, paddingHorizontal: 12, paddingBottom: 10 }}>
          {jumps.map((jump) => {
            const on = jump.id === current;
            return (
              <Pressable
                key={jump.id} accessibilityRole="button" accessibilityState={{ selected: on }}
                onPress={() => onJump(jump.id)} hitSlop={{ top: 4, bottom: 4 }}
                style={({ pressed }) => ({
                  flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                  borderColor: on ? theme.gold : 'rgba(255, 255, 255, 0.16)',
                  backgroundColor: on ? theme.gold : 'rgba(255, 255, 255, 0.06)', opacity: pressed ? 0.6 : 1,
                })}>
                <T weight="semibold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? '#FFFFFF' : theme.heroText, fontSize: 14 }}>
                  {jump.label}
                </T>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
