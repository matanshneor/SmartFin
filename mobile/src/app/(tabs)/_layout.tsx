import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';

import { screens } from '../../lib/cache';
import { tick } from '../../lib/haptics';
import { addTarget, PROJECTS_PATH, type ProjectsList } from '../../lib/projects';
import { useTheme } from '../../theme';
import { useTx } from '../../tx/TxProvider';
import { DOCK_GAP, DOCK_HEIGHT, FAB_SIZE } from '../../ui/kit';
import { T } from '../../ui/T';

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
        <Path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <Path d="M22 12A10 10 0 0 0 12 2v10z" />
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
        <Circle cx="12" cy="12" r="3" />
        <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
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
        position: 'absolute', bottom: insets.bottom + DOCK_GAP, left: 14, right: 14, height: DOCK_HEIGHT,
        // Stated here too: the bar is drawn outside the screens' own tree
        direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: 12,
      }}>
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1, height: DOCK_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6,
          backgroundColor: theme.dock, borderRadius: DOCK_HEIGHT / 2, borderWidth: 1, borderColor: theme.dockBorder,
          shadowColor: '#1F1808', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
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
                if (active) return;
                tick();
                navigateToTab(route.key);
              }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: DOCK_HEIGHT, gap: 2 }}>
              {({ pressed }) => (
                <>
                  <View
                    style={{
                      width: 40, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: active ? theme.goldDim : 'transparent',
                      transform: [{ scale: pressed ? 0.94 : 1 }],
                    }}>
                    <Svg
                      width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}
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
          width: FAB_SIZE, height: FAB_SIZE, borderRadius: FAB_SIZE / 2, alignItems: 'center', justifyContent: 'center',
          backgroundColor: theme.button, transform: [{ scale: pressed ? 0.92 : 1 }],
          shadowColor: '#A67C00', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12,
        })}>
        <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <Line x1="12" y1="5" x2="12" y2="19" />
          <Line x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      </Pressable>
    </View>
  );
}
