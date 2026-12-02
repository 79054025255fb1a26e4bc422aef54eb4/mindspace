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
import { distanceM, NEAR_YOU_M, PLACE_RADIUS_M, pinPlace, townOf } from '../place';
import { label, Palette, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { MyPlace } from '../types';
import { PrimaryButton, tap } from './Glass';
import { LatLon, PlaceMap } from './PlaceMap';
import { DragSheet, SheetTop } from './Sheet';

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
  /** The town of the pin ("Paris, France"), and the place itself when one was touched. */
  const [name, setName] = useState<string | null>(null);
  const [spot, setSpot] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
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
        setSpot(keep ? current!.spot : undefined);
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

  // The town of the pin (after a short pause while it moves).
  useEffect(() => {
    if (!chosen || !placed) return;
    let alive = true;
    setName(null);
    const t = setTimeout(async () => {
      const town = await townOf(chosen);
      if (alive) setName(town);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [chosen, placed]);

  const save = async () => {
    if (!chosen || !placed || saving) return;
    tap('medium');
    setSaving(true);
    // Never saved without a real name: ask now if the pause above has not answered yet.
    const town = name ?? (await townOf(chosen)) ?? 'Ville inconnue';
    setSaving(false);
    onSave({ ...pinPlace(chosen), label: town, spot, setAt: Date.now() });
  };

  const km = center && chosen ? distanceM(center, chosen) / 1000 : 0;
  const nearYou = placed && km * 1000 < NEAR_YOU_M;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <DragSheet onClose={onClose} style={st.sheet}>
        <SheetTop>
          <View style={st.grip} />
          <View style={st.head}>
            <Text style={st.title}>Ton lieu</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>
        </SheetTop>
        <Text style={st.text}>Pose un pin à moins de 5 km de toi.</Text>

        {status === 'ready' && center && chosen ? (
          <>
            <PlaceMap
              center={center}
              value={chosen}
              showPin={placed}
              onChange={(p, poi) => {
                tap('select');
                setChosen(p);
                setSpot(poi);
                setPlaced(true);
              }}
              height={Math.min(380, height * 0.42)}
              width={width - 32}
            />
            {placed ? (
              <View style={st.row}>
                <Ionicons name="location" size={18} color={colors.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={st.place} numberOfLines={1}>
                    {spot ?? name?.split(',')[0] ?? '…'}
                  </Text>
                  <Text style={label} numberOfLines={1}>
                    {[spot ? name?.split(',')[0] : null, distance(km)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={st.hint}>Touche la carte ou un lieu.</Text>
            )}
            {nearYou && (
              <View style={st.warn}>
                <Ionicons name="warning-outline" size={18} color={colors.ink} />
                <Text style={st.warnText}>Tout près de toi. Tout le monde verra ce pin.</Text>
              </View>
            )}
            <PrimaryButton
              big
              label={saving ? '…' : 'Choisir ce lieu'}
              style={{ alignSelf: 'center', marginTop: 6, opacity: placed ? 1 : 0.4 }}
              onPress={save}
            />
          </>
        ) : status === 'locating' ? (
          <View style={st.notice}>
            <ActivityIndicator size="large" />
            <Text style={st.noticeText}>Localisation…</Text>
          </View>
        ) : (
          <View style={st.notice}>
            <Ionicons name="location-outline" size={30} color={colors.ink} />
            <Text style={st.noticeText}>
              {status === 'denied'
                ? 'Autorise la localisation pour voir les lieux autour de toi.'
                : 'Position introuvable.'}
            </Text>
            {status === 'denied' ? (
              <Pressable onPress={() => Linking.openSettings().catch(() => {})} hitSlop={8}>
                <Text style={st.link}>Ouvrir Réglages</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => setAttempt((n) => n + 1)} hitSlop={8}>
                <Text style={st.link}>Réessayer</Text>
              </Pressable>
            )}
          </View>
        )}
        <Text style={[label, st.privacy]}>Ta position n’est jamais enregistrée</Text>
      </DragSheet>
    </Modal>
  );
}

/** "À 350 m" / "À 2,4 km". */
const distance = (km: number) => {
  const m = Math.max(10, Math.round(km * 100) * 10);
  return m < 1000 ? `À ${m} m` : `À ${km.toFixed(1).replace('.', ',').replace(',0', '')} km`;
};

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
