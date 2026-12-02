/**
 * The connection to Supabase (accounts, brains saved online, images).
 *
 * The two values come from `.env.local` (never committed): EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Both are public by design: what protects the data is
 * Row Level Security in the database (supabase/migrations). Never put a secret key here.
 *
 * Without them, `supabase` is null and the app stays fully local (AsyncStorage), as before.
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { sessionStorage } from './sessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: sessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

/** Is the app connected to a Supabase project? */
export const online = supabase !== null;

// Keep the session fresh only while the app is on screen (Supabase's advice for phones).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
