import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BrainView } from '../components/BrainView';
import { ImageEditor } from '../components/ImageEditor';
import { Slider } from '../components/Slider';
import { uid, useBrain } from '../store';
import { colors, radius, shadow } from '../theme';
import { Format, Item, roomColors, RoomSize, roomDims } from '../types';

const formatFor = (w: number, h: number): Format => (w / h > 1.2 ? 'landscape' : w / h < 0.85 ? 'portrait' : 'square');

const SIZES: { key: RoomSize; label: string }[] = [
  { key: 'S', label: 'Petit' },
  { key: 'M', label: 'Moyen' },
  { key: 'L', label: 'Grand' },
];

/** Right screen: your own brain, a room you arrange. */
export function BrainScreen() {
  const { width, height } = useWindowDimensions();
  const { brain, setColor, setSize, addItem, updateItem, removeItem } = useBrain();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'none' | 'color' | 'size'>('none');
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const selected = brain.items.find((i) => i.id === selectedId) ?? null;
  const { h, d } = roomDims[brain.size];
  const dark = brain.color === '#2B2C30';

  const addImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const imgW = a.width || 1000;
    const imgH = a.height || 1000;
    setEditing({
      isNew: true,
      item: {
        id: uid(),
        uri: a.uri,
        imgW,
        imgH,
        format: formatFor(imgW, imgH),
        shape: 'rect',
        scale: 1,
        x: 0,
        y: 0,
        pos: [0, h * 0.45, 0],
        size: Math.min(1.2, h * 0.45),
      },
    });
  };

  const share = async () => {
    const message = 'Viens dans mon cerveau 🧠 https://mindspace.app/@moi';
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard?.writeText(message);
      } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } else Share.share({ message });
  };

  return (
    <View style={[styles.screen, { backgroundColor: brain.color }]}>
      <BrainView
        brain={brain}
        width={width}
        height={height}
        mode="edit"
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          setPanel('none');
        }}
        onMoveItem={updateItem}
      />

      <View style={styles.header} pointerEvents="box-none">
        <View>
          <Text style={[styles.title, dark && { color: '#fff' }]}>Mon cerveau</Text>
          <Text style={[styles.caption, dark && { color: '#aaa' }]}>moi · Paris</Text>
        </View>
        <Pressable onPress={share} style={styles.pill}>
          <Text style={styles.pillText}>{copied ? 'Lien copié' : 'Partager'}</Text>
        </Pressable>
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        {selected ? (
          <View style={styles.card}>
            <Text style={styles.hint}>Glisse l'image pour la déplacer</Text>
            <Slider
              label="Profondeur"
              value={-selected.pos[2]}
              min={-d / 2}
              max={d / 2 - 0.02}
              onChange={(v) => updateItem({ ...selected, pos: [selected.pos[0], selected.pos[1], -v] })}
            />
            <Slider
              label="Taille"
              value={selected.size}
              min={0.3}
              max={h * 0.95}
              onChange={(v) => updateItem({ ...selected, size: v })}
            />
            <View style={styles.row}>
              <Pressable style={styles.btn} onPress={() => setEditing({ item: selected, isNew: false })}>
                <Text style={styles.btnText}>Découper</Text>
              </Pressable>
              <Pressable
                style={styles.btn}
                onPress={() => {
                  removeItem(selected.id);
                  setSelectedId(null);
                }}
              >
                <Text style={[styles.btnText, { color: '#C0392B' }]}>Retirer</Text>
              </Pressable>
              <Pressable style={[styles.btn, styles.btnDark]} onPress={() => setSelectedId(null)}>
                <Text style={[styles.btnText, { color: '#fff' }]}>OK</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            {panel === 'color' && (
              <View style={[styles.card, styles.row]}>
                {roomColors.map((c) => (
                  <Pressable
                    key={c.value}
                    onPress={() => setColor(c.value)}
                    style={[styles.swatch, { backgroundColor: c.value }, brain.color === c.value && styles.swatchOn]}
                    accessibilityLabel={c.name}
                  />
                ))}
              </View>
            )}
            {panel === 'size' && (
              <View style={[styles.card, styles.row]}>
                {SIZES.map((s) => (
                  <Pressable
                    key={s.key}
                    onPress={() => setSize(s.key)}
                    style={[styles.btn, brain.size === s.key && styles.btnDark]}
                  >
                    <Text style={[styles.btnText, brain.size === s.key && { color: '#fff' }]}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={[styles.toolbar, shadow]}>
              <Pressable style={[styles.tool, styles.btnDark]} onPress={addImage}>
                <Text style={[styles.btnText, { color: '#fff' }]}>+ Image</Text>
              </Pressable>
              <Pressable style={styles.tool} onPress={() => setPanel(panel === 'color' ? 'none' : 'color')}>
                <Text style={styles.btnText}>Couleur</Text>
              </Pressable>
              <Pressable style={styles.tool} onPress={() => setPanel(panel === 'size' ? 'none' : 'size')}>
                <Text style={styles.btnText}>Taille</Text>
              </Pressable>
            </View>
            <Text style={[styles.caption, { textAlign: 'center' }, dark && { color: '#aaa' }]}>
              Glisse ou penche le téléphone · touche une image pour la modifier
            </Text>
          </>
        )}
      </View>

      <ImageEditor
        item={editing?.item ?? null}
        isNew={editing?.isNew}
        onClose={() => setEditing(null)}
        onSave={(it) => {
          if (editing?.isNew) addItem(it);
          else updateItem(it);
          setSelectedId(it.id);
          setEditing(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    position: 'absolute',
    top: 108,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5, color: colors.ink },
  caption: { fontSize: 13, color: colors.muted },
  pill: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 34, gap: 10, alignItems: 'center' },
  card: {
    alignSelf: 'stretch',
    maxWidth: 520,
    width: '100%',
    marginHorizontal: 'auto',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
    ...shadow,
  },
  hint: { fontSize: 13, color: colors.muted, textAlign: 'center', marginBottom: 2 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' },
  toolbar: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 999,
    padding: 6,
  },
  tool: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  btn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  btnDark: { backgroundColor: colors.ink, borderColor: colors.ink },
  btnText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.line },
  swatchOn: { borderWidth: 2.5, borderColor: colors.ink },
});
