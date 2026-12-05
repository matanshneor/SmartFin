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
};

const dark: typeof light = {
  ...light,
  heroBg: '#0B0904',
  heroBg2: '#1A1306',
  bg: '#15110A',
  card: '#211B12',
  input: '#2B2418',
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
