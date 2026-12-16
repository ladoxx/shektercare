export const darkColors = {
  bg: '#0b1026',
  bgElevated: '#131938',
  surface: '#171e42',
  surface2: '#232c5c',
  glass: 'rgba(23, 30, 66, 0.78)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  text: '#f8fafc',
  textMuted: '#94a3c4',
  border: 'rgba(255,255,255,0.09)',
  brand: '#4f56e8',
  brandLight: '#818cf8',
  brandDark: '#23266d',
  brandSoft: 'rgba(79, 86, 232, 0.22)',
  teal: '#14b8a6',
  tealLight: '#2dd4bf',
  tealDark: '#0f766e',
  red: '#f43f5e',
  amber: '#f59e0b',
  green: '#22c55e',
  blue: '#3b82f6',
  purple: '#a855f7',
  isDark: true,
};

export const lightColors = {
  bg: '#f5f6fb',
  bgElevated: '#ffffff',
  surface: '#ffffff',
  surface2: '#eef0f8',
  glass: 'rgba(255, 255, 255, 0.88)',
  glassBorder: 'rgba(45, 48, 130, 0.12)',
  text: '#16182d',
  textMuted: '#646885',
  border: 'rgba(45, 48, 130, 0.09)',
  brand: '#2d3082',
  brandLight: '#4f56e8',
  brandDark: '#1e2163',
  brandSoft: 'rgba(45, 48, 130, 0.10)',
  teal: '#0d9488',
  tealLight: '#0f766e',
  tealDark: '#0f766e',
  red: '#e11d48',
  amber: '#d97706',
  green: '#16a34a',
  blue: '#2563eb',
  purple: '#9333ea',
  isDark: false,
};

export type ThemeColors = typeof darkColors;

// Backwards compatibility
export const colors = darkColors;
