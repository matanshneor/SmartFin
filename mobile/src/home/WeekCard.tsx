/**
 * The "this week" card of the home screen (the site's `_week_card.html`):
 * what went out on each day, Sunday first, with the day's transactions under
 * the bars. The arrows, or a finger moved sideways, go to earlier weeks.
 *
 * This week arrives with the home screen. An earlier week is asked for by
 * itself (`/api/screens/week`) and kept with the other screens, so after
 * something is saved it is brought up to date like them. Every sentence is
 * the server's.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { ApiError, MESSAGES } from '../lib/api';
import { useAuth } from '../lib/auth';
import { screens } from '../lib/cache';
import { tick } from '../lib/haptics';
import { HOME_TEXT, openDay, WEEK_BAR_MAX, weekPath, type Week, type WeekDay, type WeekRow } from '../lib/home';
import { txFromHome } from '../lib/tx';
import { usePrefetch } from '../lib/useScreen';
import { type Theme } from '../theme';
import { useTx } from '../tx/TxProvider';
import { card, useReducedMotion } from '../ui/kit';
import { useOverlays } from '../ui/overlays';
import { OwnerTag } from '../ui/Rows';
import { T } from '../ui/T';

/** How far a finger travels sideways before the week changes. */
const SWIPE = 56;

export function WeekCard({ theme, week: current }: { theme: Theme; week: Week }) {
  const { api } = useAuth();
  const tx = useTx();
  const overlays = useOverlays();
  const prefetch = usePrefetch();
  const reduced = useReducedMotion();
  const revision = useSyncExternalStore(screens.subscribe, screens.revision, screens.revision);

  // The week asked for, and the week on screen until it arrives
  const [offset, setOffset] = useState(0);
  const [last, setLast] = useState(current);
  const [picked, setPicked] = useState<{ offset: number; day: number } | null>(null);

  const path = weekPath(offset);
  const asked = offset === 0 ? current : screens.peek<Week>(path);
  const week = asked ?? last;
  const waiting = !asked;

  useEffect(() => {
    if (asked) setLast(asked);
  }, [asked]);

  const shownOffset = useRef(week.offset);
  shownOffset.current = week.offset;

  useEffect(() => {
    if (offset === 0 || screens.isFresh(path)) return;
    let alive = true;
    screens.load(path, () => api.get<Week>(path)).catch((e) => {
      // A week already on screen stays as it is; signing out moves on by itself
      if (!alive || screens.peek(path) !== undefined) return;
      if (e instanceof ApiError && e.kind === 'signed-out') return;
      setOffset(shownOffset.current);
      overlays.toast(e instanceof ApiError ? e.message : MESSAGES.server, { error: true });
    });
    return () => {
      alive = false;
    };
    // `revision`: something was saved, and the week on screen may have changed
  }, [offset, path, revision, api, overlays]);

  // The week before the one on screen is asked for ahead, so going back is immediate
  useEffect(() => {
    if (!waiting && week.older) prefetch(weekPath(week.offset + 1));
  }, [waiting, week.older, week.offset, prefetch]);

  const can = (older: boolean) => !waiting && (older ? week.older : week.newer);
  const page = (older: boolean) => {
    if (!can(older)) return;
    tick();
    setOffset(week.offset + (older ? 1 : -1));
  };

  // A finger moved sideways. In Hebrew time runs from right to left, so the
  // week before is on the right: moving left brings it in
  const drag = useRef(new Animated.Value(0)).current;
  const live = useRef({ can, page, reduced });
  live.current = { can, page, reduced };
  const pan = useMemo(() => {
    const settle = () => Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (live.current.reduced) return;
        // Towards a week that is not there the card resists
        drag.setValue(live.current.can(g.dx < 0) ? g.dx : g.dx / 5);
      },
      onPanResponderRelease: (_, g) => {
        settle();
        if (Math.abs(g.dx) > SWIPE || Math.abs(g.vx) > 0.6) live.current.page(g.dx < 0);
      },
      onPanResponderTerminate: settle,
    });
  }, [drag]);

  const day = picked && picked.offset === week.offset && week.days[picked.day] && !week.days[picked.day].ahead
    ? picked.day
    : openDay(week);
  const detail = week.days[day]?.detail ?? null;

  return (
    <View
      accessible={false}
      style={[card(theme), { opacity: waiting ? 0.55 : 1, overflow: 'hidden' }]}
      {...pan.panHandlers}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 }}>
          <T weight="bold" accessibilityRole="header" style={{ fontSize: 18 }}>{week.title}</T>
          {/* Not marked left-to-right: in Hebrew the week's first day is the one on the right */}
          <T style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{week.range}</T>
        </View>
        {/* The earlier week first: it is the one on the right */}
        <Nav theme={theme} label={HOME_TEXT.weekOlder} points="9 18 15 12 9 6" disabled={!can(true)} onPress={() => page(true)} />
        <Nav theme={theme} label={HOME_TEXT.weekNewer} points="15 18 9 12 15 6" disabled={!can(false)} onPress={() => page(false)} />
      </View>

      <Animated.View style={{ transform: [{ translateX: drag }] }}>
        {week.empty ? (
          <View
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 8, paddingHorizontal: 14,
              borderRadius: 12, backgroundColor: theme.field,
            }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 15 }}>{week.empty.title}</T>
              {week.empty.sub ? (
                <T style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{week.empty.sub}</T>
              ) : null}
            </View>
            {week.empty.add ? (
              <Pressable
                accessibilityRole="button" accessibilityLabel={HOME_TEXT.weekAddAria} hitSlop={6}
                onPress={() => { tick(); tx.openAdd({ type: 'expense' }); }}
                style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
                <T weight="bold" style={{ color: theme.goldText, fontSize: 15 }}>{HOME_TEXT.weekAdd}</T>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10, rowGap: 6, marginTop: 6 }}>
              <T weight="bold" ltr style={{ fontSize: 26, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>{week.total}</T>
              {week.compare ? <Compare theme={theme} compare={week.compare} /> : null}
              {week.fixed ? (
                <T style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{week.fixed}</T>
              ) : null}
            </View>

            <View
              accessibilityLabel={HOME_TEXT.weekBars}
              style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 90, marginTop: 8 }}>
              {week.days.map((item, i) => (
                <Bar
                  key={i} theme={theme} day={item} selected={i === day}
                  onPress={() => { tick(); setPicked({ offset: week.offset, day: i }); }}
                />
              ))}
            </View>

            {detail ? <Detail theme={theme} detail={detail} onOpen={(row) => row.data && tx.openEdit(txFromHome(row.data))} /> : null}
          </>
        )}
      </Animated.View>
    </View>
  );
}

