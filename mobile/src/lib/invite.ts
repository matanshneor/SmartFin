/**
 * An invitation that arrived as a link (`https://smartfinplus.com/join/<code>`,
 * opened by the phone in the app instead of the browser).
 *
 * The link's screen (`app/join/[code].tsx`) sends someone with no account to
 * the sign-in screen, the code with its address. For someone signed in it
 * holds the code here, and the screen that uses it takes it, once: the
 * settings (joining another family) or a new account's first screen. As on
 * the site, nothing is joined by the link itself: the code is filled in, and
 * the tap is theirs.
 */
import { useEffect } from 'react';

/** As the server's `_clean_invite`: letters and digits only, up to 12, upper-case. */
export function cleanInvite(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase() : '';
}

let held = '';
const waiting = new Set<() => void>();

/** Keeps the code for the screen that will use it; what is not a code is dropped. */
export function holdInvite(raw: unknown): boolean {
  const code = cleanInvite(raw);
  if (!code) return false;
  held = code;
  for (const tell of [...waiting]) tell();
  return true;
}

/** The held code, and it is held no more. */
export function takeInvite(): string {
  const code = held;
  held = '';
  return code;
}

/** Signing in or out: an invitation was for whoever was here. */
export function forgetInvite(): void {
  held = '';
}

/**
 * `use(code)` with a held invitation, now or when one arrives, while `ready`.
 * A screen that is not ready leaves the code for the one that is.
 */
export function useInvite(ready: boolean, use: (code: string) => void): void {
  useEffect(() => {
    if (!ready) return;
    const look = () => {
      const code = takeInvite();
      if (code) use(code);
    };
    look();
    waiting.add(look);
    return () => {
      waiting.delete(look);
    };
    // `use` only sets state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}
