/**
 * "תצוגה" (the site's `theme.js` and the display group of `settings.js`): the
 * look, light, dark or as the phone is, and the text size. Kept on this phone,
 * not for the family: whoever likes dark doesn't force it on their partner.
 * The same names as the site's `localStorage` (`sf_theme`, `sf_text_size`).
 *
 * Unlike `prefs.ts`, kept when someone signs out: it belongs to the phone.
 * Light and the regular size until something else is chosen, as on the site.
 */

export type ThemeChoice = 'light' | 'dark' | 'auto';
export type TextSize = 'normal' | 'large' | 'xlarge';

export const THEME_KEY = 'sf_theme';
export const SIZE_KEY = 'sf_text_size';

export const DISPLAY_TEXT = {
  title: 'תצוגה',
  look: 'מראה',
  themes: [
    { key: 'light', label: 'בהיר' },
    { key: 'dark', label: 'כהה' },
    { key: 'auto', label: 'לפי הטלפון' },
  ] as { key: ThemeChoice; label: string }[],
  size: 'גודל טקסט',
  sizes: [
    { key: 'normal', label: 'רגיל' },
    { key: 'large', label: 'גדול' },
    { key: 'xlarge', label: 'גדול מאוד' },
  ] as { key: TextSize; label: string }[],
};

/** What was stored, or light: anything else (nothing, an old value) is light. */
export function readTheme(raw: string | null | undefined): ThemeChoice {
  return raw === 'dark' || raw === 'auto' ? raw : 'light';
}

export function readSize(raw: string | null | undefined): TextSize {
  return raw === 'large' || raw === 'xlarge' ? raw : 'normal';
}

/** What the phone is told: a colour, or to follow its own setting. */
export function schemeFor(choice: ThemeChoice): 'light' | 'dark' | 'unspecified' {
  return choice === 'auto' ? 'unspecified' : choice;
}

/** The site's `html[data-text-size]`: 112.5% and 125%. */
export function textScale(size: TextSize): number {
  return size === 'xlarge' ? 1.25 : size === 'large' ? 1.125 : 1;
}
