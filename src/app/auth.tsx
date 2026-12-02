import { Redirect } from 'expo-router';
import React from 'react';

/**
 * Where the e-mail sign-in link lands (…/auth#access_token=…). The session itself is read from
 * the URL by AuthProvider (src/lib/auth.tsx) or, on the web, by Supabase; this page only goes
 * back home.
 */
export default function AuthReturn() {
  return <Redirect href="/" />;
}
