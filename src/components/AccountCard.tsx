import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { cleanHandle, useAuth } from '../lib/auth';
import { label, Palette, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { GlassButton, PrimaryButton, tap } from './Glass';

/**
 * The account, in the settings: sign in with a code received by e-mail, choose a pseudo,
 * sign out, delete the account. Short texts (CLAUDE.md, « Textes de l'interface »).
 */
export function AccountCard() {
  const auth = useAuth();
  const { colors } = useTheme();
  const st = useStyles(makeStyles);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [handle, setHandle] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (f: () => Promise<string | null>, after?: () => void) => {
    if (busy) return;
    tap('light');
    setBusy(true);
    setError(null);
    setNotice(null);
    const e = await f();
    setBusy(false);
    if (e) setError(e);
    else after?.();
  };

  if (!auth.ready) return <ActivityIndicator style={{ marginVertical: 12 }} />;

  const input = (props: React.ComponentProps<typeof TextInput>) => (
    <TextInput placeholderTextColor={colors.muted} style={st.input} editable={!busy} {...props} />
  );
  const feedback = (
    <>
      {error && <Text style={st.error}>{error}</Text>}
      {notice && <Text style={st.note}>{notice}</Text>}
    </>
  );

  // ---------- Signed out ----------
  if (!auth.session) {
    const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());
    if (step === 'email')
      return (
        <View style={st.box}>
          <Text style={st.title}>Connecte-toi pour sauvegarder ton cerveau.</Text>
          {input({
            value: email,
            onChangeText: setEmail,
            placeholder: 'nom@exemple.com',
            keyboardType: 'email-address',
            autoCapitalize: 'none',
            autoCorrect: false,
            autoComplete: 'email',
            textContentType: 'emailAddress',
            returnKeyType: 'send',
            onSubmitEditing: () =>
              validEmail &&
              run(
                () => auth.sendCode(email),
                () => setStep('code')
              ),
          })}
          {feedback}
          <PrimaryButton
            label={busy ? '…' : 'Recevoir un code'}
            style={{ alignSelf: 'center', opacity: validEmail ? 1 : 0.4 }}
            onPress={() =>
              validEmail &&
              run(
                () => auth.sendCode(email),
                () => setStep('code')
              )
            }
          />
        </View>
      );
    const validCode = /^\d{6,8}$/.test(code.trim());
    const verify = () => validCode && run(() => auth.verifyCode(email, code));
    return (
      <View style={st.box}>
        <Text style={st.title}>Code envoyé à {email.trim()}.</Text>
        {input({
          value: code,
          onChangeText: (t) => setCode(t.replace(/\D/g, '')),
          placeholder: '123456',
          keyboardType: 'number-pad',
          autoComplete: 'one-time-code',
          textContentType: 'oneTimeCode',
          maxLength: 8,
          returnKeyType: 'done',
          onSubmitEditing: verify,
        })}
        {feedback}
        <PrimaryButton
          label={busy ? '…' : 'Se connecter'}
          style={{ alignSelf: 'center', opacity: validCode ? 1 : 0.4 }}
          onPress={verify}
        />
        <View style={st.links}>
          <Pressable
            hitSlop={8}
            onPress={() =>
              run(
                () => auth.sendCode(email),
                () => setNotice('Nouveau code envoyé.')
              )
            }
          >
            <Text style={st.link}>Renvoyer le code</Text>
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => {
              setStep('email');
              setCode('');
              setError(null);
            }}
          >
            <Text style={st.link}>Changer d’adresse</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---------- Signed in ----------
  const current = auth.profile?.handle;
  const choosing = !current || editing;
  const save = () =>
    run(
      () => auth.setHandle(handle),
      () => setEditing(false)
    );
  const confirmDelete = () => {
    const go = () => run(() => auth.deleteAccount());
    const title = 'Supprimer ton compte ?';
    const msg = 'Ton cerveau et tes images seront effacés.';
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n${msg}`)) go();
      return;
    }
    Alert.alert(title, msg, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <View style={st.box}>
      <Text style={label}>{auth.session.user.email}</Text>
      {choosing ? (
        <>
          <Text style={st.title}>Choisis ton pseudo.</Text>
          <View style={st.handleRow}>
            <Text style={st.at}>@</Text>
            {input({
              value: handle,
              onChangeText: (t) => setHandle(cleanHandle(t)),
              placeholder: 'pseudo',
              autoCapitalize: 'none',
              autoCorrect: false,
              autoComplete: 'username',
              maxLength: 24,
              returnKeyType: 'done',
              onSubmitEditing: save,
              style: [st.input, { flex: 1 }],
            })}
          </View>
          {feedback}
          <PrimaryButton
            label={busy ? '…' : 'Choisir ce pseudo'}
            style={{ alignSelf: 'center', opacity: handle.length >= 3 ? 1 : 0.4 }}
            onPress={() => handle.length >= 3 && save()}
          />
        </>
      ) : (
        <View style={st.handleRow}>
          <Text style={st.handle}>@{current}</Text>
          <Pressable
            hitSlop={8}
            onPress={() => {
              setHandle(current ?? '');
              setEditing(true);
            }}
          >
            <Text style={st.link}>Modifier</Text>
          </Pressable>
        </View>
      )}
      {!choosing && feedback}
      <View style={st.actions}>
        <GlassButton
          label="Se déconnecter"
          onPress={() => run(async () => (await auth.signOut(), null))}
        />
        <GlassButton label="Supprimer le compte" danger onPress={confirmDelete} />
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    box: { gap: 12 },
    title: { fontSize: 15, fontWeight: '600', color: c.ink },
    input: {
      fontSize: 16,
      color: c.ink,
      backgroundColor: c.field,
      borderRadius: radius.sm,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    error: { fontSize: 13, color: '#E5484D' },
    note: { fontSize: 13, color: c.muted },
    links: { flexDirection: 'row', justifyContent: 'space-between' },
    link: { fontSize: 14, fontWeight: '600', color: c.ink, textDecorationLine: 'underline' },
    handleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    at: { fontSize: 17, fontWeight: '700', color: c.ink },
    handle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.ink },
    actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  });
