import React, { createContext, useContext } from 'react';

export interface ThemePalette {
  mode: 'light' | 'dark';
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

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bg: '#F4F5F2',
  surface: '#FFFFFF',
  surfaceAlt: '#ECEEE9',
  border: '#DFE2DC',
  text: '#131A17',
  textSecondary: '#4B5752',
  textMuted: '#65726D',
  primary: '#0F5C4D',
  primarySoft: '#E3F0EC',
  onPrimary: '#FFFFFF',
  income: '#0F5C4D',
  incomeSoft: '#E3F0EC',
  expense: '#B43B2E',
  expenseSoft: '#FAEAE8',
  warning: '#9A5B0F',
  warningSoft: '#FCF2E2',
  transfer: '#1D5683',
  transferSoft: '#E6F0F7',
  scrim: 'rgba(13, 18, 16, 0.52)',
  tabBarBg: '#FFFFFF',
};

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bg: '#0E1311',
  surface: '#171E1B',
  surfaceAlt: '#202925',
  border: '#2B3631',
  text: '#EEF2EF',
  textSecondary: '#B3C0BA',
  textMuted: '#8B9A93',
  primary: '#2FA389',
  primarySoft: '#16352E',
  onPrimary: '#081713',
  income: '#3CB89B',
  incomeSoft: '#15342C',
  expense: '#E37467',
  expenseSoft: '#3A1E1B',
  warning: '#E5A64B',
  warningSoft: '#352713',
  transfer: '#67A8DC',
  transferSoft: '#172C3D',
  scrim: 'rgba(0, 0, 0, 0.68)',
  tabBarBg: '#141A18',
};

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
  xl: 20,
  pill: 999,
};

export interface ThemeContextValue {
  theme: ThemePalette;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: LIGHT_THEME,
  toggleTheme: () => undefined,
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
