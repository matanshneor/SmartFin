import { Rubik_400Regular, Rubik_500Medium, Rubik_600SemiBold, Rubik_700Bold, useFonts } from '@expo-google-fonts/rubik';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Sentry from '@sentry/react-native';

import { AuthProvider, useAuth } from '../lib/auth';
import { crashOptions } from '../lib/crashes';
import { loadLock } from '../lib/lockStore';
import { loadSeen, markSeen } from '../lib/seen';
import { useTheme } from '../theme';
import { TxProvider } from '../tx/TxProvider';
import { LockGate } from '../ui/LockGate';
import { NotificationTaps } from '../ui/NotificationTaps';
import { OverlayProvider } from '../ui/overlays';
import { T } from '../ui/T';

// Crash reports (`lib/crashes.ts`): off without a DSN and in development
const crashes = crashOptions(process.env.EXPO_PUBLIC_SENTRY_DSN, __DEV__);
if (crashes) Sentry.init(crashes as Sentry.ReactNativeOptions);

SplashScreen.preventAutoHideAsync();
// Light or dark is the phone's own (`userInterfaceStyle: automatic`), and so
// is the text size (`ui/T.tsx`): the app has no setting of its own (Matan, 7.12)

export default Sentry.wrap(RootLayout);

function RootLayout() {
  const [fontsReady] = useFonts({ Rubik_400Regular, Rubik_500Medium, Rubik_600SemiBold, Rubik_700Bold });
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <OverlayProvider>
          <TxProvider>
            <Screens fontsReady={fontsReady} />
          </TxProvider>
        </OverlayProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Screens({ fontsReady }: { fontsReady: boolean }) {
  const { status, update } = useAuth();
  const theme = useTheme();
  // Whether this phone has been signed in on before, and whether it is locked:
  // read before the first screen is chosen
  const [seenRead, setSeenRead] = useState(false);
  useEffect(() => {
    Promise.all([loadSeen(), loadLock()]).finally(() => setSeenRead(true));
  }, []);
  useEffect(() => {
    if (seenRead && status === 'signed-in') markSeen();
  }, [seenRead, status]);
  const ready = fontsReady && seenRead && status !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (update) return <UpdateRequired message={update.message} storeUrl={update.storeUrl} />;

  return (
    // The app is in Hebrew on every phone: the whole tree is laid out
    // right-to-left, whatever the phone's language
    <View style={{ flex: 1, direction: 'rtl', backgroundColor: theme.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
        <Stack.Protected guard={status === 'signed-in'}>
          <Stack.Screen name="(tabs)" />
          {/* Rises a little and fades in over the month, as on the site */}
          <Stack.Screen name="transactions" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="search" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="project/[id]" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="project-new" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="import" options={{ animation: 'fade_from_bottom' }} />
          {/* A new family's first screen: no swipe back, there is nothing behind it */}
          <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
          {/* No swipe back: leaving with changes not saved asks first, from its own buttons */}
          <Stack.Screen name="project-edit/[id]" options={{ animation: 'fade_from_bottom', gestureEnabled: false }} />
          {/* A sheet over the month screen, which stays in sight behind it; the sheet slides by itself */}
          <Stack.Screen
            name="budgets"
            options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* The same, over the comparison */}
          <Stack.Screen
            name="category-month"
            options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* "הצבע שלי", over the settings */}
          <Stack.Screen
            name="member-color"
            options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* A category's name and icon, over the settings' categories */}
          <Stack.Screen
            name="category-edit"
            options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* A month's summary or a year's, over whichever screen opened it */}
          <Stack.Screen
            name="recap"
            options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }}
          />
        </Stack.Protected>
        <Stack.Protected guard={status === 'guest'}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        {/* An invitation link (`/join/<code>`): for whoever opens it, signed in or not */}
        <Stack.Screen name="join/[code]" options={{ animation: 'none' }} />
      </Stack>
      {status === 'signed-in' ? <NotificationTaps /> : null}
      {/* Last, so it stands over everything */}
      {status === 'signed-in' ? <LockGate /> : null}
    </View>
  );
}

function UpdateRequired({ message, storeUrl }: { message: string; storeUrl: string | null }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, direction: 'rtl', justifyContent: 'center', padding: 28, gap: 20, backgroundColor: theme.bg }}>
      <StatusBar style="auto" />
      <T weight="bold" center style={{ fontSize: 22 }}>
        {message}
      </T>
      {storeUrl ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => Linking.openURL(storeUrl)}
          style={{ backgroundColor: theme.button, borderRadius: 16, paddingVertical: 16 }}>
          <T weight="bold" center style={{ color: theme.buttonText, fontSize: 17 }}>
            לעדכון בחנות
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}
