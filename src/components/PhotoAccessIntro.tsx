import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { getPhotoAccess, requestPhotoAccess } from '../photos';
import { Palette, accent, label } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { PrimaryButton } from './Glass';

const SEEN = 'mindspace.intro.photos.v1';

/**
 * First launch, like Snapchat: ask once for the photo library, explained in one sentence.
 * "Plus tard" is always possible (stores require it): the drawer can ask again later.
 */
export function PhotoAccessIntro() {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const seen = await AsyncStorage.getItem(SEEN).catch(() => '1');
      if (seen) return;
      const access = await getPhotoAccess();
      if (!cancelled && access === 'undetermined') setShow(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const done = () => {
    AsyncStorage.setItem(SEEN, '1').catch(() => {});
    setShow(false);
  };

  if (!show) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={done}>
      <View style={styles.screen}>
        <View style={styles.art}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View
              key={i}
              style={[
                styles.frame,
                { transform: [{ rotate: `${(i - 2.5) * 4}deg` }, { translateY: (i % 2) * 10 }] },
              ]}
            />
          ))}
          <View style={styles.icon}>
            <Ionicons name="images" size={30} color={colors.ink} />
          </View>
        </View>
        <Text style={label}>Mindspace · Bienvenue</Text>
        <Text style={styles.title}>Ton cerveau se construit avec tes images</Text>
        <Text style={styles.text}>
          Autorise l’accès à tes photos pour les faire défiler pendant que tu construis. Elles
          restent sur ton téléphone : seules celles que tu colles au mur entrent dans ton cerveau.
        </Text>
        <PrimaryButton
          big
          label="Autoriser l’accès aux photos"
          style={{ marginTop: 28 }}
          onPress={async () => {
            await requestPhotoAccess();
            done();
          }}
        />
        <Pressable onPress={done} hitSlop={10} style={{ marginTop: 18 }}>
          <Text style={styles.later}>Plus tard</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.bg,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
    },
    art: {
      width: 220,
      height: 130,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      marginBottom: 28,
    },
    frame: {
      width: 44,
      height: 58,
      marginHorizontal: -4,
      borderRadius: 10,
      backgroundColor: c.feed,
      borderWidth: 2,
      borderColor: c.surface,
      shadowColor: '#5B6B90',
      shadowOpacity: 0.18,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
    },
    icon: {
      position: 'absolute',
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: accent,
    },
    title: {
      fontSize: 26,
      fontWeight: '700',
      letterSpacing: -0.6,
      color: c.ink,
      textAlign: 'center',
      marginTop: 10,
    },
    text: {
      fontSize: 15,
      lineHeight: 22,
      color: c.muted,
      textAlign: 'center',
      marginTop: 12,
      maxWidth: 420,
    },
    later: { fontSize: 15, color: c.muted, fontWeight: '600' },
  });
