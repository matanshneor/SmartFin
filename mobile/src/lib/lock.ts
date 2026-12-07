/**
 * The app's own lock (Matan, 7.12): a switch in the settings, off until
 * someone turns it on, kept for this phone only. With it on, the app asks for
 * the face (or the finger) when it is opened, and when it comes back after
 * more than a minute away; the phone's own code is the way in when the face
 * is not recognised.
 */

/** Away for longer than this, the app comes back locked. */
export const LOCK_AFTER_MS = 60_000;

/** Does an app that was away for `awayMs` come back locked? A clock that went backwards locks. */
export function locksOnReturn(awayMs: number): boolean {
  return !(awayMs >= 0 && awayMs <= LOCK_AFTER_MS);
}

/** What the phone can recognise its owner by; `none` when it has no lock of its own. */
export type LockKind = 'face' | 'finger' | 'code' | 'none';

/**
 * From what the phone reports: the kinds of recognition it has (1 a finger,
 * 2 a face, as `expo-local-authentication` numbers them) and whether anything
 * is set up on it at all.
 */
export function lockKind(types: readonly number[], secured: boolean): LockKind {
  if (!secured) return 'none';
  if (types.includes(2)) return 'face';
  if (types.includes(1)) return 'finger';
  return 'code';
}

export const LOCK_TEXT = {
  label: (kind: LockKind) =>
    kind === 'finger' ? 'נעילה בטביעת אצבע' : kind === 'face' ? 'נעילה בזיהוי פנים' : 'נעילה בקוד הטלפון',
  hint: 'נפתחת רק אחרי זיהוי, בטלפון הזה בלבד',
  unavailable: 'קודם צריך להגדיר בטלפון קוד או זיהוי פנים',
  prompt: 'פתיחת SmartFin+',
  cancel: 'ביטול',
  open: (kind: LockKind) =>
    kind === 'finger' ? 'פתיחה בטביעת אצבע' : kind === 'code' ? 'פתיחה בקוד הטלפון' : 'פתיחה בזיהוי פנים',
  signOut: 'התנתקות',
};
