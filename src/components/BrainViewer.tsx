import React, { useRef } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CameraState } from '../three/BrainScene';
import { colors } from '../theme';
import { Person } from '../types';
import { BrainView } from './BrainView';

/** Full screen visit of someone's brain: turn, pinch or +/− to zoom. */
export function BrainViewer({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const cam = useRef<CameraState>({ yaw: 0, pitch: 0.12, zoom: 1 });
  if (!person) return null;
  const zoom = (k: number) => {
    cam.current.zoom = Math.min(1.3, Math.max(0.45, cam.current.zoom * k));
  };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: colors.room }]}>
        <BrainView brain={person.brain} width={width} height={height} mode="view" camRef={cam} />
        <View style={styles.top} pointerEvents="box-none">
          <View style={styles.who}>
            <Image source={{ uri: person.avatar }} style={styles.avatar} />
            <View>
              <Text style={styles.name}>{person.name}</Text>
              <Text style={styles.place}>{person.place}</Text>
            </View>
          </View>
          <Pressable onPress={onClose} style={styles.close} hitSlop={10}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.zoom} pointerEvents="box-none">
          <Pressable style={styles.round} onPress={() => zoom(1.2)}>
            <Text style={styles.roundText}>−</Text>
          </Pressable>
          <Pressable style={styles.round} onPress={() => zoom(1 / 1.2)}>
            <Text style={styles.roundText}>+</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const pill = {
  backgroundColor: 'rgba(255,255,255,0.92)',
  borderRadius: 999,
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.line },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  place: { fontSize: 13, color: colors.muted },
  close: { ...pill, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, color: colors.ink },
  zoom: { position: 'absolute', bottom: 44, alignSelf: 'center', flexDirection: 'row', gap: 10 },
  round: { ...pill, width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  roundText: { fontSize: 22, color: colors.ink },
});
