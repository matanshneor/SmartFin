/**
 * Picking an icon (the site's `icon-picker.js`): a grid of icons by topic,
 * and a suggestion from the name typed beside it ("דלק" → ⛽) for as long as
 * no icon was picked by hand. The same lists, in the same order: the first
 * expression found in the name decides. Nothing here draws.
 */

export const ICON_GROUPS: [string, string[]][] = [
  ['אוכל', ['🛒', '🍽', '☕', '🍕', '🥖', '🍷', '🥗', '🍔']],
  ['בית', ['🏠', '💡', '💧', '🔥', '🛋', '🧹', '🔨', '🏢']],
  ['רכב', ['🚗', '⛽', '🔧', '🚌', '🚕', '🚲', '🛵', '🚆']],
  ['ילדים', ['🧸', '🎒', '🍼', '🏫', '🎈', '👶', '🎨', '📚']],
  ['בריאות', ['💊', '🏥', '🦷', '👓', '💪', '💆', '🩺', '🧴']],
  ['פנאי', ['🎬', '🎮', '🏖', '🎉', '🎵', '📺', '🎭', '🐾']],
  ['קניות', ['🛍', '👕', '👟', '💄', '💇', '🎁', '💍', '📦']],
  ['כסף', ['💼', '💰', '🏦', '📈', '💳', '🧾', '🏛', '❤️']],
  ['תקשורת', ['📱', '🌐', '💻', '📡', '📰', '✉️', '🔌', '🛡']],
  ['נסיעות', ['✈️', '🧳', '🏨', '🗺', '⛺', '🚢', '🌍', '🎫']],
];

const SUGGEST: [string, string][] = [
  ['סופר', '🛒'], ['מכולת', '🛒'], ['קניות לבית', '🛒'], ['מסעד', '🍽'], ['אוכל בחוץ', '🍽'],
  ['קפה', '☕'], ['פיצה', '🍕'], ['דלק', '⛽'], ['רכב', '🚗'], ['טסט', '🚗'], ['מוסך', '🔧'],
  ['חניה', '🚗'], ['תחבורה', '🚌'], ['אוטובוס', '🚌'], ['רכבת', '🚆'], ['מונית', '🚕'],
  ['שכר דירה', '🏠'], ['משכנתא', '🏠'], ['דיור', '🏠'], ['דירה', '🏠'], ['חשמל', '💡'],
  ['מים', '💧'], ['גז', '🔥'], ['ארנונה', '🏛'], ['ועד', '🏢'], ['ניקיון', '🧹'], ['שיפוץ', '🔨'],
  ['רהיט', '🛋'], ['אינטרנט', '🌐'], ['סלולר', '📱'], ['טלפון', '📱'], ['ביטוח', '🛡'],
  ['רופא', '🏥'], ['בריאות', '🏥'], ['קופת חולים', '🏥'], ['תרופ', '💊'], ['מרקחת', '💊'],
  ['שיניים', '🦷'], ['משקפ', '👓'], ['כושר', '💪'], ['ספורט', '💪'], ['גן', '🎒'],
  ['ילד', '🧸'], ['תינוק', '🍼'], ['חיתול', '🍼'], ['בית ספר', '🏫'], ['לימוד', '📚'],
  ['חוג', '🎨'], ['ספר', '📚'], ['בגד', '👕'], ['ביגוד', '👕'], ['נעל', '👟'], ['קניות', '🛍'],
  ['קוסמטיקה', '💄'], ['תספורת', '💇'], ['מספרה', '💇'], ['מתנ', '🎁'], ['חתונה', '💍'],
  ['בילוי', '🎉'], ['סרט', '🎬'], ['קולנוע', '🎬'], ['משחק', '🎮'], ['מנוי', '📺'],
  ['נטפליקס', '📺'], ['טיול', '✈️'], ['חופש', '🏖'], ['טיסה', '✈️'], ['מלון', '🏨'],
  ['כלב', '🐾'], ['חתול', '🐾'], ['חיות', '🐾'], ['משכורת', '💼'], ['שכר', '💼'],
  ['בונוס', '💰'], ['השקע', '📈'], ['מניות', '📈'], ['פנסיה', '🏦'], ['השתלמות', '🏦'],
  ['חיסכון', '🏦'], ['פיקדון', '🏦'], ['תרומ', '❤️'], ['מחשב', '💻'], ['אשראי', '💳'],
];

/** Icons that say "nothing picked yet": a suggestion may replace them. */
const PLACEHOLDERS = ['', '🏷', '🎯', '📦'];

export const ICON_TEXT = {
  title: 'בחירת אייקון',
  other: 'אימוג׳י אחר מהמקלדת',
  cancel: 'ביטול',
  field: 'אייקון',
} as const;

/** The icon a name suggests, or `null`. */
export function suggestIcon(name: string): string | null {
  return SUGGEST.find(([part]) => name.includes(part))?.[1] ?? null;
}

/**
 * An icon field: its value, and whether it was put there by a suggestion
 * (`auto`: a later name may replace it), picked by hand (`hand`: never
 * replaced), or neither (what the form opened with).
 */
export type IconField = { value: string; by: 'auto' | 'hand' | null };

/** The icon field after the name beside it changed. */
export function iconForName(field: IconField, name: string): IconField {
  const replaceable = field.by === 'auto' || (field.by === null && PLACEHOLDERS.includes(field.value));
  if (!replaceable) return field;
  const suggested = suggestIcon(name);
  return suggested ? { value: suggested, by: 'auto' } : field;
}

/**
 * What a typed icon is kept as: trimmed and at most 16 characters, by
 * characters and not by halves of an emoji (the server's limit).
 */
export const typedIcon = (text: string) => Array.from(text.trim()).slice(0, 16).join('');
