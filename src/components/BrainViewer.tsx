import React, { useRef } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CameraTarget, clamp, newTarget, walkLimit } from '../scene';
import { Glass, GlassIcon } from './Glass';
import { Palette, label } from '../theme';
import { useStyles } from '../ThemeContext';
import { Person } from '../types';
import { BrainView } from './BrainView';

/** Full screen visit of someone's brain: look around 360°, tilt the phone, pinch or +/− to walk in. */
export function BrainViewer({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const cam = useRef<CameraTarget>(newTarget());
  if (!person) return null;
  const walk = (m: number) => {
    const lim = walkLimit(person!.brain);
    cam.current.dolly = clamp(cam.current.dolly + m, -lim, lim);
  };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <BrainView
          brain={person.brain}
          width={width}
          height={height}
          mode="view"
          spawn
          camRef={cam}
        />
        <View style={styles.top} pointerEvents="box-none">
          <Glass radius={22} style={styles.who}>
            <Text style={styles.name}>{person.name}</Text>
            <Text style={styles.place}>{person.place}</Text>
          </Glass>
          <GlassIcon icon="✕" size={42} label="Fermer" onPress={onClose} />
        </View>
        <View style={styles.zoom} pointerEvents="box-none">
          <GlassIcon icon="−" label="Reculer" onPress={() => walk(-1)} />
          <GlassIcon icon="+" label="Avancer" onPress={() => walk(1)} />
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F2F2F0' },
    top: {
      position: 'absolute',
      top: 54,
      left: 16,
      right: 16,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    who: { paddingHorizontal: 16, paddingVertical: 9 },
    name: { fontSize: 17, fontWeight: '700', color: c.ink },
    place: { ...label, marginTop: 2 },
    zoom: { position: 'absolute', bottom: 44, alignSelf: 'center', flexDirection: 'row', gap: 12 },
  });
