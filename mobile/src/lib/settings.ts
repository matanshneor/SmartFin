/**
 * The settings screen (the site's `settings_view.html` and `settings.js`): what
 * `/api/screens/settings` sends, every sentence the screen says, and the checks
 * each form makes before it asks the server, the same as the site's.
 *
 * The server checks everything again; these only say it before the round trip.
 */

export const SETTINGS_PATH = '/api/screens/settings';

export type MemberColor = { idx: number; name: string; note: string; taken: boolean; current: boolean };

export type SettingsView = {
  hero: { name: string; email: string; family: string; initial: string };
  account: {
    first_name: string; last_name: string; full_name: string; workplace: string;
    email: string; pending_email: string | null; phone: string;
  };
  color: { member: string; swatch: string; options: MemberColor[] };
};

export const SETTINGS_TEXT = {
  title: 'הגדרות',
  account: 'החשבון שלי',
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
  phoneLabel: 'מספר טלפון',
  phoneHint: 'אפשר להתחבר גם עם המספר הזה במקום המייל',
  phoneSaved: 'הטלפון עודכן',
  password: 'סיסמה',
  passwordSub: 'שינוי סיסמת ההתחברות שלך',
  currentPassword: 'סיסמה נוכחית',
  currentPasswordLong: 'הסיסמה הנוכחית',
  newPassword: 'סיסמה חדשה (לפחות 8 תווים, אותיות וספרות)',
  newPasswordConfirm: 'אימות סיסמה חדשה',
  passwordUpdate: 'עדכון הסיסמה',
  passwordUpdating: 'מעדכן…',
  passwordDone: 'הסיסמה עודכנה בהצלחה',
  save: 'שמירה',
  saving: 'שומר…',
  cancel: 'ביטול',
  advanced: 'אפשרויות מתקדמות',
  deleteAccount: 'מחיקת חשבון',
  deleteAccountHint: 'מחיקה לצמיתות של החשבון וכל הנתונים שלו',
  deleteAccountButton: 'מחיקת החשבון',
  deleteWarning:
    'המחיקה סופית ולא ניתנת לביטול. החשבון וכל הנתונים שלו יימחקו לצמיתות. אם יש בני משפחה נוספים — הנתונים המשפחתיים יישארו אצלם, והעסקאות שלך יסומנו כמשותפות. אם אין — כל נתוני המשפחה יימחקו גם הם.',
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
  contact: 'משהו לא עובד, או שאלה על הנתונים שלכם?',
  contactLink: 'כתבו לנו',
  /** The site's support address (`settings_view.html`). */
  contactHref: 'mailto:matanshneor1@gmail.com?subject=SmartFin',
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
