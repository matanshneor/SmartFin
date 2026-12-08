/**
 * The settings screen (the site's `settings_view.html` and `settings.js`): what
 * `/api/screens/settings` sends, every sentence the screen says, and the checks
 * each form makes before it asks the server, the same as the site's.
 *
 * The server checks everything again; these only say it before the round trip.
 */

import type { CatLists } from './categories.ts';
import type { RecurringView } from './recurring.ts';
import { count } from './tx.ts';

export const SETTINGS_PATH = '/api/screens/settings';

export type MemberColor = { idx: number; name: string; note: string; taken: boolean; current: boolean };

export type FamilyMember = { initial: string; name: string; email: string; me: boolean; manager: boolean };

export type FamilyView = {
  name: string;
  members: FamilyMember[];
  /** The invite code; `rotate` only for the family's manager. */
  invite: { code: string; expiry: { text?: string; strong?: string } | null; rotate: boolean } | null;
  /** Alone in the family: nothing to leave, only joining another. */
  alone: boolean;
  manager: boolean;
  /** The family's transactions, for the reset's question; `null` when counting failed. */
  tx_count: number | null;
  /** Who the manager may remove; `null` for anyone else, or a family of one. */
  removable: { id: string; name: string }[] | null;
};

export type SettingsView = {
  hero: { name: string; email: string; family: string; initial: string };
  family: FamilyView;
  account: {
    first_name: string; last_name: string; full_name: string; workplace: string;
    email: string; pending_email: string | null; phone: string;
  };
  color: { member: string; swatch: string; options: MemberColor[] };
  /** Whether a transaction of each type asks whose it is ("של מי?"); the family's, not mine. */
  attribution: Record<AttributionType, boolean>;
  categories: CatLists;
  /** `null` when the family has none. */
  recurring: RecurringView;
};

