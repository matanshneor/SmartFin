/** The site's colours (`frontend/static/css/style.css`, `:root`), for both themes. */
import { useSyncExternalStore } from 'react';
import { Appearance, AppState } from 'react-native';

type Look = 'light' | 'dark';

const light = {
  /** The top of every screen (Ivory): gold to a soft sage, ending in a curve. */
  top: ['#EAD9A8', '#F1E7C8', '#D5E4CF'],
  /** The + and the avatar: a gold that runs from light to deep. */
  goldRun: ['#E6CB7C', '#B0872A'],
  /** A round button on the top: a thin outline, no fill. */
  topOutline: 'rgba(34, 28, 16, 0.16)',
  /** The ring's own track. */
  ringTrack: 'rgba(34, 28, 16, 0.08)',
  heroBg: '#F1E7C8',
  heroBg2: '#F1E7C8',
  heroText: '#221C10',
  heroTextMuted: '#786E5D',
  heroTrack: 'rgba(34, 28, 16, 0.08)',
  bg: '#F7F3EA',
  card: '#FFFDF8',
  input: '#FFFDF8',
  /** The track under a segmented control, a chip, a small grey button (`--color-input`). */
  field: '#F3EEE2',
  /** A sheet's own background (`--color-bg-elevated`). */
  sheet: '#FFFDF8',
  switchOff: '#8F8777',
  /** A sheet's save button: gold, as every main action in the Ivory look (Matan, 7.12). */
  submit: '#A67F24',
  submitText: '#FFFFFF',
  border: 'rgba(120, 95, 30, 0.10)',
  inputBorder: '#8B8580',
  gold: '#B8902F',
  goldText: '#8A6A1E',
  goldBright: '#D9B95C',
  goldDim: 'rgba(184, 144, 47, 0.10)',
  goldBorder: 'rgba(184, 144, 47, 0.30)',
  button: '#A67F24',
  buttonText: '#FFFFFF',
  text: '#221C10',
  textSoft: '#4A4233',
  textMuted: '#786E5D',
  income: '#2E8B62',
  expense: '#C6513F',
  incomeLight: '#2E8B62',
  expenseLight: '#C6513F',
  savingsLight: '#B8902F',
  dangerBg: 'rgba(198, 81, 63, 0.09)',
  goodBg: 'rgba(46, 139, 98, 0.12)',
  dock: '#FFFDF8',
  dockBorder: 'rgba(120, 95, 30, 0.12)',
  track: 'rgba(34, 28, 16, 0.07)',
  /** A thin line between parts of one card (`--divider-subtle`). */
  divider: 'rgba(34, 28, 16, 0.08)',
  /** A day's bar in the week card: gold at 55% over the card. */
  weekBar: '#DCC88F',
  /** A budget alert on the home screen (`.alert-card.warning`, `.danger`). */
  warnBg: '#FBF1DA',
  warnInk: '#6E5200',
  alertBg: '#FBEDE8',
  alertInk: '#8C2F20',
  /** A family member's name tag, by the colour they chose (`.owner-0`…`.owner-7`). */
  owner: [
    { bg: 'rgba(46, 103, 168, 0.12)', fg: '#2E67A8' },
    { bg: 'rgba(112, 72, 176, 0.12)', fg: '#7048B0' },
    { bg: 'rgba(160, 69, 124, 0.12)', fg: '#A0457C' },
    { bg: 'rgba(143, 77, 51, 0.12)', fg: '#8F4D33' },
    { bg: 'rgba(78, 97, 128, 0.12)', fg: '#4E6180' },
    { bg: 'rgba(115, 88, 67, 0.12)', fg: '#735843' },
    { bg: 'rgba(75, 79, 168, 0.12)', fg: '#4B4FA8' },
    { bg: 'rgba(47, 115, 133, 0.12)', fg: '#2F7385' },
  ],
  ownerShared: { bg: 'rgba(28, 25, 23, 0.07)', fg: '#6B645F' },
  /** Behind a project's icon in the list (`--tint-0` to `--tint-3`). */
  tint: ['rgba(46, 103, 168, 0.13)', 'rgba(226, 110, 52, 0.13)', 'rgba(200, 40, 70, 0.10)', 'rgba(21, 128, 61, 0.12)'],
};

