import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

/** Minimal slider (no native dependency). */
export function Slider({
  label,
  value,
  min,
  max,
  onChange,
  onDone,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  onDone?: (v: number) => void;
}) {
  const [w, setW] = useState(1);
  const live = useRef({ value, w, min, max, onChange, onDone });
  live.current = { value, w, min, max, onChange, onDone };
  const start = useRef(0);
  const last = useRef(value);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const l = live.current;
          // Jump to where the finger landed, then follow it.
          const v = l.min + (e.nativeEvent.locationX / l.w) * (l.max - l.min);
          start.current = Math.min(l.max, Math.max(l.min, v));
          last.current = start.current;
          l.onChange(start.current);
        },
        onPanResponderMove: (_, g) => {
          const l = live.current;
          const v = Math.min(l.max, Math.max(l.min, start.current + (g.dx / l.w) * (l.max - l.min)));
          last.current = v;
          l.onChange(v);
        },
        onPanResponderRelease: () => live.current.onDone?.(last.current),
      }),
    [],
  );

  const t = (value - min) / (max - min);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.hit} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...responder.panHandlers}>
        <View style={styles.track} pointerEvents="none">
          <View style={[styles.fill, { width: `${t * 100}%` }]} />
        </View>
        <View style={[styles.knob, { left: t * w - 11 }]} pointerEvents="none" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { width: 84, fontSize: 13, color: colors.muted },
  hit: { flex: 1, height: 32, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.ink },
  knob: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
