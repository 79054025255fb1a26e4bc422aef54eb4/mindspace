import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, NativeGesture, useNativeGesture } from 'react-native-gesture-handler';
import MapView, { Marker, Region } from 'react-native-maps';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { accent } from '../theme';
import { Person } from '../types';

/** On phones the globe hands over to a real map (Apple Plans / Google Maps) close in. */
export const HAS_CITY_MAP = true;

/**
 * Map zoom level (web mercator, 256 px tiles) where the globe hands over: about a country on
 * screen. The map can go down to the streets from there.
 */
export const HANDOFF_LEVEL = 5;

/** Globe radius (px) that shows the ground at the same scale as the map at `level`, at `lat`. */
export function radiusForLevel(level: number, lat: number) {
  'worklet';
  return (
    (256 * Math.pow(2, level)) / (2 * Math.PI * Math.max(0.05, Math.cos((lat * Math.PI) / 180)))
  );
}

export type CityView = { lat: number; lon: number; lonDelta: number };
export type CityMapHandle = { zoomBy: (f: number) => void };

const levelOf = (lonDelta: number, width: number) => Math.log2((360 * width) / 256 / lonDelta);

/**
 * The close-in part of the "Monde": a real map with streets and places, people as bubbles.
 * Opens where the globe was, fades in once drawn; pinching out far enough (or « Globe »)
 * gives back the globe, at the same place and scale.
 */
export const CityMap = forwardRef<
  CityMapHandle,
  {
    start: CityView;
    width: number;
    height: number;
    dark: boolean;
    people: Person[];
    meId?: string;
    pager?: NativeGesture;
    onPick: (p: Person) => void;
    onLeave: (v: CityView) => void;
  }
>(function CityMap({ start, width, height, dark, people, meId, pager, onPick, onLeave }, ref) {
  const map = useRef<MapView>(null);
  const region = useRef<Region>({
    latitude: start.lat,
    longitude: start.lon,
    longitudeDelta: start.lonDelta,
    latitudeDelta:
      start.lonDelta * Math.cos((start.lat * Math.PI) / 180) * (height / Math.max(1, width)),
  });
  const [initial] = useState(region.current);
  const left = useRef(false);
  const shown = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  // The map's own gestures win over the page swipe (like the globe's).
  const native = useNativeGesture({ block: pager });

  /**
   * Touching someone. Three ways in, because a marker with its own view does not always report
   * its taps (it depends on the platform and the map): the marker itself, the map's "marker
   * pressed", and a plain tap on the map close to a bubble. The first one wins.
   */
  const lastPick = useRef(0);
  const pick = (p: Person | undefined) => {
    if (!p || Date.now() - lastPick.current < 500) return;
    lastPick.current = Date.now();
    onPick(p);
  };
  const pickNear = async (x: number, y: number) => {
    const m = map.current;
    if (!m) return;
    let best: Person | undefined;
    let bestD = 34; // px: the bubble and a bit around it
    for (const p of people) {
      try {
        const pt = await m.pointForCoordinate({ latitude: p.lat, longitude: p.lon });
        const d = Math.hypot(pt.x - x, pt.y - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      } catch {}
    }
    pick(best);
  };

  const leave = (r: Region) => {
    if (left.current) return;
    left.current = true;
    shown.value = withTiming(0, { duration: 220 });
    onLeave({ lat: r.latitude, lon: r.longitude, lonDelta: r.longitudeDelta });
  };
  const check = (r: Region) => {
    region.current = r;
    if (levelOf(r.longitudeDelta, width) < HANDOFF_LEVEL - 0.35) leave(r);
  };

  useImperativeHandle(ref, () => ({
    zoomBy: (f: number) => {
      const r = region.current;
      const next = {
        ...r,
        latitudeDelta: Math.min(170, r.latitudeDelta / f),
        longitudeDelta: Math.min(350, r.longitudeDelta / f),
      };
      if (levelOf(next.longitudeDelta, width) < HANDOFF_LEVEL - 0.35) leave(next);
      else map.current?.animateToRegion(next, 280);
    },
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, fade]}>
      <GestureDetector gesture={native}>
        <MapView
          ref={map}
          style={{ width, height }}
          initialRegion={initial}
          userInterfaceStyle={dark ? 'dark' : 'light'}
          mapType={dark ? 'standard' : 'mutedStandard'}
          // A bit further out than the hand-over: the release decides (see check).
          minZoomLevel={HANDOFF_LEVEL - 1}
          rotateEnabled={false}
          pitchEnabled={false}
          showsCompass={false}
          toolbarEnabled={false}
          showsUserLocation={false}
          onMapReady={() => {
            // Leaves the tiles a moment to come in, then fades over the globe.
            setTimeout(() => {
              if (!left.current) shown.value = withTiming(1, { duration: 260 });
            }, 250);
          }}
          onRegionChangeComplete={check}
          onMarkerPress={(e) => pick(people.find((p) => p.id === e.nativeEvent.id))}
          onPress={(e) => {
            const { position } = e.nativeEvent;
            if (position) pickNear(position.x, position.y);
          }}
        >
          {people.map((p) => (
            <Marker
              key={p.id}
              identifier={p.id}
              coordinate={{ latitude: p.lat, longitude: p.lon }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
              onPress={() => pick(p)}
            >
              <Bubble person={p} me={p.id === meId} dark={dark} />
            </Marker>
          ))}
        </MapView>
      </GestureDetector>
    </Animated.View>
  );
});

/** A person on the map: the same white bubble as on the globe, with their name under it. */
function Bubble({ person, me, dark }: { person: Person; me: boolean; dark: boolean }) {
  return (
    <View style={st.wrap} accessibilityLabel={`Cerveau de ${person.name}`}>
      <View style={[st.bubble, me && st.me]}>
        <Text style={st.initial}>{person.name[0].toUpperCase()}</Text>
        <View style={st.dot} />
      </View>
      <Text style={[st.name, dark && st.nameDark]} numberOfLines={1}>
        {person.name}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignItems: 'center', width: 90, paddingTop: 4 },
  bubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  me: { borderColor: accent },
  initial: { fontSize: 14, fontWeight: '700', color: '#111111' },
  dot: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: accent,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  name: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: '700',
    color: '#111111',
    textShadowColor: '#FFFFFF',
    textShadowRadius: 3,
  },
  // On the dark map: white name with a dark outline (like the globe's names).
  nameDark: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.85)' },
});