const dark: typeof light = {
  ...light,
  top: ['#241A08', '#1A1306', '#141007'],
  goldRun: ['#C9A53F', '#8A6700'],
  topOutline: 'rgba(255, 244, 214, 0.22)',
  ringTrack: 'rgba(255, 244, 214, 0.10)',
  // The dark theme keeps its own look for now: Ivory was drawn in light only
  heroText: '#FFF8E7',
  heroTextMuted: 'rgba(255, 244, 214, 0.62)',
  heroTrack: 'rgba(255, 255, 255, 0.12)',
  gold: '#A67C00',
  goldBright: '#D4AF37',
  button: '#8A6700',
  incomeLight: '#4ADE80',
  expenseLight: '#F87171',
  savingsLight: '#E8C96A',
  heroBg: '#0B0904',
  heroBg2: '#1A1306',
  bg: '#15110A',
  card: '#211B12',
  input: '#2B2418',
  field: '#2B2418',
  sheet: '#1B160E',
  switchOff: '#746A57',
  submit: '#8A6700',
  submitText: '#FFFFFF',
  border: 'rgba(244, 239, 228, 0.10)',
  inputBorder: '#7A7264',
  goldText: '#E3BE55',
  goldDim: 'rgba(212, 175, 55, 0.14)',
  goldBorder: 'rgba(212, 175, 55, 0.35)',
  text: '#F4EFE4',
  textSoft: '#D9D1C2',
  textMuted: '#A69D8C',
  income: '#4ADE80',
  expense: '#F87171',
  dangerBg: 'rgba(248, 113, 113, 0.12)',
  goodBg: 'rgba(74, 222, 128, 0.12)',
  dock: '#211B12',
  dockBorder: 'rgba(244, 239, 228, 0.10)',
  track: 'rgba(244, 239, 228, 0.10)',
  divider: 'rgba(255, 244, 214, 0.07)',
  weekBar: '#6A5008',
  warnBg: '#2E2412',
  warnInk: '#F0CF7A',
  alertBg: '#361A18',
  alertInk: '#FCA5A5',
  owner: [
    { bg: 'rgba(96, 165, 250, 0.16)', fg: '#93C5FD' },
    { bg: 'rgba(167, 139, 250, 0.16)', fg: '#C4B5FD' },
    { bg: 'rgba(236, 120, 190, 0.16)', fg: '#F0A6D3' },
    { bg: 'rgba(234, 140, 100, 0.16)', fg: '#F4B08F' },
    { bg: 'rgba(148, 170, 200, 0.16)', fg: '#B8C8DD' },
    { bg: 'rgba(190, 160, 130, 0.16)', fg: '#D7BFA6' },
    { bg: 'rgba(129, 140, 248, 0.16)', fg: '#A5B4FC' },
    { bg: 'rgba(94, 180, 200, 0.16)', fg: '#8FD0E0' },
  ],
  ownerShared: { bg: 'rgba(244, 239, 228, 0.08)', fg: '#A69D8C' },
  tint: ['rgba(96, 165, 250, 0.16)', 'rgba(251, 146, 90, 0.15)', 'rgba(248, 113, 133, 0.14)', 'rgba(74, 222, 128, 0.13)'],
};

export type Theme = typeof light;

/*
 * The phone's light or dark, held steady while the app is not in front
 * (Matan, 9.12). Going to the background, iOS draws the app's snapshot for
 * the app switcher in both looks, and says "dark" for a moment on a phone set
 * to light: the lock screen was redrawn dark, and coming back it showed dark
 * for an instant. Changes count only while the app is active; on coming back
 * the phone's look is read afresh.
 */
let steady: Look = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
const listeners = new Set<() => void>();

function settle() {
  if (AppState.currentState !== 'active') return;
  const now: Look = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  if (now === steady) return;
  steady = now;
  listeners.forEach((listener) => listener());
}

Appearance.addChangeListener(settle);
AppState.addEventListener('change', settle);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The phone's look, steady: what every screen reads instead of `useColorScheme`. */
export function useColorMode(): Look {
  return useSyncExternalStore(subscribe, () => steady);
}

export function useTheme(): Theme {
  return useColorMode() === 'dark' ? dark : light;
}

export const font = {
  regular: 'Rubik_400Regular',
  medium: 'Rubik_500Medium',
  semibold: 'Rubik_600SemiBold',
  bold: 'Rubik_700Bold',
};

/** The twelve category colours of the charts (`frontend/static/js/chart-setup.js`). */
export const CHART_COLORS = [
  '#A67C00', '#2E8B6E', '#B83A4B', '#1F5F6B',
  '#8B4A6B', '#9CC4B6', '#7A4E2D', '#E0A28F',
  '#8F9A3C', '#D0703A', '#7E8FB3', '#8C857D',
];

/** The bars of the comparison charts: the Ivory income, expense and gold, as the home screen's bar; the same in both themes. */
export const BAR_COLORS = {
  income: '#2E8B62',
  expense: '#C6513F',
  savings: '#B8902F',
};
