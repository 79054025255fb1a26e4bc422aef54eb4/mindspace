import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useRenderer } from '../renderer';
import { label } from '../theme';
import { Glass } from './Glass';

/**
 * Debug panel: frames per second on the UI thread (what you see move) and on the
 * JS thread (React, logic), measured over half a second. Tap it to switch the
 * renderer. Turned on/off by a long press on "Mon cerveau".
 */
export function PerfBadge() {
  const { renderer, setRenderer } = useRenderer();
  const [fps, setFps] = useState({ ui: 0, js: 0 });

  // UI thread: count frame callbacks.
  const frames = useSharedValue(0);
  const since = useSharedValue(0);
  const report = (ui: number) => setFps((f) => ({ ...f, ui }));
  useFrameCallback((f) => {
    if (since.value === 0) since.value = f.timestamp;
    frames.value += 1;
    const dt = f.timestamp - since.value;
    if (dt >= 500) {
      scheduleOnRN(report, Math.round((frames.value * 1000) / dt));
      frames.value = 0;
      since.value = f.timestamp;
    }
  });

  // JS thread: count requestAnimationFrame ticks.
  useEffect(() => {
    let id = 0;
    let n = 0;
    let t0 = performance.now();
    const tick = (t: number) => {
      n += 1;
      if (t - t0 >= 500) {
        const js = Math.round((n * 1000) / (t - t0));
        setFps((f) => ({ ...f, js }));
        n = 0;
        t0 = t;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <Pressable onPress={() => setRenderer(renderer === 'skia' ? 'views' : 'skia')}>
      <Glass radius={12} style={styles.badge}>
        <Text style={label}>
          Rendu · {renderer === 'skia' ? 'Skia' : 'Vues'} · UI {fps.ui} · JS {fps.js} i/s
        </Text>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 6 },
});