export const SETTINGS_TEXT = {
  title: 'הגדרות',
  details: 'פרטים',
  signIn: 'התחברות',
  nameAndWork: 'שם ומקום עבודה',
  firstName: 'שם פרטי',
  lastName: 'שם משפחה',
  workplace: 'מקום עבודה',
  workplacePlaceholder: 'לדוגמה: אינטל, עצמאי…',
  myColor: 'הצבע שלי',
  myColorSub: 'כך מופיע השם ליד עסקאות ובגרפים',
  myColorHint: 'כך יופיע השם ליד עסקאות ובגרפים',
  colorSaved: 'הצבע נשמר',
  colorFailed: 'שמירת הצבע נכשלה — נסו שוב',
  close: 'סגירה',
  email: 'מייל',
  newEmail: 'מייל חדש',
  emailHint: 'נשלח קישור אישור למייל החדש. המייל יתחלף רק אחרי הלחיצה עליו, ועד אז מתחברים עם הנוכחי.',
  emailSend: 'שליחת קישור אישור',
  emailSent: 'נשלח קישור אישור למייל החדש',
  emailPending: (to: string) =>
    `ממתין לאישור: ${to} — המייל יתחלף אחרי הלחיצה על הקישור שנשלח אליו. אם הגיע מייל אישור גם לכתובת הנוכחית, צריך ללחוץ גם עליו.`,
  phone: 'טלפון',
  noPhone: 'לא הוזן',
  phoneLabel: 'מספר טלפון',
  phoneHint: 'אפשר להתחבר גם עם המספר הזה במקום המייל',
  phoneSaved: 'הטלפון עודכן',
  password: 'סיסמה',
  passwordSub: 'שינוי סיסמת ההתחברות',
  currentPassword: 'סיסמה נוכחית',
  currentPasswordLong: 'הסיסמה הנוכחית',
  newPassword: 'סיסמה חדשה',
  /** Under the field, as on sign-up (the site, 7.12). */
  passwordRules: 'לפחות 8 תווים, עם אותיות וספרות',
  newPasswordConfirm: 'אימות סיסמה חדשה',
  passwordUpdate: 'עדכון הסיסמה',
  passwordUpdating: 'מעדכן…',
  passwordDone: 'הסיסמה עודכנה בהצלחה',
  save: 'שמירה',
  saving: 'שומר…',
  cancel: 'ביטול',
  advanced: 'אפשרויות מתקדמות',
  deleteAccount: 'מחיקת חשבון',
  deleteAccountHint: 'מחיקה לצמיתות של החשבון וכל הנתונים שלו.',
  deleteWarning:
    'המחיקה סופית ואי אפשר לבטל אותה. החשבון וכל הנתונים שלו יימחקו. אם יש עוד בני משפחה, הנתונים המשפחתיים יישארו אצלם, והעסקאות שלכם יסומנו כמשותפות. אם אין, יימחקו גם כל נתוני המשפחה.',
  deletePasswordLabel: 'אישור עם הסיסמה הנוכחית',
  deleteForever: 'מחיקה לצמיתות',
  deleting: 'מוחק…',
  deleteTitle: 'למחוק את החשבון לצמיתות?',
  deleteMessage: 'פעולה זו סופית ולא ניתנת לביטול — כל הנתונים שלך יימחקו.',
  deleteFailed: 'מחיקת החשבון נכשלה',
  workplaceTitle: 'לעדכן גם עסקאות משכורת קודמות?',
  workplaceMessage:
    'שיניתם את מקום העבודה. אפשר לעדכן אותו על כל היסטוריית המשכורות, או רק מהחודש הנוכחי ואילך (עסקאות ישנות יותר ישמרו את מקום העבודה הקודם).',
  workplaceAll: 'כל ההיסטוריה',
  workplaceFuture: 'רק מהחודש הזה',
  profileFailed: 'עדכון הפרטים נכשל',
  phoneFailed: 'עדכון הטלפון נכשל',
  emailFailed: 'שליחת מייל האישור נכשלה',
  passwordFailed: 'עדכון הסיסמה נכשל',
  signOut: 'התנתקות',
  importLink: 'ייבוא עסקאות מחברת האשראי',
  contact: 'משהו לא עובד, או שאלה על הנתונים שלכם?',
  contactLink: 'כתבו לנו',
  /** The site's support address (`settings_view.html`). */
  contactHref: 'mailto:support@smartfinplus.com?subject=SmartFin%2B',
  needName: 'נא למלא שם פרטי ושם משפחה',
  needEmail: 'נא להזין מייל חדש',
  needPassword: 'נא להזין את הסיסמה הנוכחית',
  mismatch: 'הסיסמאות החדשות אינן תואמות',
} as const;

/** The rules of a new password: `password-rules.js` and `backend/passwords.py`. */
export function passwordProblem(password: string): string {
  if (password.length < 8) return 'הסיסמה חייבת להכיל לפחות 8 תווים';
  if (!/\p{L}/u.test(password)) return 'הסיסמה חייבת להכיל לפחות אות אחת';
  if (!/[0-9]/.test(password)) return 'הסיסמה חייבת להכיל לפחות ספרה אחת';
  return '';
}

export type ProfileForm = { first: string; last: string; workplace: string };

export function profileForm(account: SettingsView['account']): ProfileForm {
  return { first: account.first_name, last: account.last_name, workplace: account.workplace };
}

export function profileProblem(form: ProfileForm): string {
  return form.first.trim() && form.last.trim() ? '' : SETTINGS_TEXT.needName;
}

/** Whether saving asks "the salary history too?": the workplace itself changed. */
export function workplaceChanged(form: ProfileForm, saved: ProfileForm): boolean {
  return form.workplace.trim() !== saved.workplace.trim();
}

export function profileChanged(form: ProfileForm, saved: ProfileForm): boolean {
  return form.first !== saved.first || form.last !== saved.last || form.workplace !== saved.workplace;
}

