/**
 * The first screen of a new account (the site's `onboarding.html` and
 * `js/onboarding.js`): a new family or joining one by its code; for a new
 * family its name, whose transactions are whose, and its categories; then the
 * invitation. Whoever joined a family that is still being set up waits.
 *
 * Every sentence is the site's, and every decision is here; the screen is
 * `app/onboarding.tsx`.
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

export type Attribution = Record<Kind, boolean>;

export type Step = 'choice' | 'join' | 'name' | 'track' | 'categories' | 'invite' | 'waiting';

export const ONBOARDING_TEXT = {
  app: 'SmartFin+\u200e',
  tagline: 'בואו נגדיר את המשפחה שלכם',
  taglineWaiting: 'אתם בפנים',
  waitingTitle: 'הצטרפתם בהצלחה',
  refresh: 'רענון',
  welcomeTitle: 'ברוכים הבאים ל-SmartFin+\u200e',
  welcomeSub: 'איך תרצו להתחיל?',
  createTitle: 'פותחים משפחה חדשה',
  createSub: 'נגדיר שם, קטגוריות, ונקבל קוד להזמנת בני המשפחה',
  joinTitle: 'מצטרפים למשפחה קיימת',
  joinSub: 'קיבלתם קוד הזמנה מבן משפחה? זה המקום',
  codeTitle: 'מה הקוד שקיבלתם?',
  codeSub: 'קוד בן 6 תווים שמופיע אצל בן המשפחה שהזמין אתכם, תחת הגדרות ← המשפחה שלי.',
  codeLabel: 'קוד הזמנה',
  codePlaceholder: 'לדוגמה: K4F2QX',
  codeMissing: 'הקוד לא נמצא או שפג תוקפו — בקשו ממנהל המשפחה קוד חדש',
  needCode: 'נא להזין את קוד ההזמנה',
  join: 'הצטרפות',
  joining: 'מצטרפים…',
  joinFailed: 'ההצטרפות נכשלה — נסו שוב',
  back: 'חזרה',
  next: 'המשך',
  nameTitle: 'איך קוראים למשפחה שלכם?',
  nameSub: 'השם הזה יופיע בראש דף ההגדרות ובכל האפליקציה',
  nameLabel: 'שם המשפחה',
  namePlaceholder: 'לדוגמה: משפחת כהן',
  needName: 'נא להזין שם למשפחה',
  trackTitle: 'איך תרצו לעקוב?',
  trackSub: 'במחלקות שתפעילו תוכלו לסמן "של מי" כל עסקה — ולראות חלוקה בין בני המשפחה. אפשר לשנות הכל בכל רגע דרך ההגדרות.',
  track: {
    expense: { label: 'שיוך הוצאות', note: 'מי הוציא — בן משפחה מסוים או הוצאה משותפת' },
    income: { label: 'שיוך הכנסות', note: 'משכורת של מי נכנסה' },
    savings: { label: 'שיוך חיסכון', note: 'רוב המשפחות חוסכות ביחד — כבוי כברירת מחדל' },
  } satisfies Record<Kind, { label: string; note: string }>,
  categoriesTitle: 'הקטגוריות שלכם',
  legend: [
    'כל המסומנות כבר נבחרו',
    'לא צריכים קטגוריה? לחצו עליה כדי להוריד',
    'אפשר להוסיף משלכם, ולשנות הכל אחר כך בהגדרות',
  ],
  tabs: { expense: 'הוצאות', income: 'הכנסות', savings: 'חיסכון' } satisfies Record<Kind, string>,
  newPlaceholder: 'קטגוריה חדשה',
  newLabel: 'שם קטגוריה חדשה',
  iconLabel: 'אייקון',
  add: 'הוספה',
  needCategory: 'נא לבחור לפחות קטגוריה אחת',
  finish: 'סיום והתחלה',
  saving: 'שומר…',
  saveFailed: 'שמירת הקטגוריות נכשלה — נסו שוב',
  readyTitle: 'הכל מוכן',
  readySub: 'המשפחה שלכם מוגדרת. אפשר להזמין עכשיו בני משפחה — כל מי שנרשם עם הקוד הזה יצטרף אליכם ויראה את אותם הנתונים — או לעשות זאת מאוחר יותר דרך ההגדרות.',
  codeYours: 'קוד ההזמנה שלכם',
  share: 'שליחת ההזמנה',
  toApp: 'לאפליקציה',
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

/** What `POST /api/onboarding/complete` is sent: the name, the chosen categories and whose is whose. */
export function completeBody(familyName: string, chips: Chip[], attribution: Attribution) {
  return {
    family_name: familyName.trim(),
    categories: chips.filter((c) => c.on).map(({ name, icon, type }) => ({ name, icon, type })),
    owner_attribution: { ...attribution },
  };
}

/** Whose is whose at first, as on the site: expenses and income, not savings. */
export const FIRST_ATTRIBUTION: Attribution = { expense: true, income: true, savings: false };

/** The three dots of the new family's steps; none for the other screens. */
export function stepNumber(step: Step): 1 | 2 | 3 | null {
  return step === 'name' ? 1 : step === 'track' ? 2 : step === 'categories' ? 3 : null;
}
