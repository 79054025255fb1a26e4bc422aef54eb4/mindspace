import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { distanceM, keepInside, NEAR_YOU_M, PLACE_RADIUS_M, pinPlace, placeLabel } from '../place';
import { label, Palette, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { MyPlace } from '../types';
import { PrimaryButton, tap } from './Glass';
import { LatLon, PlaceMap } from './PlaceMap';

type Status = 'locating' | 'denied' | 'error' | 'ready';

/**
 * "Where is my brain?": put a pin on a spot that means something to you, within ~5 km of where
 * you are now. Your position is read once, at low accuracy, and never saved; the pin is never
 * put there for you (you have to place it), and a warning shows when it is very close to you.
 * Only the pin is kept, exactly where you put it, until you change it (back home from Korea,
 * your brain still says Korea).
 */
export function PlacePicker({
  visible,
  current,
  onClose,
  onSave,
}: {
  visible: boolean;
  current?: MyPlace;
  onClose: () => void;
  onSave: (p: MyPlace) => void;
}) {
  const { colors } = useTheme();
  const st = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const [status, setStatus] = useState<Status>('locating');
  const [center, setCenter] = useState<LatLon | null>(null);
  const [chosen, setChosen] = useState<LatLon | null>(null);
  const [name, setName] = useState<string | null>(null);
  /** The pin was put by you (touch or drag): until then there is nothing to save. */
  const [placed, setPlaced] = useState(false);
  /** Bumped by « Réessayer ». */
  const [attempt, setAttempt] = useState(0);

  // Where am I (roughly)? Once per opening.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setStatus('locating');
    setName(null);
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) {
          if (alive) setStatus('denied');
          return;
        }
        // The phone's last known position answers at once; a fresh fix can take long indoors
        // (or never come): we give it 10 s at most.
        const pos =
          (await Location.getLastKnownPositionAsync({ maxAge: 60 * 60 * 1000 }).catch(
            () => null
          )) ??
          (await Promise.race([
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
            new Promise<null>((r) => setTimeout(() => r(null), 10_000)),
          ]));
        if (!alive) return;
        if (!pos) {
          setStatus('error');
          return;
        }
        const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCenter(here);
        // Keep the current pin if it is around here. Otherwise the map opens on where you are
        // but with no pin to save: you put it yourself (never your position by default).
        const keep = current && distanceM(here, current) <= PLACE_RADIUS_M;
        setChosen(keep ? { lat: current!.lat, lon: current!.lon } : here);
        setPlaced(!!keep);
        setStatus('ready');
      } catch {
        if (alive) setStatus('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, current, attempt]);

  // The name of the chosen point (after a short pause while the pin moves).
  useEffect(() => {
    if (!chosen) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const [a] = await Location.reverseGeocodeAsync({
          latitude: chosen.lat,
          longitude: chosen.lon,
        });
        if (alive) setName(a ? placeLabel(a) : 'Lieu choisi');
      } catch {
        if (alive) setName('Lieu choisi');
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [chosen]);

  const km = center && chosen ? distanceM(center, chosen) / 1000 : 0;
  const nearYou = placed && km * 1000 < NEAR_YOU_M;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={st.sheet}>
        <View style={st.grip} />
        <View style={st.head}>
          <Text style={st.title}>Où est ton cerveau ?</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
        </View>
        <Text style={st.text}>
          Pose ton pin sur un endroit qui te ressemble, jusqu’à 5 km autour de toi. Il reste là tant
          que tu ne le changes pas, même si tu voyages.
        </Text>

        {status === 'ready' && center && chosen ? (
          <>
            <PlaceMap
              center={center}
              value={chosen}
              showPin={placed}
              onChange={(p) => {
                tap('select');
                setChosen(p);
                setPlaced(true);
              }}
              height={Math.min(380, height * 0.42)}
              width={width - 32}
            />
            {placed ? (
              <View style={st.row}>
                <Ionicons name="location" size={18} color={colors.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={st.place}>{name ?? '…'}</Text>
                  <Text style={label}>
                    {km < 1
                      ? `À ${Math.round(km * 1000)} m de toi`
                      : `À ${km.toFixed(1).replace('.', ',')} km de toi`}
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={st.hint}>
                Touche la carte pour poser ton pin : un café, un parc, un lieu qui te ressemble.
              </Text>
            )}
            {nearYou && (
              <View style={st.warn}>
                <Ionicons name="warning-outline" size={18} color={colors.ink} />
                <Text style={st.warnText}>
                  Ce pin est tout près de là où tu es. Tout le monde pourra le voir : ne le mets pas
                  chez toi.
                </Text>
              </View>
            )}
            <PrimaryButton
              big
              label="Mettre mon cerveau ici"
              style={{ alignSelf: 'center', marginTop: 6, opacity: placed ? 1 : 0.4 }}
              onPress={() => {
                if (!placed) return;
                tap('medium');
                onSave({ ...pinPlace(chosen), label: name ?? 'Lieu choisi', setAt: Date.now() });
              }}
            />
          </>
        ) : status === 'locating' ? (
          <View style={st.notice}>
            <ActivityIndicator size="large" />
            <Text style={st.noticeText}>Je cherche où tu es, à peu près…</Text>
          </View>
        ) : (
          <View style={st.notice}>
            <Ionicons name="location-outline" size={30} color={colors.ink} />
            <Text style={st.noticeText}>
              {status === 'denied'
                ? 'Mindspace a besoin de savoir à peu près où tu es pour te proposer des points autour de toi. Ta position n’est jamais enregistrée.'
                : 'Impossible de savoir où tu es pour l’instant. Réessaie dans un moment.'}
            </Text>
            {status === 'denied' ? (
              <Pressable onPress={() => Linking.openSettings().catch(() => {})} hitSlop={8}>
                <Text style={st.link}>Ouvrir les réglages</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => setAttempt((n) => n + 1)} hitSlop={8}>
                <Text style={st.link}>Réessayer</Text>
              </Pressable>
            )}
          </View>
        )}
        <Text style={[label, st.privacy]}>
          Ta position n’est jamais enregistrée · seul ton pin est gardé, visible par tous
        </Text>
      </View>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: c.bg,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: 8,
      paddingHorizontal: 16,
      paddingBottom: 34,
      gap: 12,
    },
    grip: { width: 36, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center' },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: c.ink },
    text: { fontSize: 14, lineHeight: 20, color: c.muted },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    place: { fontSize: 17, fontWeight: '700', color: c.ink },
    notice: { alignItems: 'center', gap: 12, paddingVertical: 30, paddingHorizontal: 12 },
    noticeText: { fontSize: 14, lineHeight: 20, color: c.muted, textAlign: 'center' },
    link: { fontSize: 15, fontWeight: '600', color: c.ink, textDecorationLine: 'underline' },
    privacy: { textAlign: 'center' },
    hint: { fontSize: 15, lineHeight: 21, color: c.ink, fontWeight: '600', textAlign: 'center' },
    warn: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'flex-start',
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: c.field,
    },
    warnText: { flex: 1, fontSize: 13, lineHeight: 18, color: c.ink },
  });
