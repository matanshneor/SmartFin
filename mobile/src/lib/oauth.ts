/** Pure helpers for Sign in with Apple / Google (8.12.2026), kept apart from the native modules so they can be tested. */

/** The person's first and last name from Apple's answer, or ''. */
export function appleName(full: { givenName?: string | null; familyName?: string | null } | null | undefined): string {
  return [full?.givenName, full?.familyName].map((part) => (part ?? '').trim()).filter(Boolean).join(' ');
}

/** True when the person closed the sheet: not an error worth showing. */
export function appleCancelled(e: unknown): boolean {
  return Boolean(e && typeof e === 'object' && (e as { code?: string }).code === 'ERR_REQUEST_CANCELED');
}

/** A full name into the two fields of the completion screen. The server's placeholder name ('משתמש') counts as none. */
export function splitName(full: string): { first: string; last: string } {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length || (parts.length === 1 && parts[0] === 'משתמש')) return { first: '', last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}
