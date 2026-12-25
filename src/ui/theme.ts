import { createContext, useContext } from 'react';

export type PaletteId = 'forest' | 'ocean' | 'terracotta' | 'plum' | 'graphite';

export interface PaletteOption {
  id: PaletteId;
  label: string;
  swatch: string;
  light: {
    primary: string;
    primarySoft: string;
    onPrimary: string;
  };
  dark: {
    primary: string;
    primarySoft: string;
    onPrimary: string;
  };
}

export const PALETTE_OPTIONS: PaletteOption[] = [
  {
    id: 'forest',
    label: 'Hutan',
    swatch: '#0F5C4D',
    light: { primary: '#0F5C4D', primarySoft: '#E3F0EC', onPrimary: '#FFFFFF' },
    dark: { primary: '#31A88E', primarySoft: '#16352E', onPrimary: '#081713' },
  },
  {
    id: 'ocean',
    label: 'Laut',
    swatch: '#1B5E8A',
    light: { primary: '#1B5E8A', primarySoft: '#E4EFF6', onPrimary: '#FFFFFF' },
    dark: { primary: '#5AA4D6', primarySoft: '#162C3B', onPrimary: '#07141E' },
  },
  {
    id: 'terracotta',
    label: 'Bata',
    swatch: '#A84A2F',
    light: { primary: '#A84A2F', primarySoft: '#F8EAE5', onPrimary: '#FFFFFF' },
    dark: { primary: '#E07F63', primarySoft: '#382019', onPrimary: '#1A0B07' },
  },
  {
    id: 'plum',
    label: 'Senja',
    swatch: '#63408C',
    light: { primary: '#63408C', primarySoft: '#EFEAF5', onPrimary: '#FFFFFF' },
    dark: { primary: '#B18EE0', primarySoft: '#281F36', onPrimary: '#140C1F' },
  },
  {
    id: 'graphite',
    label: 'Grafit',
    swatch: '#2C3834',
    light: { primary: '#2C3834', primarySoft: '#E7EBE9', onPrimary: '#FFFFFF' },
    dark: { primary: '#CBD5D1', primarySoft: '#252E2B', onPrimary: '#111715' },
  },
];

export interface ThemePalette {
  mode: 'light' | 'dark';
  paletteId: PaletteId;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  transfer: string;
  transferSoft: string;
  scrim: string;
  tabBarBg: string;
}

export function buildTheme(mode: 'light' | 'dark', paletteId: PaletteId = 'forest'): ThemePalette {
  const opt = PALETTE_OPTIONS.find((p) => p.id === paletteId) ?? PALETTE_OPTIONS[0];
  const accent = mode === 'dark' ? opt.dark : opt.light;

  if (mode === 'dark') {
    return {
      mode: 'dark',
      paletteId: opt.id,
      bg: '#0E1211',
      surface: '#161C1A',
      surfaceAlt: '#1F2724',
      border: '#28322E',
      text: '#EDF1EF',
      textSecondary: '#B1BCB7',
      textMuted: '#86948E',
      primary: accent.primary,
      primarySoft: accent.primarySoft,
      onPrimary: accent.onPrimary,
      income: '#3CB89B',
      incomeSoft: '#15342C',
      expense: '#E37467',
      expenseSoft: '#3A1E1B',
      warning: '#E5A64B',
      warningSoft: '#352713',
      transfer: '#67A8DC',
      transferSoft: '#172C3D',
      scrim: 'rgba(0, 0, 0, 0.68)',
      tabBarBg: '#131817',
    };
  }

  return {
    mode: 'light',
    paletteId: opt.id,
    bg: '#F5F6F3',
    surface: '#FFFFFF',
    surfaceAlt: '#ECEEE9',
    border: '#E2E5DF',
    text: '#131A17',
    textSecondary: '#4B5752',
    textMuted: '#65726D',
    primary: accent.primary,
    primarySoft: accent.primarySoft,
    onPrimary: accent.onPrimary,
    income: '#0F5C4D',
    incomeSoft: '#E3F0EC',
    expense: '#B43B2E',
    expenseSoft: '#FAEAE8',
    warning: '#9A5B0F',
    warningSoft: '#FCF2E2',
    transfer: '#1D5683',
    transferSoft: '#E6F0F7',
    scrim: 'rgba(13, 18, 16, 0.5)',
    tabBarBg: '#FFFFFF',
  };
}

export const LIGHT_THEME: ThemePalette = buildTheme('light', 'forest');
export const DARK_THEME: ThemePalette = buildTheme('dark', 'forest');

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
};

export interface ThemeContextValue {
  theme: ThemePalette;
  paletteId: PaletteId;
  setPaletteId: (id: PaletteId) => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  reducedMotion: boolean;
  openSettings: () => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: LIGHT_THEME,
  paletteId: 'forest',
  setPaletteId: () => undefined,
  toggleTheme: () => undefined,
  reducedMotion: false,
  openSettings: () => undefined,
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
