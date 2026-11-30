import { Platform } from 'react-native';

// Design tokens — "clean comme Apple": white, soft shadows, little color.
export const colors = {
  bg: '#F7F7F5',
  /** Behind the feed: a pale pearl grey, so each white room stands out as its own post. */
  feed: '#E9ECF1',
  surface: '#FFFFFF',
  ink: '#111111',
  muted: '#8A8A8E',
  line: '#E8E8E6',
  overlay: 'rgba(17,17,17,0.35)',
  ocean: '#EEF0F2',
  land: '#D9DCDF',
  dot: '#111111',
};

export const radius = { sm: 10, md: 16, lg: 24, xl: 32 };

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
};

export const type = {
  title: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.6, color: colors.ink },
  heading: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2, color: colors.ink },
  body: { fontSize: 15, color: colors.ink },
  caption: { fontSize: 13, color: colors.muted },
};

/** Retro-futurist touch: small technical labels in a monospace face. */
export const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, Menlo, monospace',
});

/** One accent only, used sparingly (LED strip, selection, live dots). */
export const accent = '#5B7CFF';

export const label = {
  fontFamily: mono,
  fontSize: 10.5,
  letterSpacing: 1.2,
  color: '#7A7F88',
  textTransform: 'uppercase' as const,
};
