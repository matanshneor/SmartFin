/**
 * Notifications, the part with no phone in it: the words, what a device token
 * looks like, and where a tapped notification leads. The phone's side is
 * `lib/notifications.ts`; the server's is `backend/push.py`.
 */

export const PUSH_TEXT = {
  title: 'התראות',
  label: 'התראות לטלפון',
  hint: 'סיכום שבועי, משכורת שנכנסה, חודש שנסגר ותשלום אחרון',
  on: 'ההתראות הופעלו',
  off: 'ההתראות כובו',
  denied: 'כדי לקבל התראות צריך לאשר אותן בהגדרות הטלפון',
  unsupported: 'המכשיר הזה לא תומך בהתראות',
  failed: 'לא הצלחנו להפעיל התראות — נסו שוב',
  offFailed: 'לא הצלחנו לכבות את ההתראות — נסו שוב',
};

const TOKEN = /^ExponentPushToken\[[A-Za-z0-9_-]{8,200}\]$/;

/** The server keeps only a token of this shape (`push.is_app_token`). */
export function isPushToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN.test(value);
}

/**
 * The address a notification carries (`data.url`, one of the site's own
 * paths), or `null`: what leads there is decided by `lib/links.ts`, as for
 * every address the server sends.
 */
export function notificationAddress(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const url = (data as Record<string, unknown>).url;
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') && url.length <= 200 ? url : null;
}
