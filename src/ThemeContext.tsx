import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { darkPalette, lightPalette, Palette } from './theme';

/** "Automatique" follows the phone's setting. */
export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'mindspace.theme.v1';

type Theme = { colors: Palette; mode: ThemeMode; setMode: (m: ThemeMode) => void };

const Ctx = createContext<Theme>({ colors: lightPalette, mode: 'system', setMode: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((m) => {
        if (m === 'light' || m === 'dark' || m === 'system') setModeState(m);
      })
      .catch(() => {});
  }, []);

  const value = useMemo<Theme>(() => {
    const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
    return {
      colors: dark ? darkPalette : lightPalette,
      mode,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem(KEY, m).catch(() => {});
      },
    };
  }, [mode, system]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/**
 * Styles that depend on the palette: pass a module-level `(c) => StyleSheet.create({...})`,
 * get them back rebuilt only when the theme changes.
 */
export function useStyles<T>(make: (c: Palette) => T): T {
  const { colors } = useTheme();
  return useMemo(() => make(colors), [colors, make]);
}
