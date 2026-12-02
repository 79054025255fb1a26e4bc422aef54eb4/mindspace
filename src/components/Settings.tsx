import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import React, { useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ThemeMode, useStyles, useTheme } from '../ThemeContext';
import { label, Palette, radius } from '../theme';
import { PillFill, tap } from './Glass';
import { DragSheet, SheetTop } from './Sheet';
import { AccountCard } from './AccountCard';
import { useAuth } from '../lib/auth';

const SIZE = 46;

/**
 * Round settings button (top left). A device-like button: a soft grey translucent halo, a glossy
 * graphite disc and a white gear, the way Expo Go draws its round buttons.
 */
export function SettingsButton({ blur = true }: { blur?: boolean }) {
  const [open, setOpen] = useState(false);
  const s = useRef(new Animated.Value(1)).current;
  const spring = (v: number) =>
    Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 12 }).start();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Paramètres"
        hitSlop={6}
        onPressIn={() => spring(0.9)}
        onPressOut={() => spring(1)}
        onPress={() => {
          tap('light');
          setOpen(true);
        }}
      >
        <Animated.View style={[styles.halo, { transform: [{ scale: s }] }]}>
          {blur && <BlurView intensity={30} tint="light" style={StyleSheet.absoluteFill} />}
          <View style={styles.haloTint} />
          <View style={styles.disc}>
            <LinearGradient
              colors={['#A3AAB6', '#6F7785', '#4A515D']}
              locations={[0, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']}
              style={styles.discGloss}
            />
            <View style={styles.discRim} />
            <Ionicons name="settings-sharp" size={19} color="#FFFFFF" style={styles.gear} />
          </View>
        </Animated.View>
      </Pressable>
      <SettingsSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const MODES: {
  key: ThemeMode;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}[] = [
  { key: 'system', label: 'Auto', icon: 'phone-portrait-outline' },
  { key: 'light', label: 'Clair', icon: 'sunny-outline' },
  { key: 'dark', label: 'Sombre', icon: 'moon-outline' },
];

function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { mode, setMode, colors } = useTheme();
  const st = useStyles(makeStyles);
  const version = Constants.expoConfig?.version ?? '0.0.1';
  const { available } = useAuth();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <DragSheet onClose={onClose} style={st.sheet}>
        <SheetTop>
          <View style={st.grip} />
          <View style={st.head}>
            <Text style={st.title}>Paramètres</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>
        </SheetTop>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          {available && (
            <>
              <Text style={[label, st.section]}>Compte</Text>
              <View style={st.card}>
                <AccountCard />
              </View>
            </>
          )}
          <Text style={[label, st.section]}>Apparence</Text>
          <View style={st.card}>
            <View style={st.segment}>
              {MODES.map((m) => {
                const on = mode === m.key;
                return (
                  <Pressable
                    key={m.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      tap('select');
                      setMode(m.key);
                    }}
                    style={st.segTab}
                  >
                    {on && <PillFill />}
                    <Ionicons
                      name={m.icon}
                      size={16}
                      color={on ? colors.primaryText : colors.soft}
                    />
                    <Text style={[st.segText, on && { color: colors.primaryText }]}>{m.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={st.note}>« Auto » suit ton téléphone. Les cerveaux restent blancs.</Text>
          </View>

          <Text style={[label, st.section]}>Confidentialité</Text>
          <View style={st.card}>
            <Row
              icon="location-outline"
              text="Ta position n’est jamais enregistrée. Seul ton pin est visible."
            />
            <Row
              icon="image-outline"
              text="Tes photos restent sur ton téléphone. Celles au mur sont allégées, sans données GPS."
            />
          </View>

          <Text style={[label, st.section]}>Bientôt</Text>
          <View style={st.card}>
            {!available && (
              <Row icon="person-circle-outline" text="Compte et sauvegarde en ligne" />
            )}
            <Row icon="color-palette-outline" text="Couleurs d’intérieur" />
          </View>

          <Text style={[label, st.footer]}>Mindspace · viens dans ma tête · v{version}</Text>
        </ScrollView>
      </DragSheet>
    </Modal>
  );
}

function Row({
  icon,
  text,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  text: string;
}) {
  const { colors } = useTheme();
  const st = useStyles(makeStyles);
  return (
    <View style={st.row}>
      <Ionicons name={icon} size={20} color={colors.ink} />
      <Text style={st.rowText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  haloTint: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(132,140,154,0.38)' },
  disc: {
    width: SIZE - 10,
    height: SIZE - 10,
    borderRadius: (SIZE - 10) / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discGloss: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: 1,
    height: '48%',
    borderRadius: 999,
  },
  discRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  gear: {
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowRadius: 2,
    textShadowOffset: { width: 0, height: 1 },
  },
});

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: '86%',
      backgroundColor: c.bg,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: 8,
    },
    grip: {
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.line,
      alignSelf: 'center',
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 6,
    },
    title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5, color: c.ink },
    body: { paddingHorizontal: 16, paddingBottom: 44 },
    section: { marginTop: 18, marginBottom: 8, marginLeft: 4 },
    card: {
      backgroundColor: c.surface,
      borderRadius: radius.md,
      padding: 14,
      gap: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    segment: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: c.field },
    segTab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 999,
      overflow: 'hidden',
    },
    segText: { fontSize: 14, fontWeight: '600', color: c.soft },
    note: { fontSize: 13, lineHeight: 18, color: c.muted },
    row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    rowText: { flex: 1, fontSize: 14, lineHeight: 20, color: c.ink },
    footer: { textAlign: 'center', marginTop: 28 },
  });