/** What `PUT /api/profile` is sent. `scope` only when the workplace changed. */
export function profileBody(form: ProfileForm, scope: 'all' | 'future' | null) {
  return {
    first_name: form.first.trim(), last_name: form.last.trim(), workplace: form.workplace.trim(),
    ...(scope ? { workplace_scope: scope } : {}),
  };
}

export type PasswordForm = { current: string; next: string; confirm: string };

/** The site's order of checks, the first that fails. */
export function passwordFormProblem(form: PasswordForm): string {
  if (!form.current) return SETTINGS_TEXT.needPassword;
  const rule = passwordProblem(form.next);
  if (rule) return rule;
  return form.next === form.confirm ? '' : SETTINGS_TEXT.mismatch;
}

export function emailFormProblem(email: string, current: string): string {
  if (!email.trim()) return SETTINGS_TEXT.needEmail;
  return current ? '' : SETTINGS_TEXT.needPassword;
}

// ── My family ──

/** The site's address, for the invite link: the API may be a local harness. */
export const SITE_URL = 'https://smartfinplus.com';

/** The terms and the privacy policy, as the site's footer names them. */
export const LEGAL_TEXT = { terms: 'תנאי שימוש', privacy: 'מדיניות פרטיות' };

/** Where each document is read: on the site, whatever server the API is. */
export const legalUrl = (page: 'terms' | 'privacy') => `${SITE_URL}/${page}`;

export const FAMILY_TEXT = {
  title: 'המשפחה שלי',
  name: 'שם המשפחה',
  nameFailed: 'השמירה נכשלה — נסו שוב',
  needName: 'נא להזין שם',
  members: 'בני המשפחה',
  me: 'אני',
  manager: 'מנהל המשפחה',
  invite: 'הזמנת בן משפחה',
  inviteHint: 'קוד הזמנה למשפחה.',
  share: 'שליחה',
  rotate: 'יצירת קוד חדש',
  rotateTitle: 'ליצור קוד הזמנה חדש?',
  rotateMessage: 'הקוד הנוכחי יפסיק לעבוד מיד. מי שכבר הצטרף נשאר במשפחה.',
  rotateYes: 'יצירת קוד חדש',
  rotated: 'נוצר קוד חדש',
  rotateFailed: 'ההחלפה נכשלה — נסו שוב',
  joinCode: 'קוד הזמנה',
  join: 'הצטרפות',
  joining: 'מצטרפים…',
  needCode: 'נא להזין קוד הזמנה',
  joinFailed: 'ההצטרפות נכשלה — נסו שוב',
  joinTitle: 'לעבור למשפחה אחרת?',
  joinYes: 'מעבר למשפחה החדשה',
  or: 'או',
  leave: 'עזיבת המשפחה',
  leaveTitle: 'לעזוב את המשפחה?',
  leaveMessage: 'לא תראו עוד את התקציב המשותף. החשבון שלכם נשאר, ותוכלו לפתוח משפחה חדשה או להצטרף למשפחה אחרת.',
  leaveYes: 'המשך לעזיבה',
  leaveTxTitle: 'העסקאות שלכם',
  leaveTxMessage: 'העסקאות שרשמתם נרשמו מהתקציב המשותף ויישארו אצל המשפחה.',
  leaveProjectsTitle: 'הפרויקטים האישיים שלך',
  leaveFailed: 'העזיבה נכשלה — נסו שוב',
  txQuestion: 'מה לעשות עם העסקאות שכבר נרשמו?',
  txDelete: 'למחוק אותן',
  txKeep: 'להשאיר כמשותפות',
  projectsDelete: 'למחוק אותם',
  projectsKeep: 'להשאיר כמשותפים',
  advanced: 'אפשרויות מתקדמות',
  reset: 'איפוס עסקאות',
  resetHint: 'מחיקת כל העסקאות. הקטגוריות וההגדרות נשמרות.',
  resetWarning: 'האיפוס מוחק לצמיתות את כל העסקאות — הכנסות, הוצאות וחיסכון, כולל עסקאות קבועות. הקטגוריות, הפרויקטים וההגדרות נשמרים.',
  resetWhat: 'מה לאפס?',
  resetFamily: 'כל עסקאות המשפחה',
  resetMine: 'רק העסקאות שלי',
  resetMineHint: '"רק העסקאות שלי" מוחק עסקאות שמשויכות אישית אליכם — עסקאות משותפות ושל בני משפחה אחרים נשארות',
  resetYes: 'איפוס העסקאות',
  resetting: 'מאפס…',
  resetDone: 'כל העסקאות נמחקו',
  resetFailed: 'האיפוס נכשל — נסו שוב',
  remove: 'הסרת בן משפחה',
  removeHint: 'בן המשפחה לא יראה עוד את התקציב המשותף.',
  removeLabel: 'בן המשפחה להסרה',
  removeButton: 'הסרה',
  removeWho: 'את מי להסיר?',
  removeYes: 'המשך להסרה',
  lastTitle: 'אישור אחרון',
  removeFailed: 'ההסרה נכשלה — נסו שוב',
} as const;

