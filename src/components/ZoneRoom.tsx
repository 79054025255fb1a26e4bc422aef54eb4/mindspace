import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useBrain } from '../store';
import { colors, radius, type } from '../theme';
import { Tile, TileFormat, Zone } from '../types';
import { TileEditor } from './TileEditor';
import { TileView } from './TileView';

const formatFor = (w?: number, h?: number): TileFormat => {
  if (!w || !h) return 'square';
  const r = w / h;
  if (r > 1.2) return 'landscape';
  if (r < 0.85) return 'portrait';
  return 'square';
};

/**
 * Inside one zone: the "white room" where the images hang like a gallery wall.
 * When `zoneId` belongs to the current user, it is editable; otherwise pass `readOnlyZone`.
 */
export function ZoneRoom({
  zoneId,
  readOnlyZone,
  onClose,
}: {
  zoneId?: string;
  readOnlyZone?: Zone;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const store = useBrain();
  const zone = readOnlyZone ?? store.brain.zones.find((z) => z.id === zoneId);
  const editable = !readOnlyZone;
  const [editing, setEditing] = useState<Tile | null>(null);

  if (!zone) return null;

  const pad = 20;
  const gap = 12;
  const full = Math.min(width, 720) - pad * 2;
  const half = (full - gap) / 2;

  const addFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    store.addTile(zone.id, a.uri, formatFor(a.width, a.height));
  };

  const deleteZone = () => {
    const go = () => {
      store.removeZone(zone.id);
      onClose();
    };
    // Alert buttons are not supported on web; fall back to confirm().
    if (Platform.OS === 'web') {
      if (window.confirm(`Supprimer la zone « ${zone.name} » ?`)) go();
      return;
    }
    Alert.alert('Supprimer la zone ?', zone.name, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.link}>‹ Retour</Text>
          </Pressable>
          {editable && (
            <Pressable onPress={deleteZone} hitSlop={12}>
              <Text style={[styles.link, { color: colors.muted }]}>Supprimer</Text>
            </Pressable>
          )}
        </View>

        <ScrollView contentContainerStyle={{ padding: pad, paddingBottom: 120, alignSelf: 'center', width: full + pad * 2 }}>
          {editable ? (
            <TextInput
              value={zone.name}
              onChangeText={(t) => store.renameZone(zone.id, t)}
              style={[type.title, styles.titleInput]}
              placeholder="Nom de la zone"
            />
          ) : (
            <Text style={type.title}>{zone.name}</Text>
          )}
          <Text style={[type.caption, { marginBottom: 20 }]}>
            {zone.tiles.length} image{zone.tiles.length > 1 ? 's' : ''}
            {editable ? ' · touche une image pour la recadrer' : ''}
          </Text>

          {zone.tiles.length === 0 && (
            <View style={styles.emptyRoom}>
              <Text style={type.caption}>Une salle vide. Ajoute ta première image.</Text>
            </View>
          )}

          <View style={styles.wall}>
            {zone.tiles.map((t) => (
              <Pressable key={t.id} disabled={!editable} onPress={() => setEditing(t)}>
                <TileView tile={t} width={t.format === 'landscape' ? full : half} />
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {editable && (
          <Pressable style={styles.fab} onPress={addFromGallery}>
            <Text style={styles.fabText}>+ Ajouter une image</Text>
          </Pressable>
        )}

        <TileEditor
          tile={editing}
          onClose={() => setEditing(null)}
          onSave={(t) => {
            store.updateTile(zone.id, t);
            setEditing(null);
          }}
          onDelete={(t) => {
            store.removeTile(zone.id, t.id);
            setEditing(null);
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 58, paddingBottom: 8 },
  link: { fontSize: 16, color: colors.ink },
  titleInput: { padding: 0, marginBottom: 4 },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' },
  emptyRoom: { height: 220, borderRadius: radius.lg, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  fab: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
  },
  fabText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
