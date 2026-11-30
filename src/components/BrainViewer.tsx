import React, { useContext, useEffect } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { withSpring } from 'react-native-reanimated';
import { resetCamera, SETTLE, useCamera } from '../camera';
import { clamp, walkLimit } from '../scene';
import { PagerContext } from '../store';
import { Glass, GlassIcon } from './Glass';
import { Palette, label } from '../theme';
import { useStyles } from '../ThemeContext';
import { Person } from '../types';
import { BrainView } from './BrainView';

/** Full screen visit of someone's brain: look around 360°, tilt the phone, pinch or +/− to walk in. */
export function BrainViewer({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const cam = useCamera();
  const pager = useContext(PagerContext);
  // Every visit starts at the arrival pose.
  useEffect(() => {
    if (person) resetCamera(cam);
  }, [person, cam]);
  if (!person) return null;
  const walk = (m: number) => {
    const lim = walkLimit(person!.brain);
    cam.dolly.value = withSpring(clamp(cam.dolly.value + m, -lim, lim), SETTLE);
  };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      {/* A modal is its own native window: gestures need their own root, and there is no pager to block. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <PagerContext.Provider value={{ ...pager, gesture: undefined }}>
          <View style={styles.screen}>
            <BrainView
              brain={person.brain}
              width={width}
              height={height}
              mode="view"
              spawn
              camera={cam}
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
        </PagerContext.Provider>
      </GestureHandlerRootView>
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