/** The site's `sfInviteMessage`: what is sent to whoever is invited. */
/**
 * The invitation as WhatsApp shows it (Matan, 9.12, word for word). The marks:
 * U+200E after the plus keeps it beside the name in right-to-left text, U+200F
 * before the quote keeps the family's name on its side of the sentence.
 */
export function inviteMessage(code: string, familyName: string): string {
  const who = familyName ? `\u200f"${familyName}"` : '\u200fהמשפחה שלנו';
  return `הצטרפו אליי ל SmartFin+\u200e — התקציב המשותף של ${who}.\n`
    + `להצטרפות בלחיצה:\n${SITE_URL}/join/${encodeURIComponent(code)}\n\n`
    + `או הזינו את קוד ההזמנה:\n${code}`;
}

/** Under "invite": how to use the code, and how long it still works (bold when it no longer does). */
export function inviteHint(invite: NonNullable<FamilyView['invite']>): { text: string; strong: string } {
  const expiry = invite.expiry ?? {};
  if (expiry.text) return { text: `${FAMILY_TEXT.inviteHint} ${expiry.text}`, strong: '' };
  return { text: FAMILY_TEXT.inviteHint, strong: expiry.strong ?? '' };
}

/**
 * The row that opens leaving or joining (the site, 7.12): a quiet row, no red
 * button. Someone alone in the family doesn't "leave": for them it is only joining.
 */
export function moveRow(alone: boolean) {
  return alone
    ? { label: 'הצטרפות למשפחה אחרת', hint: 'קיבלתם קוד הזמנה? מצטרפים איתו כאן' }
    : { label: 'עזיבת המשפחה', hint: 'יציאה מהתקציב המשותף. החשבון שלכם נשאר.' };
}

/**
 * What the opened panel holds. In a family with others it is the leave button
 * alone: whoever leaves lands on the first choice, where joining with a code
 * already is. The code field shows for someone alone, or who came from an
 * invite link.
 */
export function movePanel(alone: boolean, invited: boolean) {
  return { code: alone || invited, leave: !alone };
}

/** Joining when the current family has transactions: the number, or no made-up one. */
export function joinMessage(count: unknown): string {
  const howMany = typeof count === 'number' ? `יש ${count} עסקאות` : 'יש עסקאות קיימות';
  return `למשפחה הנוכחית שלכם ${howMany}. מעבר למשפחה אחרת מנתק אתכם מהן — הן יישארו במשפחה הישנה ולא תוכלו לראות אותן יותר.`;
}

export type ResetScope = 'family' | 'mine';

/** The reset's last question: the whole family's count only for the family's reset. */
export function resetQuestion(scope: ResetScope, txCount: number | null): { title: string; message: string } {
  const n = scope === 'family' && typeof txCount === 'number'
    ? ' ' + count(txCount, 'עסקה אחת תימחק.', 'עסקאות יימחקו.')
    : '';
  return {
    title: scope === 'family' ? 'לאפס את כל עסקאות המשפחה?' : 'למחוק את כל העסקאות שלך?',
    message: `${n} פעולה זו סופית ולא ניתנת לביטול.`.trim(),
  };
}

