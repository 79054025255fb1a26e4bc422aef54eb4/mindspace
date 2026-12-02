/**
 * The account: sign in with a link sent by e-mail (no password), the profile (pseudo), sign
 * out, delete the account. The link opens the app (exp://… in Expo Go, mindspace://… later)
 * with the session in the URL. (A 6-digit code would be nicer, but Supabase's free e-mail
 * service does not let us change the e-mail: back to the code once we have our own sender.) Without Supabase configured (no .env.local) there is no
 * account and the app stays local: `available` is false.
 */
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

export type Profile = { id: string; handle: string | null };

type Auth = {
  available: boolean;
  /** null while the saved session is being read at launch. */
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  /** Sends the sign-in link. Returns an error message to show, or null. */
  sendLink: (email: string) => Promise<string | null>;
  /** A problem with the link that was just opened (expired…), to show in the account card. */
  linkError: string | null;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  setHandle: (handle: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
};

const AuthContext = createContext<Auth | null>(null);

/** Pseudo: 3 to 24 lowercase letters, digits, dots or underscores (same rule as the database). */
export const HANDLE_RE = /^[a-z0-9._]{3,24}$/;
export const cleanHandle = (s: string) =>
  s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^@/, '');

/** Short French messages for what Supabase can answer. */
function say(e: { message?: string; code?: string; status?: number } | null): string | null {
  if (!e) return null;
  const m = (e.message ?? '').toLowerCase();
  if (e.code === '23505') return 'Ce pseudo est déjà pris.';
  if (e.status === 429 || m.includes('rate limit') || m.includes('security purposes'))
    return 'Trop d’essais. Réessaie dans quelques minutes.';
  if (m.includes('expired') || m.includes('invalid') || m.includes('token'))
    return 'Code incorrect ou expiré.';
  if (m.includes('email')) return 'Vérifie ton adresse e-mail.';
  if (m.includes('network') || m.includes('fetch')) return 'Pas de connexion. Réessaie.';
  return 'Impossible pour l’instant. Réessaie.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  // The e-mail link coming back into the app: its URL carries the session (or an error).
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (!supabase || !url || Platform.OS === 'web') return;
    const params = new URLSearchParams(
      [url.split('#')[1], url.split('?')[1]?.split('#')[0]].filter(Boolean).join('&')
    );
    const access = params.get('access_token');
    const refresh = params.get('refresh_token');
    const code = params.get('code');
    if (params.get('error_description')) setLinkError('Lien expiré. Demande un nouveau lien.');
    else if (access && refresh)
      supabase.auth
        .setSession({ access_token: access, refresh_token: refresh })
        .then(({ error }) => setLinkError(say(error)));
    else if (code)
      supabase.auth.exchangeCodeForSession(code).then(({ error }) => setLinkError(say(error)));
  }, [url]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // The profile of whoever is signed in (created by the database at sign-up).
  const uid = session?.user.id;
  useEffect(() => {
    if (!supabase || !uid) {
      setProfile(null);
      return;
    }
    let alive = true;
    supabase
      .from('profiles')
      .select('id, handle')
      .eq('id', uid)
      .single()
      .then(({ data }) => {
        if (alive && data) setProfile({ id: data.id, handle: data.handle });
      });
    return () => {
      alive = false;
    };
  }, [uid]);

  const value = useMemo<Auth>(
    () => ({
      available: !!supabase,
      ready,
      session,
      profile,
      linkError,
      sendLink: async (email) => {
        if (!supabase) return null;
        setLinkError(null);
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: true,
            // Back into this app: Expo Go's exp://… address now, mindspace://auth in a build.
            emailRedirectTo:
              Platform.OS === 'web' ? `${window.location.origin}/auth` : Linking.createURL('auth'),
          },
        });
        return say(error);
      },
      verifyCode: async (email, code) => {
        if (!supabase) return null;
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code.trim(),
          type: 'email',
        });
        return say(error);
      },
      setHandle: async (raw) => {
        if (!supabase || !uid) return null;
        const handle = cleanHandle(raw);
        if (!HANDLE_RE.test(handle))
          return '3 à 24 caractères : lettres, chiffres, point ou tiret bas.';
        const { error } = await supabase.from('profiles').update({ handle }).eq('id', uid);
        if (!error) setProfile((p) => (p ? { ...p, handle } : p));
        return say(error);
      },
      signOut: async () => {
        await supabase?.auth.signOut();
      },
      deleteAccount: async () => {
        if (!supabase || !uid) return null;
        // Files first (the database cannot delete them), then the account itself.
        const bucket = supabase.storage.from('images');
        const { data: files } = await bucket.list(uid, { limit: 1000 });
        if (files?.length) await bucket.remove(files.map((f) => `${uid}/${f.name}`));
        const { error } = await supabase.rpc('delete_my_account');
        if (error) return say(error);
        await supabase.auth.signOut();
        return null;
      },
    }),
    [ready, session, profile, uid, linkError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const a = useContext(AuthContext);
  if (!a) throw new Error('useAuth outside AuthProvider');
  return a;
}
