import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

import { screens } from '../../lib/cache';
import { tick } from '../../lib/haptics';
import { addTarget, PROJECTS_PATH, type ProjectsList } from '../../lib/projects';
import { tabTop } from '../../lib/tabTop';
import { useTheme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { DOCK_GAP, DOCK_HEIGHT, FAB_SIZE } from '../../ui/kit';
import { T } from '../../ui/T';
import { GoldBlock } from '../../ui/Top';

/** The five places, in the site's order and with its icons (`base.html`, `.bottom-nav`). */
const PLACES: Record<string, { label: string; icon: ReactNode }> = {
  index: {
    label: 'בית',
    icon: (
      <>
        <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <Polyline points="9 22 9 12 15 12 15 22" />
      </>
    ),
  },
  month: {
    label: 'החודש',
    icon: (
      <>
        <Rect x="3" y="4" width="18" height="18" rx="2" />
        <Line x1="16" y1="2" x2="16" y2="6" />
        <Line x1="8" y1="2" x2="8" y2="6" />
        <Line x1="3" y1="10" x2="21" y2="10" />
      </>
    ),
  },
  months: {
    label: 'השוואה',
    icon: (
      <>
        <Line x1="18" y1="20" x2="18" y2="10" />
        <Line x1="12" y1="20" x2="12" y2="4" />
        <Line x1="6" y1="20" x2="6" y2="14" />
      </>
    ),
  },
  projects: {
    label: 'פרויקטים',
    icon: (
      <>
        <Circle cx="12" cy="12" r="9" />
        <Circle cx="12" cy="12" r="5" />
        <Circle cx="12" cy="12" r="1" />
      </>
    ),
  },
  settings: {
    label: 'הגדרות',
    icon: (
      <>
        <Line x1="4" y1="7" x2="14" y2="7" />
        <Circle cx="17" cy="7" r="2.4" />
        <Line x1="20" y1="17" x2="10" y2="17" />
        <Circle cx="7" cy="17" r="2.4" />
      </>
    ),
  },
};

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs
      tabBar={(props) => <Dock {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.bg }, animation: 'fade' }}>
      {Object.keys(PLACES).map((name) => (
        <Tabs.Screen key={name} name={name} options={{ title: PLACES[name].label }} />
      ))}
    </Tabs>
  );
}

/**
 * The site's floating capsule, and the + beside it: they sit over the screen,
 * and screens leave room for them.
 */
function Dock({ state, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tx = useTx();
  return (
    // The same distance from both edges, so nothing here names a side; the
    // capsule comes first and the + after it, at the row's end
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute', bottom: insets.bottom + DOCK_GAP, left: 16, right: 16, height: DOCK_HEIGHT,
        // Stated here too: the bar is drawn outside the screens' own tree
        direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: 12,
      }}>
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1, height: DOCK_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6,
          backgroundColor: theme.dock, borderRadius: 24, borderWidth: 1, borderColor: theme.dockBorder,
          shadowColor: '#785F1E', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
          elevation: 12,
        }}>
        {state.routes.map((route, index) => {
          const place = PLACES[route.name];
          if (!place) return null;
          const active = state.index === index;
          const color = active ? theme.goldText : theme.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={place.label}
              onPress={() => {
                tick();
                // The tab one is on: its screen goes back to its top
                if (active) tabTop(route.name);
                else navigateToTab(route.key);
              }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: DOCK_HEIGHT, gap: 3 }}>
              {({ pressed }) => (
                <>
                  {/* The active tab is marked by its gold colour only (Ivory) */}
                  <View style={{ height: 24, justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                    <Svg
                      width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9}
                      strokeLinecap="round" strokeLinejoin="round">
                      {place.icon}
                    </Svg>
                  </View>
                  <T weight={active ? 'semibold' : 'medium'} numberOfLines={1} style={{ color, fontSize: 11 }}>
                    {place.label}
                  </T>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button" accessibilityLabel="הוספת עסקה חדשה"
        onPress={() => {
          tick();
          // On the projects with one active project, + adds into it (the site's `single_id`)
          const project = state.routes[state.index]?.name === 'projects' ? addTarget(screens.peek<ProjectsList>(PROJECTS_PATH)) : null;
          tx.openAdd(project ? { projectId: project } : undefined);
        }}
        style={({ pressed }) => ({
          width: FAB_SIZE, height: DOCK_HEIGHT, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
          transform: [{ scale: pressed ? 0.94 : 1 }],
          shadowColor: '#B0872A', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 12,
        })}>
        <GoldBlock theme={theme} width={FAB_SIZE} height={DOCK_HEIGHT} radius={24} />
        <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <Line x1="12" y1="5" x2="12" y2="19" />
          <Line x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      </Pressable>
    </View>
  );
}