/** Personal projects of whoever leaves: asked only when the server says there are some. */
export function projectsMessage(n: number): string {
  const what = n === 1 ? 'פרויקט אישי אחד' : `${n} פרויקטים אישיים`;
  return `יש ${what}. אם תמחקו, יימחקו גם העסקאות שבהם. אם תשאירו, כל המשפחה תראה אותם.`;
}

/** The three questions before removing a member (gender-neutral, as the site's). */
export function removeTexts(name: string) {
  return {
    title: `להסיר את ${name} מהמשפחה?`,
    message: `הגישה של ${name} לתקציב המשפחתי תיפסק מיד, ותיפתח משפחה חדשה וריקה. אפשר לצרף שוב בקוד הזמנה.\n\n`
      + `פרויקטים אישיים של ${name}, אם יש, יימחקו יחד עם העסקאות שבהם.`,
    txTitle: `העסקאות של ${name}`,
    txMessage: `העסקאות של ${name} נרשמו מהתקציב המשותף.`,
    last: (wipe: boolean) => `להסיר את ${name} עכשיו? ${wipe ? `העסקאות של ${name} יימחקו. ` : ''}את זה אי אפשר לבטל.`,
    done: `${name} כבר לא במשפחה`,
  };
}

// ── Transaction attribution (the site's "שיוך עסקאות") ──

export type AttributionType = 'expense' | 'income' | 'savings';

export const ATTRIBUTION_TEXT = {
  title: 'שיוך עסקאות',
  /** One explanation for the three switches (Matan, 7.12, his wording). */
  intro: 'הפעילו שיוך, ותוכלו לבחור למי שייכת כל עסקה.',
  saved: 'ההעדפות נשמרו',
  failed: 'שמירת ההעדפות נכשלה — נסו שוב',
};

const ATTRIBUTION_ROWS: { type: AttributionType; label: string }[] = [
  { type: 'expense', label: 'שיוך הוצאות' },
  { type: 'income', label: 'שיוך הכנסות' },
  { type: 'savings', label: 'שיוך חיסכון' },
];

/** The three switches, in the site's order, each with what the family chose. */
export function attributionRows(saved: Partial<Record<AttributionType, boolean>> | undefined) {
  return ATTRIBUTION_ROWS.map(({ type, label }) => ({ type, label, on: Boolean(saved?.[type]) }));
}

/** One switch changed: only it is sent, and the server merges it into the rest. */
export function attributionBody(type: AttributionType, on: boolean) {
  return { owner_attribution: { [type]: on } };
}

/** The boxes of the settings screen: the account's card and the groups under it. */
export type Box = 'account' | 'family' | 'categories' | 'recurring' | 'attribution' | 'push' | null;

/**
 * Which box is open after a touch on one. Only one is open at a moment, as on
 * the site: opening one closes whatever was open, and a second touch on the
 * open one closes it.
 */
export function nextBox(held: Box, touched: Exclude<Box, null>): Box {
  return held === touched ? null : touched;
}

/** The boxes from the top of the screen down. */
const BOX_ORDER: Exclude<Box, null>[] = ['account', 'family', 'categories', 'recurring', 'attribution', 'push'];

/**
 * True when a touch opens a box while one above it is open: that one closes,
 * the page shortens, and the screen has to follow the new box.
 */
export function closesAbove(held: Box, touched: Exclude<Box, null>): boolean {
  return held !== null && BOX_ORDER.indexOf(held) < BOX_ORDER.indexOf(touched);
}

/**
 * True when a touch opens a box (Matan, 9.12): the screen then brings it up to
 * the top, wherever it was. A touch that closes the open box moves nothing.
 */
export function opensBox(held: Box, touched: Exclude<Box, null>): boolean {
  return nextBox(held, touched) !== null;
}
