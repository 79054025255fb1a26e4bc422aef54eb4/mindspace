import React, { useContext, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { PagerContext } from '../store';
import { Palette } from '../theme';
import { useStyles } from '../ThemeContext';

/** Minimal slider. Its drag blocks the page swipe natively, so the app never slides sideways. */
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
  const styles = useStyles(makeStyles);
  const [w, setW] = useState(1);
  const { gesture: pager } = useContext(PagerContext);
  const live = useRef({ value, w, min, max, onChange, onDone });
  live.current = { value, w, min, max, onChange, onDone };
  const start = useRef(0);
  const last = useRef(value);

  const at = (x: number) => {
    const l = live.current;
    return Math.min(l.max, Math.max(l.min, l.min + (x / l.w) * (l.max - l.min)));
  };
  const pan = usePanGesture({
    runOnJS: true,
    disableReanimated: true,
    minDistance: 0,
    block: pager,
    // Jump to where the finger landed, then follow it.
    onBegin: (e) => {
      start.current = at(e.x);
      last.current = start.current;
      live.current.onChange(start.current);
    },
    onUpdate: (e) => {
      const l = live.current;
      const v = Math.min(
        l.max,
        Math.max(l.min, start.current + (e.translationX / l.w) * (l.max - l.min))
      );
      last.current = v;
      l.onChange(v);
    },
    onFinalize: () => live.current.onDone?.(last.current),
  });

  const t = (value - min) / (max - min);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <GestureDetector gesture={pan}>
        <View style={styles.hit} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <View style={styles.track} pointerEvents="none">
            <View style={[styles.fill, { width: `${t * 100}%` }]} />
          </View>
          <View style={[styles.knob, { left: t * w - 11 }]} pointerEvents="none" />
        </View>
      </GestureDetector>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    label: { width: 96, fontSize: 13, color: c.soft, fontWeight: '600' },
    hit: { flex: 1, height: 32, justifyContent: 'center' },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: c.track,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    fill: { height: 6, backgroundColor: c.dark ? '#E6E8EE' : '#16171B' },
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
