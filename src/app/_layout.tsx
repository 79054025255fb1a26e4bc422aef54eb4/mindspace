import { Stack } from 'expo-router';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '../lib/auth';
import { SocialProvider } from '../social';
import { BrainProvider } from '../store';
import { ThemeProvider, useTheme } from '../ThemeContext';

/** Providers shared by every screen of the app, then the screens themselves (no native header). */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <BrainProvider>
            <SocialProvider>
              <Screens />
            </SocialProvider>
          </BrainProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
