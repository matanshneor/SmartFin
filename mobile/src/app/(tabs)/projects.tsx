/**
 * The projects (the site's `projects_view.html` and `projects-list.js`): a
 * tile for every active project, with what its amount means, how far along it
 * is and its last movement, and a + that adds straight into it; under them,
 * the projects that finished.
 *
 * The server sends every sentence ready (`/api/screens/projects`). A touch on
 * a tile opens the project (`app/project/[id].tsx`); "＋ פרויקט חדש", the
 * invitation when nothing is active and its ideas open `app/project-new.tsx`.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tick } from '../../lib/haptics';
import { linkTarget } from '../../lib/links';
import { IDEAS, NEW_TEXT, PROJECTS_PATH, PROJECTS_TEXT, type ProjectsList, type ProjectTile } from '../../lib/projects';
import { useScreen } from '../../lib/useScreen';
import { useTheme, type Theme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { card, ErrorState, OfflineNote, Onward, ScreenSkeleton, useDockSpace } from '../../ui/kit';
import { T } from '../../ui/T';

export default function ProjectsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockSpace();
  const router = useRouter();
  const { state, refreshing, refresh, retry, offline } = useScreen<ProjectsList>(PROJECTS_PATH);
  const view = state.kind === 'ready' ? state.data : null;

  /** A project's address from the server, opened as the app's own screen. */
  const open = (href: string) => {
    const to = linkTarget(href);
    if (to?.to !== 'project') return;
    tick();
    router.push({ pathname: '/project/[id]', params: { id: to.id } });
  };
  /** A new project; from an idea, the form opens filled with it. */
  const startNew = (idea?: [string, string]) => {
    tick();
    router.push(idea ? { pathname: '/project-new', params: { icon: idea[0], name: idea[1] } } : '/project-new');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: dock }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.goldBright} />}>
        <View style={{ backgroundColor: theme.heroBg, paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T weight="bold" accessibilityRole="header" style={{ flex: 1, color: theme.heroText, fontSize: 24 }}>{PROJECTS_TEXT.title}</T>
            {view?.hero.new_button ? (
              <Pressable
                accessibilityRole="button" onPress={() => startNew()}
                style={({ pressed }) => ({
                  minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center',
                  backgroundColor: theme.gold, opacity: pressed ? 0.75 : 1,
                })}>
                <T weight="bold" style={{ color: '#1A1407', fontSize: 14 }}>{NEW_TEXT.newButton}</T>
              </Pressable>
            ) : null}
          </View>
          {view?.hero.summary ? (
            <View
              accessible
              style={{
                marginTop: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18,
                backgroundColor: 'rgba(255, 255, 255, 0.06)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)',
              }}>
              <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{view.hero.summary.name}</T>
              <T
                weight="bold"
                style={{ color: view.hero.summary.over ? '#F2A0A8' : '#E0B84A', fontSize: 22, marginVertical: 2, fontVariant: ['tabular-nums'] }}>
                {view.hero.summary.main}
              </T>
              {view.hero.summary.sub ? <T style={{ color: theme.heroTextMuted, fontSize: 13 }}>{view.hero.summary.sub}</T> : null}
            </View>
          ) : null}
          {view?.hero.count ? <T style={{ color: theme.heroTextMuted, fontSize: 15, marginTop: 6 }}>{view.hero.count}</T> : null}
          <T style={{ color: theme.heroTextMuted, fontSize: 13, marginTop: 6, opacity: 0.85 }}>{PROJECTS_TEXT.note}</T>
        </View>

        {offline ? <OfflineNote theme={theme} /> : null}
        {state.kind === 'loading' ? <ScreenSkeleton theme={theme} /> : null}
        {state.kind === 'error' ? <ErrorState theme={theme} message={state.message} onRetry={retry} /> : null}
        {view ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 8 }}>
            {view.tiles.length ? (
              <View accessibilityLabel={PROJECTS_TEXT.active} style={{ gap: 8 }}>
                {view.tiles.map((tile) => <Tile key={tile.id} theme={theme} tile={tile} onOpen={() => open(tile.href)} />)}
              </View>
            ) : (
              <Invite theme={theme} title={view.finished.length ? NEW_TEXT.another : NEW_TEXT.first} onStart={startNew} />
            )}
            {view.finished.length ? (
              <View style={{ marginTop: view.tiles.length ? 10 : 0, gap: 8 }}>
                <T weight="semibold" accessibilityRole="header" style={{ color: theme.textMuted, fontSize: 15, marginHorizontal: 2, marginBottom: 2 }}>
                  {PROJECTS_TEXT.finished}
                </T>
                {view.finished.map((p) => (
                  <Pressable
                    key={p.href} accessibilityRole="link" accessibilityLabel={[p.name, p.sum].filter(Boolean).join(', ')}
                    onPress={() => open(p.href)}
                    style={({ pressed }) => [card(theme), {
                      flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1,
                    }]}>
                    <T numberOfLines={2} style={{ flex: 1, fontSize: 15 }}>{p.icon} {p.name}</T>
                    {p.sum ? <T ltr style={{ color: theme.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{p.sum}</T> : null}
                    <Onward color={theme.textMuted} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** No active project: not "there's nothing", an invitation to start, with ideas. */
function Invite({ theme, title, onStart }: { theme: Theme; title: string; onStart: (idea?: [string, string]) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${title}. ${NEW_TEXT.inviteSub}`} onPress={() => onStart()}
        style={({ pressed }) => [card(theme), {
          flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14,
          borderStyle: 'dashed', borderWidth: 1.5, borderColor: theme.gold, transform: [{ scale: pressed ? 0.985 : 1 }],
        }]}>
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.goldDim }}>
          <T weight="bold" style={{ color: theme.goldText, fontSize: 22 }}>＋</T>
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold" style={{ fontSize: 16 }}>{title}</T>
          <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{NEW_TEXT.inviteSub}</T>
        </View>
      </Pressable>
      <T weight="semibold" accessibilityRole="header" style={{ color: theme.textMuted, fontSize: 15, marginHorizontal: 2, marginTop: 8 }}>
        {NEW_TEXT.ideas}
      </T>
      {IDEAS.map((idea, i) => (
        <Pressable
          key={idea[1]} accessibilityRole="button" accessibilityLabel={`${idea[1]}, ${NEW_TEXT.ideaSub}`} onPress={() => onStart(idea)}
          style={({ pressed }) => [card(theme), { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.tint[i % 4] }}>
            <T style={{ fontSize: 20 }}>{idea[0]}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T weight="bold" style={{ fontSize: 16 }}>{idea[1]}</T>
            <T style={{ color: theme.textMuted, fontSize: 13 }}>{NEW_TEXT.ideaSub}</T>
          </View>
          <Onward color={theme.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** A project's tile: the whole tile opens it, and its + adds a transaction into it. */
function Tile({ theme, tile, onOpen }: { theme: Theme; tile: ProjectTile; onOpen: () => void }) {
  const tx = useTx();
  const numbers = tile.numbers ? `${tile.numbers.lead} ${tile.numbers.amount} ${tile.numbers.tail}` : null;
  const label = [tile.name, tile.pct !== null ? `${tile.pct}%` : null, tile.description, numbers, tile.over_tag,
    tile.personal ? PROJECTS_TEXT.personal : null, tile.savings ? PROJECTS_TEXT.savings : null, tile.last]
    .filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="link" accessibilityLabel={label} onPress={onOpen}
      style={({ pressed }) => [card(theme), {
        flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      }]}>
      <View
        style={{
          width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
          backgroundColor: theme.tint[tile.tint % 4] ?? theme.input,
        }}>
        <T style={{ fontSize: 20 }}>{tile.icon}</T>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <T weight="bold" numberOfLines={2} style={{ flex: 1, fontSize: 16 }}>{tile.name}</T>
          {tile.pct !== null ? (
            <T weight="bold" style={{ fontSize: 15, color: tile.over ? theme.expense : theme.goldText, fontVariant: ['tabular-nums'] }}>
              {tile.pct}%
            </T>
          ) : null}
        </View>
        {tile.description ? <T numberOfLines={2} style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{tile.description}</T> : null}
        {tile.numbers ? (
          <T style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>
            {tile.numbers.lead} <T weight="bold" style={{ color: theme.text, fontSize: 13 }}>{tile.numbers.amount}</T> {tile.numbers.tail}
          </T>
        ) : null}
        {tile.bar ? (
          <View style={{ height: 5, marginTop: 7, borderRadius: 3, backgroundColor: theme.track, overflow: 'hidden' }}>
            <View
              style={{
                height: 5, borderRadius: 3, width: `${Math.min(100, Math.max(0, tile.bar.width))}%`,
                backgroundColor: tile.bar.kind === 'danger' ? theme.expense : tile.bar.kind === 'saving' ? theme.income : theme.gold,
              }}
            />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            {tile.over_tag ? <Tag theme={theme} text={tile.over_tag} over /> : null}
            {tile.personal ? <Tag theme={theme} text={`🔒 ${PROJECTS_TEXT.personal}`} /> : null}
            {tile.savings ? <Tag theme={theme} text={PROJECTS_TEXT.savings} /> : null}
            {tile.last ? <T style={{ color: theme.textMuted, fontSize: 12 }}>{tile.last}</T> : null}
          </View>
          <Pressable
            accessibilityRole="button" accessibilityLabel={tile.add_label} hitSlop={5}
            onPress={() => { tick(); tx.openAdd({ projectId: tile.id }); }}
            style={({ pressed }) => ({
              width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.bg, transform: [{ scale: pressed ? 0.94 : 1 }],
            })}>
            <T weight="semibold" style={{ color: theme.goldText, fontSize: 20, lineHeight: 24 }}>＋</T>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function Tag({ theme, text, over }: { theme: Theme; text: string; over?: boolean }) {
  return (
    <View style={{ borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: over ? 'rgba(184, 58, 75, 0.12)' : theme.track }}>
      <T weight={over ? 'semibold' : 'regular'} style={{ fontSize: 11, color: over ? theme.expense : theme.textSoft }}>{text}</T>
    </View>
  );
}
