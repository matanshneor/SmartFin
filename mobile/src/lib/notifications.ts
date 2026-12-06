/**
 * Notifications, the phone's side: asking the phone's permission, the
 * device's token, and telling the server which device to send to
 * (`POST /api/push/app-device`). The words and the checks are `lib/push.ts`.
 *
 * Whether notifications are on for this phone is kept here as the token that
 * was registered (`sf_push_token`): on when there is one and the phone still
 * allows notifications. Signing out forgets it, here and on the server, so
 * the next person on this phone gets nothing of the one before.
 *
 * Only a build from the store (or TestFlight) on a real phone gets a token:
 * a simulator and the browser answer "not supported".
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Api } from './api';
import { isPushToken, PUSH_TEXT } from './push';

const KEY = 'sf_push_token';
const TOKEN_WAIT_MS = 15000;

export const pushSupported = Platform.OS === 'ios' || Platform.OS === 'android';

if (pushSupported) {
  // A notification that arrives while the app is open is still shown
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });
}

/** Thrown with a sentence to show as it is. */
export class PushProblem extends Error {}

async function kept(): Promise<string | null> {
  try {
    const value = await SecureStore.getItemAsync(KEY);
    return isPushToken(value) ? value : null;
  } catch {
    return null;
  }
}

async function deviceToken(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  let data: string | null;
  try {
    // A simulator never answers, and neither does a phone with no reception
    data = await Promise.race([
      Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined).then((token) => token.data),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TOKEN_WAIT_MS)),
    ]);
  } catch {
    // A build with no push entitlement
    throw new PushProblem(PUSH_TEXT.unsupported);
  }
  if (data === null) throw new PushProblem(PUSH_TEXT.failed);
  if (isPushToken(data)) return data;
  throw new PushProblem(PUSH_TEXT.unsupported);
}

/** Whether this phone gets notifications now. */
export async function pushIsOn(): Promise<boolean> {
  if (!pushSupported || !(await kept())) return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Asks the phone (its own window, the first time), and registers the device. */
export async function turnPushOn(api: Api): Promise<void> {
  if (!pushSupported) throw new PushProblem(PUSH_TEXT.unsupported);
  let allowed = (await Notifications.getPermissionsAsync()).granted;
  if (!allowed) allowed = (await Notifications.requestPermissionsAsync()).granted;
  if (!allowed) throw new PushProblem(PUSH_TEXT.denied);
  const token = await deviceToken();
  await api.post('/api/push/app-device', { token });
  await SecureStore.setItemAsync(KEY, token).catch(() => {});
}

/** The server forgets this device; the phone's own permission stays as it is. */
export async function turnPushOff(api: Api): Promise<void> {
  const token = await kept();
  if (token) await api.post('/api/push/unsubscribe', { endpoint: token });
  await SecureStore.deleteItemAsync(KEY).catch(() => {});
}

/**
 * On opening the app: the token can change (a restored phone, a reinstall),
 * so a phone with notifications on registers the one it has now. Quiet: a
 * failure here is tried again at the next opening.
 */
export async function refreshPush(api: Api): Promise<void> {
  try {
    if (!(await pushIsOn())) return;
    const token = await deviceToken();
    await api.post('/api/push/app-device', { token });
    await SecureStore.setItemAsync(KEY, token);
  } catch {
    // Next time
  }
}

/** Signing in or out: this phone's choice belonged to whoever was here. */
export function forgetPush(): void {
  if (pushSupported) SecureStore.deleteItemAsync(KEY).catch(() => {});
}
