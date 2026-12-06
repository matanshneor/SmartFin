/**
 * The first screens of a new account (the site's `onboarding.html` and
 * `js/onboarding.js`): a new family or joining one by its code; for a new
 * family its name and its categories; then the invitation. Whoever joined a
 * family that is still being set up waits.
 *
 * Every sentence is the site's, and every decision is here; the screen is
 * `app/onboarding.tsx`. The wording and the two steps are Matan's, 6.12.2026:
 * one heading a screen, no examples inside fields, and no "whose is it" step
 * (a new family starts with all three on; the server sets that).
 */
import type { Kind } from './tx';

/** `GET /api/screens/onboarding`. */
export type OnboardingView = {
  /** Who opened the family and has not finished setting it up; this account waits. */
  waiting_for: string | null;
  family_name: string;
  invite_code: string;
  /** The starter set, all of it chosen at first. */
  default_categories: StarterCategory[];
};

export type StarterCategory = { name: string; icon: string; type: Kind };

/** A category of the wizard: one of the starter set or one added here, chosen or not. */
export type Chip = StarterCategory & { key: string; on: boolean };

export type Step = 'choice' | 'join' | 'name' | 'categories' | 'invite' | 'waiting';

export const ONBOARDING_TEXT = {
  app: 'SmartFin+\u200e',
  waitingTitle: 'הצטרפתם בהצלחה',
  refresh: 'רענון',
  choiceTitle: 'איך תרצו להתחיל?',
  createTitle: 'משפחה חדשה',
  createSub: 'פותחים תקציב ומזמינים את בני המשפחה',
  joinTitle: 'הצטרפות למשפחה קיימת',
  joinSub: 'עם קוד הזמנה שקיבלתם',
  codeTitle: 'קוד ההזמנה',
  codeSub: 'הזינו את הקוד שקיבלתם בהזמנה למשפחה',
  codeMissing: 'הקוד לא נמצא או שפג תוקפו — בקשו ממנהל המשפחה קוד חדש',
  needCode: 'נא להזין את קוד ההזמנה',
  join: 'הצטרפות',
  joinFailed: 'ההצטרפות נכשלה — נסו שוב',
  back: 'חזרה',
  next: 'המשך',
  nameTitle: 'שם המשפחה',
  needName: 'נא להזין שם למשפחה',
  categoriesTitle: 'הקטגוריות שלכם',
  tabs: { expense: 'הוצאות', income: 'הכנסות', savings: 'חיסכון' } satisfies Record<Kind, string>,
  newTitle: 'קטגוריה חדשה',
  newName: 'שם',
  newIcon: 'אייקון',
  add: 'הוספה',
  needCategory: 'נא לבחור לפחות קטגוריה אחת',
  finish: 'סיום',
  saveFailed: 'שמירת הקטגוריות נכשלה — נסו שוב',
  readyTitle: 'הכל מוכן',
  readySub: 'הזמינו את בני המשפחה עם הקוד הזה',
  share: 'שליחה',
  enter: 'כניסה',
  signOut: 'התנתקות',
  loadFailed: 'לא הצלחנו לטעון — נסו לרענן',
};

export const DEFAULT_ICON = '🏷';

/** "אתם במשפחה של אור, ואור עדיין באמצע ההגדרה…". */
export function waitingText(who: string): string {
  return `אתם במשפחה של ${who}, ו${who} עדיין באמצע ההגדרה הראשונית. ברגע שזה יסתיים תראו כאן את התקציב המשותף — אין מה לעשות בינתיים.`;
}

/** The starter set as the wizard's categories, all of them chosen. */
export function firstChips(defaults: StarterCategory[]): Chip[] {
  return defaults.map((c, i) => ({ ...c, key: `d${i}`, on: true }));
}

/** One category chosen or no longer chosen. */
export function toggleChip(chips: Chip[], key: string): Chip[] {
  return chips.map((c) => (c.key === key ? { ...c, on: !c.on } : c));
}

/** A category of the family's own, added chosen; `null` when it has no name. */
export function addChip(chips: Chip[], type: Kind, name: string, icon: string): Chip[] | null {
  const clean = name.trim();
  if (!clean) return null;
  return [...chips, { name: clean, icon: icon.trim() || DEFAULT_ICON, type, key: `n${chips.length}`, on: true }];
}

/** Above each grid, so whoever taps to "choose" sees the number go down (Matan, 31.10). */
export function countText(chips: Chip[], type: Kind): { text: string; empty: boolean } {
  const all = chips.filter((c) => c.type === type);
  const on = all.filter((c) => c.on).length;
  if (on === all.length) return { text: `כל ${all.length} הקטגוריות נבחרו`, empty: on === 0 };
  if (on === 0) return { text: 'לא נבחרה אף קטגוריה — לחצו על קטגוריה כדי להחזיר אותה', empty: true };
  return { text: `נבחרו ${on} מתוך ${all.length}`, empty: false };
}

/** The site asks the preview only once a code could be whole: six letters or digits. */
export const codeReady = (code: string) => code.replace(/[^A-Za-z0-9]/g, '').length >= 6;

/** Under the code: which family it is, or that there is none. */
export const previewText = (found: boolean, name?: string) =>
  found && name ? `מצטרפים ל: ${name}` : ONBOARDING_TEXT.codeMissing;

/**
 * What `POST /api/onboarding/complete` is sent: the name and the chosen
 * categories. Whose is whose is not asked any more; the server turns all three on.
 */
export function completeBody(familyName: string, chips: Chip[]) {
  return {
    family_name: familyName.trim(),
    categories: chips.filter((c) => c.on).map(({ name, icon, type }) => ({ name, icon, type })),
  };
}

/** The two lines of the new family's steps; none for the other screens. */
export function stepNumber(step: Step): 1 | 2 | null {
  return step === 'name' ? 1 : step === 'categories' ? 2 : null;
}

/** Where "חזרה" leads from a screen, or `null` where there is nowhere to go back to. */
export function backFrom(step: Step): Step | null {
  return step === 'join' || step === 'name' ? 'choice' : step === 'categories' ? 'name' : null;
}

/** "התנתקות" shows only where nothing has been started yet, and where there is no other way out. */
export const canSignOut = (step: Step) => step === 'choice' || step === 'waiting';
