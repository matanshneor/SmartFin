/** The site's colours (`frontend/static/css/style.css`, `:root`), for both themes. */
import { useColorScheme } from 'react-native';

const light = {
  heroBg: '#141007',
  heroBg2: '#241A08',
  heroText: '#FFF8E7',
  heroTextMuted: 'rgba(255, 244, 214, 0.62)',
  heroTrack: 'rgba(255, 255, 255, 0.12)',
  bg: '#F7F4ED',
  card: '#FFFFFF',
  input: '#FFFFFF',
  /** The track under a segmented control, a chip, a small grey button (`--color-input`). */
  field: '#F4F0E7',
  /** A sheet's own background (`--color-bg-elevated`). */
  sheet: '#FFFDF8',
  switchOff: '#8F8777',
  /** The sheet's save button: dark in light mode, gold in dark (`#modalOverlay .submit-btn`). */
  submit: '#1C1509',
  submitText: '#FFF8E7',
  border: 'rgba(28, 25, 23, 0.10)',
  inputBorder: '#8B8580',
  gold: '#A67C00',
  goldText: '#846300',
  goldBright: '#D4AF37',
  goldDim: 'rgba(166, 124, 0, 0.10)',
  goldBorder: 'rgba(166, 124, 0, 0.28)',
  button: '#8A6700',
  buttonText: '#FFFFFF',
  text: '#1C1917',
  textSoft: '#44403C',
  textMuted: '#6B645F',
  income: '#15803D',
  expense: '#B91C1C',
  incomeLight: '#4ADE80',
  expenseLight: '#F87171',
  savingsLight: '#E8C96A',
  dangerBg: 'rgba(185, 28, 28, 0.08)',
  goodBg: 'rgba(21, 128, 61, 0.12)',
  dock: '#FFFDF8',
  dockBorder: 'rgba(28, 25, 23, 0.08)',
  track: 'rgba(28, 25, 23, 0.08)',
  /** A thin line between parts of one card (`--divider-subtle`). */
  divider: 'rgba(28, 25, 23, 0.06)',
  /** A day's bar in the week card: gold at 55% over the card. */
  weekBar: '#CEB773',
  /** A budget alert on the home screen (`.alert-card.warning`, `.danger`). */
  warnBg: '#FDF6E7',
  warnInk: '#6E5200',
  alertBg: '#FCEDED',
  alertInk: '#8E1A1A',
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

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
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

/** The bars of the comparison charts (`frontend/static/js/months.js`); the same in both themes. */
export const BAR_COLORS = {
  income: 'rgba(61, 107, 84, 0.9)',
  expense: 'rgba(160, 69, 69, 0.9)',
  savings: 'rgba(166, 124, 0, 0.9)',
};
