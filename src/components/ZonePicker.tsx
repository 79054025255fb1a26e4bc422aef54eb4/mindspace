import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useBrain } from '../store';
import { colors, radius, type } from '../theme';
import { Zone } from '../types';

/** Bottom sheet: "dans quelle zone de ta tête ?" */
export function ZonePicker({ visible, onPick, onClose }: { visible: boolean; onPick: (z: Zone) => void; onClose: () => void }) {
  const { brain, addZone } = useBrain();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.grip} />
          <Text style={[type.heading, { marginBottom: 12 }]}>Garder dans…</Text>
          {brain.zones.map((z) => (
            <Pressable key={z.id} style={styles.row} onPress={() => onPick(z)}>
              <Text style={type.body}>{z.name}</Text>
              <Text style={type.caption}>{z.tiles.length}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.row} onPress={() => onPick(addZone('Nouvelle zone'))}>
            <Text style={[type.body, { color: colors.muted }]}>+ Nouvelle zone</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  grip: { width: 36, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
});
