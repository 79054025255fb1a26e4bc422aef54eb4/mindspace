import React, { useContext, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { PagerContext } from '../store';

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
  // The pages scroll natively: the horizontal swipe must be locked as soon as a finger is on the
  // slider, otherwise dragging the knob drags the whole app sideways.
  const { setSwipeEnabled } = useContext(PagerContext);
  const live = useRef({ value, w, min, max, onChange, onDone, setSwipeEnabled });
  live.current = { value, w, min, max, onChange, onDone, setSwipeEnabled };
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
          l.setSwipeEnabled(false);
          // Jump to where the finger landed, then follow it.
          const v = l.min + (e.nativeEvent.locationX / l.w) * (l.max - l.min);
          start.current = Math.min(l.max, Math.max(l.min, v));
          last.current = start.current;
          l.onChange(start.current);
        },
        onPanResponderMove: (_, g) => {
          const l = live.current;
          const v = Math.min(
            l.max,
            Math.max(l.min, start.current + (g.dx / l.w) * (l.max - l.min))
          );
          last.current = v;
          l.onChange(v);
        },
        onPanResponderRelease: () => {
          live.current.setSwipeEnabled(true);
          live.current.onDone?.(last.current);
        },
        onPanResponderTerminate: () => live.current.setSwipeEnabled(true),
      }),
    []
  );

  const t = (value - min) / (max - min);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={styles.hit}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onTouchStart={() => setSwipeEnabled(false)}
        onTouchEnd={() => setSwipeEnabled(true)}
        onTouchCancel={() => setSwipeEnabled(true)}
        {...responder.panHandlers}
      >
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
  label: { width: 72, fontSize: 13, color: '#5A606B', fontWeight: '600' },
  hit: { flex: 1, height: 32, justifyContent: 'center' },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.7)',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,60,120,0.15)',
  },
  fill: { height: 6, backgroundColor: '#16171B' },
  knob: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
