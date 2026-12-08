/**
 * The sign-in screen's other two views, as on the site (`login.html`,
 * `js/login.js`): opening an account, and "forgot your password", which sends
 * a link to set a new one. The new password is set on the site's page the
 * link opens.
 *
 * Every sentence and check is here; the screen is `app/login.tsx`.
 */
import { passwordProblem } from './settings.ts';

export const SIGNUP_TEXT = {
  title: 'פתיחת חשבון',
  first: 'שם פרטי',
  last: 'שם משפחה',
  email: 'מייל',
  phone: 'טלפון',
  password: 'סיסמה',
  passwordHint: 'לפחות 8 תווים, עם אותיות וספרות',
  confirm: 'אימות סיסמה',
  needConfirm: 'נא להקליד את הסיסמה שוב',
  mismatch: 'הסיסמאות אינן תואמות',
  submit: 'הרשמה',
  busy: 'נרשמים…',
  legalBefore: 'בהרשמה אתם מאשרים את ',
  terms: 'תנאי השימוש',
  legalMiddle: ' ואת ',
  privacy: 'מדיניות הפרטיות',
  legalAfter: '.',
  toSignup: 'אין לכם חשבון?',
  toSignupLink: 'להרשמה',
  toLogin: 'כבר יש לכם חשבון?',
  toLoginLink: 'להתחברות',
};

/** The screen after signing up, while the account waits for the code from the email (8.12.2026). */
export const CODE_TEXT = {
  title: 'אימות המייל',
  lede: (email: string) => `שלחנו קוד אימות אל ${email}. הקלידו אותו כאן כדי להפעיל את החשבון.`,
  code: 'קוד אימות',
  needCode: 'נא להקליד את הקוד מהמייל',
  submit: 'אישור',
  resend: 'שליחת קוד חדש',
  resent: 'שלחנו קוד חדש. כדאי לבדוק גם בספאם.',
  back: 'חזרה להתחברות',
};

/** Only the digits of what was typed or pasted ("4821 3590", "קוד: 48213590"). */
export function codeDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export const FORGOT_TEXT = {
  title: 'איפוס סיסמה',
  lede: 'הזינו את המייל שאיתו נרשמתם — נשלח אליו קישור לקביעת סיסמה חדשה.',
  link: 'שכחתי סיסמה',
  email: 'מייל',
  needEmail: 'נא להזין מייל',
  send: 'שליחת קישור איפוס',
  sending: 'שולחים…',
  sent: 'אם המייל רשום במערכת — קישור איפוס נשלח אליו עכשיו. כדאי לבדוק גם בספאם.',
  failed: 'השליחה נכשלה — נסו שוב בעוד רגע',
  back: 'חזרה להתחברות',
};

export type SignupForm = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  /** The password typed again. Checked here, never sent. */
  password_confirm: string;
  invite_code: string;
};

export type SignupField = Exclude<keyof SignupForm, 'invite_code'>;

export const EMPTY_SIGNUP: SignupForm = { first_name: '', last_name: '', email: '', phone: '', password: '', password_confirm: '', invite_code: '' };

/** The fields that are checked, in the order of the form. */
export const SIGNUP_FIELDS: SignupField[] = ['first_name', 'last_name', 'email', 'phone', 'password', 'password_confirm'];

// The server's own rules (`_EMAIL_RE`, `_PHONE_RE` in app.py), which stays the final check
const EMAIL_RE = /^[^@\s]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const PHONE_RE = /^0(5\d|7\d|[2-4689])\d{7}$/;

/** A phone's digits, with +972 read as a leading 0. */
export function phoneDigits(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.startsWith('972') ? `0${d.slice(3)}` : d;
}

/** What is wrong with one field, under it; `''` when nothing is. `password` is what the second typing is held against. */
export function fieldProblem(field: SignupField, value: string, password = ''): string {
  switch (field) {
    case 'first_name':
      return value.trim() ? '' : 'נא למלא שם פרטי';
    case 'last_name':
      return value.trim() ? '' : 'נא למלא שם משפחה';
    case 'email': {
      const v = value.trim();
      if (!v) return 'נא למלא מייל';
      if (!v.includes('@')) return 'חסר @ במייל';
      if (!/@[^@]+\.[^@.]+$/.test(v)) return 'המייל חסר סיומת — למשל ‎@gmail.com‎';
      return EMAIL_RE.test(v) ? '' : 'כתובת המייל אינה תקינה';
    }
    case 'phone':
      if (!value.trim()) return 'נא למלא טלפון';
      return PHONE_RE.test(phoneDigits(value)) ? '' : 'מספר הטלפון אינו תקין — למשל 050-1234567';
    case 'password':
      if (!value) return 'נא לבחור סיסמה';
      if (value.length < 8) return 8 - value.length === 1 ? 'עוד תו אחד' : `עוד ${8 - value.length} תווים`;
      return passwordProblem(value);
    case 'password_confirm':
      if (!value) return SIGNUP_TEXT.needConfirm;
      return value === password ? '' : SIGNUP_TEXT.mismatch;
  }
}

/** Every field's problem; a field is checked once it was left, or once the form was sent. */
export function formProblems(form: SignupForm, touched: Partial<Record<SignupField, boolean>>) {
  const out: Partial<Record<SignupField, string>> = {};
  for (const field of SIGNUP_FIELDS) {
    if (!touched[field]) continue;
    const problem = fieldProblem(field, form[field], form.password);
    if (problem) out[field] = problem;
  }
  return out;
}

/** The first field that stops the form being sent, or `null`. */
export function firstProblem(form: SignupForm): SignupField | null {
  return SIGNUP_FIELDS.find((field) => fieldProblem(field, form[field], form.password)) ?? null;
}

/** An invite code as the server keeps it: letters and digits only, up to 12, upper-case. */
export const cleanInvite = (raw: string) => raw.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase();

/** What `POST /api/auth/signup` is sent. */
export function signupBody(form: SignupForm) {
  return {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    password: form.password,
    invite_code: cleanInvite(form.invite_code),
  };
}

/** The reset link goes to an email: when one was typed to sign in, it is not typed again. */
export const forgotEmailFrom = (identifier: string) => (identifier.trim().indexOf('@') > 0 ? identifier.trim() : '');
