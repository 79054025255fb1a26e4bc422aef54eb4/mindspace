import * as ImagePicker from 'expo-image-picker';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BrainView } from '../components/BrainView';
import { AquaButton, Glass, GlassButton, tap } from '../components/Glass';
import { ImageEditor } from '../components/ImageEditor';
import { Slider } from '../components/Slider';
import { CameraTarget, clamp, EYE, fromPolar, newTarget, polar } from '../scene';
import { PagerContext, uid, useBrain } from '../store';
import { colors } from '../theme';
import { Format, Item } from '../types';

const BRAIN_PAGE = 2;
const formatFor = (w: number, h: number): Format => (w / h > 1.2 ? 'landscape' : w / h < 0.85 ? 'portrait' : 'square');

/** Right screen: your own brain, a 360° Frutiger Aero world you fill with images. */
export function BrainScreen() {
  const { width, height } = useWindowDimensions();
  const { page } = useContext(PagerContext);
  const { brain, addItem, updateItem, removeItem } = useBrain();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const cam = useRef<CameraTarget>(newTarget());
  const active = page === BRAIN_PAGE;

  // Every time you enter your brain you "spawn" in it again.
  const [visit, setVisit] = useState(0);
  const welcome = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) return;
    cam.current = newTarget();
    setVisit((n) => n + 1);
    welcome.setValue(0);
    Animated.sequence([
      Animated.delay(500),
      Animated.spring(welcome, { toValue: 1, useNativeDriver: true, bounciness: 10 }),
      Animated.delay(1600),
      Animated.timing(welcome, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [active, welcome]);

  const selected = brain.items.find((i) => i.id === selectedId) ?? null;
  const empty = brain.items.length === 0;

  const addImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const imgW = a.width || 1000;
    const imgH = a.height || 1000;
    // New images appear right in front of where you are looking.
    const t = cam.current;
    const dist = 3.2;
    setEditing({
      isNew: true,
      item: {
        id: uid(),
        uri: a.uri,
        imgW,
        imgH,
        format: formatFor(imgW, imgH),
        shape: 'rounded',
        scale: 1,
        x: 0,
        y: 0,
        pos: fromPolar(t.yaw, dist, clamp(EYE + Math.tan(t.pitch) * dist, 0.6, 3.5)),
        size: 1.2,
      },
    });
  };

  const share = async () => {
    const message = 'Viens dans mon cerveau 🫧 https://mindspace.app/@moi';
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard?.writeText(message);
      } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } else Share.share({ message });
  };

  const sp = selected ? polar(selected.pos) : null;

  return (
    <View style={styles.screen}>
      <BrainView
        key={visit}
        brain={brain}
        width={width}
        height={height}
        mode="edit"
        live={active}
        spawn
        camRef={cam}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onMoveItem={updateItem}
      />

      <View style={styles.header} pointerEvents="box-none">
        <Glass radius={22} style={styles.titleCard}>
          <Text style={styles.title}>Mon cerveau</Text>
          <Text style={styles.caption}>moi · Paris</Text>
        </Glass>
        <GlassButton label={copied ? 'Lien copié ✓' : 'Partager'} onPress={share} />
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.welcome,
          { opacity: welcome, transform: [{ scale: welcome.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
        ]}
      >
        <Glass radius={999} style={styles.welcomePill}>
          <Text style={styles.welcomeText}>Bienvenue dans ton cerveau ✦</Text>
        </Glass>
      </Animated.View>

      <View style={styles.bottom} pointerEvents="box-none">
        {selected && sp ? (
          <Glass style={styles.card}>
            <Text style={styles.hint}>Glisse l'image pour la faire tourner autour de toi</Text>
            <Slider
              label="Distance"
              value={sp.dist}
              min={1.5}
              max={20}
              onChange={(d) => updateItem({ ...selected, pos: fromPolar(sp.az, d, selected.pos[1]) })}
            />
            <Slider
              label="Taille"
              value={selected.size}
              min={0.3}
              max={4}
              onChange={(s) => updateItem({ ...selected, size: s })}
            />
            <View style={styles.row}>
              <GlassButton label="Découper" onPress={() => setEditing({ item: selected, isNew: false })} />
              <GlassButton
                label="Retirer"
                danger
                onPress={() => {
                  removeItem(selected.id);
                  setSelectedId(null);
                }}
              />
              <AquaButton label="OK" onPress={() => setSelectedId(null)} />
            </View>
          </Glass>
        ) : empty ? (
          <Glass style={[styles.card, { alignItems: 'center', paddingVertical: 22 }]}>
            <Text style={styles.emptyTitle}>Ton cerveau est encore vide</Text>
            <Text style={styles.emptyText}>
              Pose ta première image, elle flottera ici.{'\n'}Tourne autour de toi, et touche les bulles 🫧
            </Text>
            <AquaButton big label="+ Ajouter une image" onPress={addImage} style={{ marginTop: 14 }} />
          </Glass>
        ) : (
          <View style={styles.row}>
            <AquaButton big label="+ Image" onPress={addImage} />
            <GlassButton
              label="Recentrer"
              onPress={() => {
                cam.current.yaw = Math.round(cam.current.yaw / (2 * Math.PI)) * 2 * Math.PI;
                cam.current.pitch = 0.04;
                cam.current.dolly = 0;
                cam.current.spin = 0;
              }}
            />
          </View>
        )}
      </View>

      <ImageEditor
        item={editing?.item ?? null}
        isNew={editing?.isNew}
        onClose={() => setEditing(null)}
        onSave={(it) => {
          if (editing?.isNew) {
            addItem(it);
            tap('medium');
          } else updateItem(it);
          setSelectedId(it.id);
          setEditing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#8FD3F7' },
  header: {
    position: 'absolute',
    top: 108,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleCard: { paddingHorizontal: 16, paddingVertical: 9 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, color: colors.ink },
  caption: { fontSize: 12, color: '#4A5A6A' },
  welcome: { position: 'absolute', top: '42%', alignSelf: 'center' },
  welcomePill: { paddingHorizontal: 22, paddingVertical: 14 },
  welcomeText: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 34, alignItems: 'center' },
  card: { alignSelf: 'stretch', maxWidth: 520, width: '100%', marginHorizontal: 'auto', padding: 16, gap: 8 },
  hint: { fontSize: 13, color: '#4A5A6A', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  emptyText: { fontSize: 14, color: '#3F5164', textAlign: 'center', marginTop: 6, lineHeight: 20 },
});
