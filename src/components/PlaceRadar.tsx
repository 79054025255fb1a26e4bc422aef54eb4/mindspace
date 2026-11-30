import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { keepInside, PLACE_RADIUS_M } from '../place';
import { accent } from '../theme';
import type { PlaceMapProps } from './PlaceMap';

/**
 * A simple "radar": the circle is the 5 km around you; drag the dot (or touch inside) to choose
 * your point. Used on the web (no native maps) and on the phone if the map does not show up.
 */
export function PlaceRadar({ center, value, onChange, height }: PlaceMapProps) {
  const size = height;
  const r = size * 0.42;
  const mPerPx = PLACE_RADIUS_M / r;
  const mPerDegLon = 111_320 * Math.cos((center.lat * Math.PI) / 180);
  const toPx = (p: { lat: number; lon: number }) => ({
    x: size / 2 + ((p.lon - center.lon) * mPerDegLon) / mPerPx,
    y: size / 2 - ((p.lat - center.lat) * 110_574) / mPerPx,
  });
  const live = useRef({ center, onChange, mPerPx, mPerDegLon, size });
  live.current = { center, onChange, mPerPx, mPerDegLon, size };
  const responder = useMemo(() => {
    const at = (x: number, y: number) => {
      const l = live.current;
      l.onChange(
        keepInside(l.center, {
          lat: l.center.lat - ((y - l.size / 2) * l.mPerPx) / 110_574,
          lon: l.center.lon + ((x - l.size / 2) * l.mPerPx) / l.mPerDegLon,
        })
      );
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => at(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderMove: (e) => at(e.nativeEvent.locationX, e.nativeEvent.locationY),
    });
  }, []);
  const dot = toPx(value);
  return (
    <View style={[styles.box, { width: size, height: size }]} {...responder.panHandlers}>
      <View
        pointerEvents="none"
        style={[
          styles.circle,
          { width: r * 2, height: r * 2, borderRadius: r, left: size / 2 - r, top: size / 2 - r },
        ]}
      />
      <View pointerEvents="none" style={[styles.you, { left: size / 2 - 3, top: size / 2 - 3 }]} />
      <View pointerEvents="none" style={[styles.dot, { left: dot.x - 9, top: dot.y - 9 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', borderRadius: 18, backgroundColor: '#EEF0F5', overflow: 'hidden' },
  circle: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: accent,
    backgroundColor: 'rgba(91,124,255,0.10)',
  },
  you: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: '#8A8A8E' },
  dot: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: accent,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
});
