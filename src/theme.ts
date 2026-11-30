import { Platform } from 'react-native';

/**
 * Design tokens — "clean comme Apple": white, soft shadows, little color.
 * Two palettes, light and dark (see ThemeContext.tsx). The brains' rooms are NOT themed: their
 * inside stays a bright white room in both modes (room colors may come later, with the
 * subscription).
 */
export type Palette = {
  dark: boolean;
  bg: string;
  /** Behind the feed: a step away from the posts, so each room stands out as its own post. */
  feed: string;
  /** Sheets, cards, avatars. */
  surface: string;
  /** Fields and segmented controls sitting on a surface. */
  field: string;
  ink: string;
  muted: string;
  /** Secondary text in controls (inactive tabs, slider label). */
  soft: string;
  line: string;
  /** Hairline borders. */
  border: string;
  overlay: string;
  // Globe.
  mapBg: [string, string, string];
  ocean: string;
  land: string;
  landEdge: string;
  graticule: string;
  /** Outline under the names on the map, so they read on land and sea. */
  halo: string;
  // Liquid glass.
  glassTint: 'light' | 'dark';
  glass: [string, string, string];
  glassRim: string;
  glassSpecular: string;
  // Primary pill: glossy black in light mode, glossy pearl in dark mode (always the strongest
  // contrast with the background).
  primary: [string, string, string];
  primaryText: string;
  primaryGloss: [string, string];
  primaryRim: string;
  // Editor background.
  editorBg: [string, string, string];
  track: string;
};

export const lightPalette: Palette = {
  dark: false,
  bg: '#F7F7F5',
  feed: '#E9ECF1',
  surface: '#FFFFFF',
  field: '#E9ECF1',
  ink: '#111111',
  muted: '#8A8A8E',
  soft: '#5A606B',
  line: '#E8E8E6',
  border: 'rgba(20,30,60,0.12)',
  overlay: 'rgba(17,17,17,0.35)',
  mapBg: ['#F4F6FA', '#E9EDF4', '#F7F8FB'],
  ocean: '#EEF0F2',
  land: '#D9DCDF',
  landEdge: '#FFFFFF',
  graticule: '#E2E5EA',
  halo: '#FFFFFF',
  glassTint: 'light',
  glass: ['rgba(255,255,255,0.82)', 'rgba(255,255,255,0.45)', 'rgba(244,246,255,0.6)'],
  glassRim: 'rgba(255,255,255,0.85)',
  glassSpecular: 'rgba(255,255,255,0.95)',
  primary: ['#3A3D45', '#16171B', '#0B0B0D'],
  primaryText: '#FFFFFF',
  primaryGloss: ['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.02)'],
  primaryRim: 'rgba(255,255,255,0.18)',
  editorBg: ['#FFFFFF', '#F1F2F6', '#E9ECF5'],
  track: 'rgba(255,255,255,0.7)',
};

export const darkPalette: Palette = {
  dark: true,
  bg: '#0E0F12',
  feed: '#08090B',
  surface: '#1A1C21',
  field: '#25282F',
  ink: '#F2F3F5',
  muted: '#8E929A',
  soft: '#A5AAB3',
  line: '#2A2D33',
  border: 'rgba(255,255,255,0.12)',
  overlay: 'rgba(0,0,0,0.55)',
  mapBg: ['#101218', '#0B0C10', '#12141A'],
  ocean: '#161A22',
  land: '#2B313B',
  landEdge: '#0E0F12',
  graticule: '#1E232C',
  halo: '#0E0F12',
  glassTint: 'dark',
  glass: ['rgba(58,62,72,0.78)', 'rgba(36,39,46,0.6)', 'rgba(28,31,38,0.7)'],
  glassRim: 'rgba(255,255,255,0.16)',
  glassSpecular: 'rgba(255,255,255,0.35)',
  primary: ['#FFFFFF', '#E6E8EE', '#C9CDD6'],
  primaryText: '#0B0B0D',
  primaryGloss: ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0.1)'],
  primaryRim: 'rgba(255,255,255,0.6)',
  editorBg: ['#16181D', '#101216', '#0B0C10'],
  track: 'rgba(255,255,255,0.14)',
};

export const radius = { sm: 10, md: 16, lg: 24, xl: 32 };

/** Retro-futurist touch: small technical labels in a monospace face. */
export const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, Menlo, monospace',
});

/** One accent only, used sparingly (LED strip, selection, live dots). */
export const accent = '#5B7CFF';

/** Mid grey: reads on both the light and the dark backgrounds. */
export const label = {
  fontFamily: mono,
  fontSize: 10.5,
  letterSpacing: 1.2,
  color: '#7A7F88',
  textTransform: 'uppercase' as const,
};

/** Caption text (mid grey, both modes). */
export const caption = { fontSize: 13, color: '#8A8A8E' };
