/**
 * A tapped notification opens the screen its address names, whether the app
 * was open, in the background or closed. Drawn once, inside the signed-in
 * screens; it shows nothing.
 */
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';

import { useAuth } from '../lib/auth';
import { pushSupported, refreshPush } from '../lib/notifications';
import { notificationAddress } from '../lib/push';
import { useGo } from './go';

export function NotificationTaps() {
  return pushSupported ? <Taps /> : null;
}

function Taps() {
  const { api } = useAuth();
  const go = useGo();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    refreshPush(api);
  }, [api]);

  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const address = notificationAddress(last.notification.request.content.data);
    if (address) go(address);
  }, [last, go]);

  return null;
}