function Nav({ theme, label, points, disabled, onPress }: {
  theme: Theme; label: string; points: string; disabled: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} hitSlop={7}
      style={({ pressed }) => ({
        width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.field, opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
      })}>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={theme.goldText} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Polyline points={points} />
      </Svg>
    </Pressable>
  );
}

function Compare({ theme, compare }: { theme: Theme; compare: NonNullable<Week['compare']> }) {
  // Less than the week before is the good direction for spending
  const color = compare.kind === 'down' ? theme.income : compare.kind === 'up' ? theme.expense : theme.textMuted;
  const background = compare.kind === 'down' ? theme.goodBg : compare.kind === 'up' ? theme.dangerBg : theme.field;
  return (
    <View style={{ backgroundColor: background, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 2 }}>
      <T weight="semibold" style={{ color, fontSize: 12, fontVariant: ['tabular-nums'] }}>{compare.text}</T>
    </View>
  );
}

function Bar({ theme, day, selected, onPress }: { theme: Theme; day: WeekDay; selected: boolean; onPress: () => void }) {
  const fill = day.ahead ? 'transparent' : day.today ? theme.gold : day.zero ? theme.field : theme.weekBar;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={day.aria}
      accessibilityState={{ selected, disabled: day.ahead }}
      disabled={day.ahead} onPress={onPress}
      style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
      <T
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} weight="semibold" ltr center
        style={{ color: theme.textMuted, fontSize: 12, minHeight: 15, fontVariant: ['tabular-nums'] }}>
        {day.amount}
      </T>
      {/* The ring of the open day sits around the bar, so the bar keeps its size */}
      <View
        style={{
          alignSelf: 'stretch', maxWidth: 38, padding: 2, borderRadius: 11, borderWidth: 2,
          borderColor: selected ? theme.goldBorder : 'transparent',
        }}>
        <View
          style={{
            height: Math.min(day.height, WEEK_BAR_MAX), backgroundColor: fill,
            borderTopStartRadius: 7, borderTopEndRadius: 7, borderBottomStartRadius: 3, borderBottomEndRadius: 3,
            borderWidth: day.ahead ? 1.5 : 0, borderStyle: day.ahead ? 'dashed' : 'solid', borderColor: theme.track,
          }}
        />
      </View>
      <T weight="semibold" center style={{ color: day.today ? theme.goldText : theme.textMuted, fontSize: 12 }}>{day.label}</T>
    </Pressable>
  );
}

function Detail({ theme, detail, onOpen }: {
  theme: Theme; detail: NonNullable<WeekDay['detail']>; onOpen: (row: WeekRow) => void;
}) {
  return (
    <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.divider }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: detail.empty ? 0 : 4 }}>
        <T weight="semibold" style={{ color: theme.textSoft, fontSize: 14, fontVariant: ['tabular-nums'] }}>{detail.head}</T>
        {detail.empty ? (
          <T style={{ color: theme.textMuted, fontSize: 14 }}>{detail.empty}</T>
        ) : detail.total ? (
          <T weight="semibold" ltr style={{ color: theme.textSoft, fontSize: 14, fontVariant: ['tabular-nums'] }}>{detail.total}</T>
        ) : null}
      </View>
      {detail.rows.map((row, i) => {
        const fixed = row.tag !== null;
        return (
          <Pressable
            key={`${row.data?.id ?? row.name}-${i}`}
            disabled={!row.data}
            accessibilityRole={row.data ? 'button' : undefined}
            accessibilityLabel={row.data ? row.aria : [row.name, row.tag, row.owner?.name, row.amount].filter(Boolean).join(', ')}
            onPress={() => onOpen(row)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, paddingVertical: 6,
              marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8,
              backgroundColor: pressed ? theme.track : 'transparent',
            })}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, color: fixed ? theme.textMuted : theme.text }}>
                {row.icon} {row.name}
              </T>
              {row.tag ? (
                <View style={{ backgroundColor: theme.field, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 }}>
                  <T weight="semibold" style={{ color: theme.textMuted, fontSize: 11 }}>{row.tag}</T>
                </View>
              ) : null}
            </View>
            {row.owner ? <OwnerTag theme={theme} owner={row.owner} /> : null}
            <T
              weight={fixed ? 'medium' : 'semibold'} ltr
              style={{ color: fixed ? theme.textMuted : theme.expense, fontSize: 15, fontVariant: ['tabular-nums'] }}>
              {row.amount}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
