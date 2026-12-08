/**
 * One project (the site's `project_detail_view.html` and `project-detail.js`):
 * its numbers in the dark top, a chart for each kind it has with its
 * categories under it, all its transactions, and the way to mark it finished.
 *
 * Every amount and sentence arrives ready (`/api/screens/project/<id>`). A
 * project that is no longer there (deleted, or another member's personal one)
 * answers 404: the screen says so and goes back to the list, as the site does.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Polyline } from 'react-native-svg';

import { ApiError, failureText } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { screens } from '../../lib/cache';
import { tick } from '../../lib/haptics';
import { prefsRevision, putOffQuiet, quietPutOff, subscribePrefs } from '../../lib/prefs';
import {
  hasMore, projectPath, projectRow, PROJECTS_TEXT, quietShown, shownRows, type ProjectDetail,
} from '../../lib/projects';
import { useScreen } from '../../lib/useScreen';
import { LegendRow, Section } from '../../month/parts';
import { CHART_COLORS, useTheme, type Theme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { Donut } from '../../ui/Donut';
import { card, DOCK_HEIGHT, ErrorState, FAB_SIZE, OfflineNote, ScreenSkeleton, useScrollHold, PULL_TINT, PullSpinner } from '../../ui/kit';
import { useOverlays } from '../../ui/overlays';
import { rowKey, RowLine } from '../../ui/Rows';
import { T } from '../../ui/T';
import { GoldBlock, Top } from '../../ui/Top';

export default function ProjectScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollHold(scroller);
  const router = useRouter();
  const overlays = useOverlays();
  const tx = useTx();
  const { api } = useAuth();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { state, refreshing, refresh, retry, offline } = useScreen<ProjectDetail>(projectPath(id));
  const view = state.kind === 'ready' ? state.data : null;
  useSyncExternalStore(subscribePrefs, prefsRevision, prefsRevision);

  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  /** A touch on a slice opens its category: which one, and a new number each time. */
  const [opened, setOpened] = useState<{ type: string; index: number; seq: number } | null>(null);
  const rows = useMemo(() => (view ? view.transactions.map(projectRow) : []), [view]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/projects'));

  // Gone: to the list, with the server's sentence
  const gone = state.kind === 'error' && state.status === 404;
  useEffect(() => {
    if (!gone) return;
    overlays.toast(state.message);
    screens.invalidate();
    leave();
    // Once, when the answer says so
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  const pin = async (pinned: boolean) => {
    if (!view || busy) return;
    tick();
    setBusy(true);
    try {
      await api.put(`/api/projects/${encodeURIComponent(view.id)}/pin`, { pinned });
      overlays.toast(pinned ? PROJECTS_TEXT.pinned : PROJECTS_TEXT.unpinned);
      // The home screen shows the pinned project
      screens.invalidate();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, PROJECTS_TEXT.saveFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const archive = async (archived: boolean) => {
    if (!view || busy) return;
    tick();
    // Finishing asks first; reopening hides nothing, and does not
    if (archived && !(await overlays.confirm({
      title: PROJECTS_TEXT.finishAsk(view.name), message: PROJECTS_TEXT.finishMessage, yes: PROJECTS_TEXT.finishConfirm,
    }))) return;
    setBusy(true);
    try {
      await api.put(`/api/projects/${encodeURIComponent(view.id)}/archive`, { archived });
      overlays.toast(archived ? PROJECTS_TEXT.finishedToast : PROJECTS_TEXT.reopenedToast);
      screens.invalidate();
    } catch (e) {
      overlays.toast(failureText(e instanceof ApiError ? e : null, PROJECTS_TEXT.saveFailed), { error: true });
    } finally {
      setBusy(false);
    }
  };

  const hero = view?.hero;
  const quiet = view ? quietShown(view.quiet_since, quietPutOff(view.id)) : false;
  const chipColor = (kind: string) =>
    kind === 'income' || kind === 'surplus' ? theme.income
      : kind === 'expense' || kind === 'deficit' ? theme.expense
        : kind === 'savings' ? theme.goldText : theme.heroText;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: insets.bottom + FAB_SIZE + 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={PULL_TINT} />}>
        <Top theme={theme} style={{ paddingTop: insets.top + 14, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <HeroButton theme={theme} label={PROJECTS_TEXT.back} onPress={leave}>
              {/* Back is to the right: where the screen came from */}
              <Polyline points="9 18 15 12 9 6" />
            </HeroButton>
            <View style={{ flex: 1, minWidth: 0, paddingTop: 4 }}>
              <T weight="medium" accessibilityRole="header" style={{ color: theme.heroText, fontSize: 21 }}>
                {hero?.heading ?? ''}
                {hero?.personal ? (
                  <T weight="semibold" style={{ color: theme.heroTextMuted, fontSize: 12 }}>{'  '}{PROJECTS_TEXT.personal}</T>
                ) : null}
              </T>
              {hero ? <T style={{ color: theme.heroTextMuted, fontSize: 15, marginTop: 2 }}>{hero.subtitle}</T> : null}
            </View>
            {hero?.pin ? (
              <HeroButton
                theme={theme} label={hero.pin.pinned ? PROJECTS_TEXT.unpin : PROJECTS_TEXT.pin} on={hero.pin.pinned}
                onPress={() => pin(!hero.pin!.pinned)}>
                <Path d="M12 17v5" />
                <Path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
              </HeroButton>
            ) : null}
            {hero ? (
              <HeroButton
                theme={theme} label={PROJECTS_TEXT.edit}
                onPress={() => { tick(); router.push({ pathname: '/project-edit/[id]', params: { id: view!.id } }); }}>
                <Path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
              </HeroButton>
            ) : null}
          </View>

          {hero?.net ? (
            <View
              accessible accessibilityLabel={`${PROJECTS_TEXT.net}: ${hero.net.text}`}
              style={{ marginTop: 14, alignItems: 'center' }}>
              <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{PROJECTS_TEXT.net}</T>
              <T weight="medium" ltr style={{ fontSize: 34, letterSpacing: -0.6, color: chipColor(hero.net.kind), fontVariant: ['tabular-nums'] }}>{hero.net.text}</T>
            </View>
          ) : null}
          {hero?.chips.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {hero.chips.map((chip, at) => (
                <View
                  key={chip.label} accessible accessibilityLabel={`${chip.label}: ${chip.value}`}
                  style={{
                    // Equal columns: two half and half, four two by two
                    flexBasis: `${100 / Math.max(1, hero.columns)}%`, flexGrow: 1, flexShrink: 1, maxWidth: `${100 / Math.max(1, hero.columns)}%`,
                    marginHorizontal: -4, paddingHorizontal: 4,
                  }}>
                  {/* Plain columns between hairlines, no boxes (Ivory) */}
                  <View
                    style={{
                      paddingVertical: 6, alignItems: 'center',
                      borderStartWidth: at % Math.max(1, hero.columns) ? 1 : 0, borderColor: theme.topOutline,
                    }}>
                    <T center style={{ color: theme.heroTextMuted, fontSize: 12, letterSpacing: 0.5 }}>{chip.label}</T>
                    <T
                      center weight="medium" ltr numberOfLines={1} adjustsFontSizeToFit
                      style={{ fontSize: 17, marginTop: 4, color: chipColor(chip.kind), fontVariant: ['tabular-nums'] }}>
                      {chip.value}
                    </T>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {hero?.bar ? (
            <View accessible accessibilityRole="progressbar" accessibilityLabel={hero.bar.text} style={{ marginTop: 14, gap: 6 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.ringTrack, overflow: 'hidden' }}>
                <View
                  style={{
                    height: 8, borderRadius: 4, width: `${Math.min(100, Math.max(0, hero.bar.width))}%`,
                    backgroundColor: hero.bar.kind === 'danger' ? theme.expense : hero.bar.kind === 'saving' ? theme.income : theme.gold,
                  }}
                />
              </View>
              <T style={{ color: theme.heroTextMuted, fontSize: 12 }}>{hero.bar.text}</T>
            </View>
          ) : null}
          <View style={{ height: 10 }} />
        </Top>

        {offline ? <OfflineNote theme={theme} /> : null}
        {state.kind === 'loading' || gone ? <ScreenSkeleton theme={theme} /> : null}
        {state.kind === 'error' && !gone ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
        {view ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
            {view.archived ? (
              <View
                accessibilityRole="summary"
                style={[card(theme), { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderColor: theme.goldBorder }]}>
                {/* The mark drawn on its own: a ✓ at the start of a sentence lands at its end in a right-to-left line */}
                <T weight="bold" style={{ color: theme.goldText }}>✓</T>
                <T weight="semibold" style={{ flex: 1, color: theme.goldText }}>{PROJECTS_TEXT.done}</T>
                <SmallButton theme={theme} label={PROJECTS_TEXT.reopen} onPress={() => archive(false)} />
              </View>
            ) : null}
            {quiet ? (
              <View style={[card(theme), { gap: 10, paddingVertical: 12, borderColor: theme.goldBorder }]}>
                <T style={{ fontSize: 15 }}>{view.quiet_since}</T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <SmallButton theme={theme} label={PROJECTS_TEXT.quietYes} primary onPress={() => archive(true)} />
                  <SmallButton theme={theme} label={PROJECTS_TEXT.quietLater} onPress={() => { tick(); putOffQuiet(view.id); }} />
                </View>
              </View>
            ) : null}

            {view.charts.map((chart) => (
              <Section key={chart.type} theme={theme} title={chart.title}>
                <View style={{ alignItems: 'center', marginVertical: 8 }}>
                  <Donut
                    label={chart.title} track={theme.track}
                    slices={chart.items.map((item) => ({ value: item.pct || 0, color: CHART_COLORS[item.color % 12] }))}
                    onSlice={(index) => {
                      tick();
                      setOpened((held) => ({ type: chart.type, index, seq: (held?.seq ?? 0) + 1 }));
                    }}>
                    <T
                      center weight="bold" ltr
                      style={{
                        fontSize: 21, fontVariant: ['tabular-nums'],
                        color: chart.type === 'income' ? theme.income : chart.type === 'expense' ? theme.expense : theme.goldText,
                      }}>
                      {chart.total}
                    </T>
                    <T center style={{ color: theme.textMuted, fontSize: 13 }}>{chart.label}</T>
                  </Donut>
                </View>
                {chart.items.map((item, i) => {
                  const on = opened && opened.type === chart.type && opened.index === i ? opened.seq : 0;
                  return (
                    <LegendRow
                      key={`${item.name}-${i}`} theme={theme} first={i === 0} opened={on} flash={on}
                      dot={CHART_COLORS[item.color % 12]} icon={item.icon} name={item.name}
                      pct={`${item.pct}%`} amount={item.amount} rows={item.rows.map(projectRow)}
                    />
                  );
                })}
              </Section>
            ))}

            <Section theme={theme} title={view.count_title}>
              {rows.length ? (
                <>
                  {shownRows(rows, all).map((row, i) => <RowLine key={rowKey(row, i)} theme={theme} row={row} first={i === 0} />)}
                  {hasMore(rows) ? (
                    <Pressable
                      accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => { tick(); setAll(!all); }}
                      style={({ pressed }) => ({
                        minHeight: 44, justifyContent: 'center', alignItems: 'center', borderTopWidth: 1,
                        borderTopColor: theme.border, opacity: pressed ? 0.6 : 1,
                      })}>
                      <T weight="semibold" style={{ color: theme.goldText, fontSize: 14 }}>{all ? PROJECTS_TEXT.less : view.show_all}</T>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <View style={{ paddingVertical: 18, gap: 4 }}>
                  <T center weight="bold" style={{ fontSize: 16 }}>{PROJECTS_TEXT.empty}</T>
                  <T center style={{ color: theme.textMuted, fontSize: 14 }}>{view.empty_sub}</T>
                </View>
              )}
            </Section>

            {view.archived ? null : (
              <View style={[card(theme), { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="semibold" style={{ fontSize: 15 }}>{PROJECTS_TEXT.finishTitle}</T>
                  <T style={{ color: theme.textMuted, fontSize: 13 }}>{PROJECTS_TEXT.finishHint}</T>
                </View>
                <SmallButton theme={theme} label={PROJECTS_TEXT.finishButton} onPress={() => archive(true)} />
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <PullSpinner refreshing={refreshing} />

      {/* + on a project adds into it, as on the site; a finished one takes nothing new */}
      {view && !view.archived ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel={PROJECTS_TEXT.add}
          onPress={() => { tick(); tx.openAdd({ projectId: view.id }); }}
          style={({ pressed }) => ({
            position: 'absolute', bottom: insets.bottom + 16, start: 20,
            width: FAB_SIZE, height: DOCK_HEIGHT, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
            transform: [{ scale: pressed ? 0.94 : 1 }],
            shadowColor: '#B0872A', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 12,
          })}>
          <GoldBlock theme={theme} width={FAB_SIZE} height={DOCK_HEIGHT} radius={24} />
          <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round">
            <Line x1="12" y1="5" x2="12" y2="19" />
            <Line x1="5" y1="12" x2="19" y2="12" />
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A round button on the top. `on`: pressed in (a pinned project). */
function HeroButton({ theme, label, on, onPress, children }: {
  theme: Theme; label: string; on?: boolean; onPress: () => void; children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: on ? theme.button : theme.topOutline,
        backgroundColor: on ? theme.button : 'transparent', opacity: pressed ? 0.6 : 1,
      })}>
      <Svg
        width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={on ? '#FFFFFF' : theme.heroText}
        strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </Svg>
    </Pressable>
  );
}

function SmallButton({ theme, label, primary, onPress }: { theme: Theme; label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({
        minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center',
        backgroundColor: primary ? theme.button : theme.goldDim, opacity: pressed ? 0.6 : 1,
      })}>
      <T weight="semibold" style={{ color: primary ? theme.buttonText : theme.goldText, fontSize: 14 }}>{label}</T>
    </Pressable>
  );
}
