/**
 * The first screen of a phone that has never signed in (the site's landing
 * page, `landing.html`): the product, one sentence, and the two ways in. A
 * phone that has signed in once opens on the sign-in screen, as a known
 * device does on the site.
 */
export const WELCOME_TEXT = {
  titleTop: 'תקציב אחד',
  titleGold: 'לכל המשפחה',
  lede: 'החודש הזה מתחילים אחרת',
  signup: 'פתיחת חשבון',
  login: 'יש לי כבר חשבון',
};

/** An invitation link goes straight to opening an account, welcome or not. */
export function opensOnWelcome(seen: boolean, hasInvite: boolean): boolean {
  return !seen && !hasInvite;
}

/** How much of the picture's height shows: what is left over the words, never taller than the picture. */
export function shotBox(room: number, shotWidth: number): { width: number; height: number; full: number } {
  const full = Math.round(shotWidth * 1620 / 780);
  return { width: shotWidth, full, height: Math.max(0, Math.min(Math.floor(room), full)) };
}
