import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { BrainPost } from '../components/BrainPost';
import { BrainViewer } from '../components/BrainViewer';
import { Glass, GlassIcon, tap } from '../components/Glass';
import { people } from '../data/mock';
import { GlobeCanvas } from '../components/GlobeCanvas';
import { GlobeView, project, unit } from '../globe';
import { PagerContext, useBrain } from '../store';
import { Palette, accent, label, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { Person } from '../types';

const clamp = (v: number, min: number, max: number) => {
  'worklet';
  return Math.min(max, Math.max(min, v));
};

/** Zoom limits: < 1 shows the whole globe, high values feel like a flat city map. */
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 12;
/** A strip on the right edge keeps the swipe to the next page working (the map takes the rest). */
const EDGE = 28;
/** Idle spin, degrees per millisecond (slower when zoomed in). */
const IDLE = 0.004;
const BUBBLE = 30;

/**
 * Left screen, like the Snap Map: the globe fills the whole screen, people are bubbles on it.
 * Drag to spin, pinch to zoom down to a city, touch a bubble to fly there and open their brain.
 *
 * Everything that moves runs on the UI thread: the gestures write the view (shared values) and
 * the coastlines are turned, projected and cut at the horizon there too (src/globe.ts). React
 * only renders when someone is selected. Nothing runs while the page is not on screen.
 */
export function WorldScreen() {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const { gesture: pager, page } = useContext(PagerContext);
  // At zoom 1 the globe is wider than the screen: it fills the page, the curve shows at the top.
  const baseR = Math.min(width * 0.75, height * 0.42);
  const cx = width / 2;
  const cy = height / 2 + 30;
  const visible = page === 0;
  const [selected, setSelected] = useState<Person | null>(null);
  const { brain } = useBrain();
  const me = useMemo<Person | null>(
    () =>
      brain.place
        ? ({
            id: 'me',
            name: 'toi',
            place: brain.place.label,
            lat: brain.place.lat,
            lon: brain.place.lon,
          } as Person)
        : null,
    [brain.place]
  );

  /** The point facing you (degrees) and the zoom: the whole state of the globe. */
  const lon0 = useSharedValue(10);
  const lat0 = useSharedValue(35);
  const zoom = useSharedValue(1);
  /** A finger on the map, a fling still turning, a flight to someone: no idle spin then. */
  const touching = useSharedValue(false);
  const coasting = useSharedValue(false);
  const flying = useSharedValue(false);
  const start = useSharedValue({ lon: 0, lat: 0, zoom: 1 });

  const view = useDerivedValue<GlobeView>(() => ({
    lon0: lon0.value,
    lat0: lat0.value,
    r: baseR * zoom.value,
    cx,
    cy,
  }));

  // Slow idle spin, only while the page is visible and nobody is selected.
  /**
   * Where the fingers want the globe. Touch events come faster than the screen refreshes
   * (up to 120 per second, more with two fingers): applying each one redrew the globe several
   * times per frame, the UI thread fell behind and only caught up after the fingers left.
   * Gestures only write here; the frame loop below applies it once per frame.
   */
  const goal = useSharedValue({ lon: 10, lat: 35, zoom: 1, dirty: false });

  /** Nobody selected: the globe may spin by itself (declared before the loop that reads it). */
  const idleOff = useSharedValue(false);
  // The one loop, once per frame, only while the page is visible.
  const frame = useFrameCallback((f) => {
    const g = goal.value;
    if (g.dirty) {
      lon0.value = g.lon;
      lat0.value = g.lat;
      zoom.value = g.zoom;
      goal.value = { ...g, dirty: false };
      return;
    }
    // Slow idle spin, unless someone is selected or something else moves the globe.
    if (touching.value || coasting.value || flying.value || idleOff.value) return;
    lon0.value -= ((f.timeSincePreviousFrame ?? 16) * IDLE) / zoom.value;
  }, false);
  useEffect(() => {
    idleOff.value = !!selected;
  }, [selected, idleOff]);
  useEffect(() => {
    frame.setActive(visible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  /** Records what the fingers want; drawn at the next frame. */
  const want = (lon: number, lat: number, z: number) => {
    'worklet';
    goal.value = { lon, lat, zoom: z, dirty: true };
  };

  // ---------- Gestures (UI thread) ----------
  const pan = usePanGesture({
    minDistance: 4,
    block: pager,
    hitSlop: { right: -EDGE },
    onBegin: () => {
      cancelAnimation(lon0);
      cancelAnimation(lat0);
      coasting.value = false;
      touching.value = true;
      start.value = { lon: lon0.value, lat: lat0.value, zoom: zoom.value };
    },
    onUpdate: (e) => {
      // The ground follows the finger: degrees per point at the current scale.
      const k = 57.3 / (baseR * zoom.value);
      const g = goal.value;
      want(
        start.value.lon - e.translationX * k,
        clamp(start.value.lat + e.translationY * k, -85, 85),
        g.dirty ? g.zoom : zoom.value
      );
    },
    onDeactivate: (e) => {
      // Keep turning with the speed of the throw, then slow down (from where the finger was).
      const g = goal.value;
      if (g.dirty) {
        lon0.value = g.lon;
        lat0.value = g.lat;
        zoom.value = g.zoom;
        goal.value = { ...g, dirty: false };
      }
      const k = 57.3 / (baseR * zoom.value);
      if (Math.abs(e.velocityX) + Math.abs(e.velocityY) < 200) return;
      coasting.value = true;
      lon0.value = withDecay({ velocity: -e.velocityX * k, deceleration: 0.995 }, (done) => {
        if (done) coasting.value = false;
      });
      lat0.value = withDecay({
        velocity: e.velocityY * k,
        deceleration: 0.995,
        clamp: [-85, 85],
      });
    },
    onFinalize: () => {
      touching.value = false;
    },
  });
  const pinch = usePinchGesture({
    block: pager,
    onBegin: () => {
      cancelAnimation(zoom);
      touching.value = true;
      start.value = { lon: lon0.value, lat: lat0.value, zoom: zoom.value };
    },
    onUpdate: (e) => {
      const g = goal.value;
      want(
        g.dirty ? g.lon : lon0.value,
        g.dirty ? g.lat : lat0.value,
        clamp(start.value.zoom * e.scale, ZOOM_MIN, ZOOM_MAX)
      );
    },
    onFinalize: () => {
      touching.value = false;
    },
  });
  const mapGesture = useSimultaneousGestures(pan, pinch);

  const zoomBy = (f: number) => {
    tap('light');
    zoom.value = withTiming(clamp(zoom.value * f, ZOOM_MIN, ZOOM_MAX), { duration: 280 });
  };

  /** Spin the globe so the person is centered, zoom in, then open their head. */
  const flyTo = (p: Person) => {
    tap('select');
    coasting.value = false;
    cancelAnimation(lon0);
    cancelAnimation(lat0);
    // Shortest way around in longitude.
    let toLon = p.lon;
    while (toLon - lon0.value > 180) toLon -= 360;
    while (toLon - lon0.value < -180) toLon += 360;
    const z = zoom.value;
    const timing = { duration: 750, easing: Easing.out(Easing.cubic) };
    flying.value = true;
    lon0.value = withTiming(toLon, timing);
    lat0.value = withTiming(p.lat + 4 / Math.max(1, z), timing);
    zoom.value = withTiming(Math.max(z, 4), timing, (done) => {
      flying.value = false;
      if (done) scheduleOnRN(setSelected, p);
    });
  };

  return (
    // Explicit size: everything inside is absolutely positioned, nothing else gives it a height.
    <View style={[styles.screen, { width, height }]}>
      <LinearGradient
        colors={colors.mapBg}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <GestureDetector gesture={mapGesture}>
        <View style={StyleSheet.absoluteFill}>
          <GlobeCanvas
            view={view}
            zoom={zoom}
            width={width}
            height={height}
            baseR={baseR}
            cx={cx}
            cy={cy}
            colors={colors}
          />
          {people.map((p) => (
            <Bubble
              key={p.id}
              person={p}
              view={view}
              zoom={zoom}
              on={selected?.id === p.id}
              onPress={() => flyTo(p)}
            />
          ))}
          {/* You, where you chose to be (never your real position). */}
          {me && <Bubble person={me} view={view} zoom={zoom} on onPress={() => tap('light')} />}
        </View>
      </GestureDetector>

      <View style={styles.top} pointerEvents="box-none">
        <Glass radius={999} blur={false} style={styles.chip}>
          <View style={styles.liveDot} />
          <Text style={styles.chipText}>{people.length} cerveaux autour du monde</Text>
        </Glass>
      </View>

      <View style={styles.controls} pointerEvents="box-none">
        {/* No live blur over the moving globe (recomputed every frame). */}
        <GlassIcon icon="+" label="Zoomer" blur={false} onPress={() => zoomBy(1.6)} />
        <GlassIcon icon="−" label="Dézoomer" blur={false} onPress={() => zoomBy(1 / 1.6)} />
      </View>

      <View style={styles.bottom} pointerEvents="none">
        <Glass radius={999} blur={false} style={styles.privacy}>
          <Text style={label}>Lieux approximatifs · jamais de position exacte</Text>
        </Glass>
      </View>

      <PersonSheet
        person={selected}
        onClose={() => {
          setSelected(null);
          zoom.value = withTiming(Math.max(1, zoom.value * 0.7), { duration: 350 });
        }}
      />
    </View>
  );
}

/**
 * One person on the globe: a white bubble with their initial (and their name when zoomed in).
 * Placed on the UI thread from the view; hidden (and moved away) when on the far side.
 */
function Bubble({
  person,
  view,
  zoom,
  on,
  onPress,
}: {
  person: Person;
  view: SharedValue<GlobeView>;
  zoom: SharedValue<number>;
  on: boolean;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  const [ux, uy, uz] = useMemo(() => unit(person.lon, person.lat), [person]);
  const place = useAnimatedStyle(() => {
    const [x, y, depth] = project(view.value, ux, uy, uz);
    if (depth < 0.05) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    return {
      opacity: Math.min(1, (depth - 0.05) * 8),
      transform: [{ translateX: x - BUBBLE / 2 }, { translateY: y - BUBBLE / 2 }],
    };
  });
  const name = useAnimatedStyle(() => ({ opacity: zoom.value >= 1.6 ? 1 : 0 }));
  return (
    <Animated.View style={[styles.bubbleWrap, place]}>
      <Pressable
        onPress={onPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Cerveau de ${person.name}, ${person.place}`}
        style={[styles.bubble, on && styles.bubbleOn]}
      >
        <Text style={[styles.initial, on && styles.initialOn]}>{person.name[0].toUpperCase()}</Text>
        <View style={styles.dot} />
      </Pressable>
      <Animated.Text style={[styles.name, name]} numberOfLines={1}>
        {person.name}
      </Animated.Text>
    </Animated.View>
  );
}

function PersonSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [visiting, setVisiting] = useState(false);
  const postW = Math.min(width, 560) - 32;
  if (!person) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.grip} />
          <View style={{ alignItems: 'center', paddingBottom: 40 }}>
            {!visiting && (
              <BrainPost
                person={person}
                width={postW}
                height={postW}
                rounded
                onOpen={() => setVisiting(true)}
              />
            )}
          </View>
        </Pressable>
      </Pressable>
      <BrainViewer person={visiting ? person : null} onClose={() => setVisiting(false)} />
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { backgroundColor: c.bg, overflow: 'hidden' },
    top: { position: 'absolute', top: 104, left: 0, right: 0, alignItems: 'center' },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    chipText: { fontSize: 13, fontWeight: '600', color: c.ink },
    liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: accent },
    bubbleWrap: {
      position: 'absolute',
      left: 0,
      top: 0,
      width: BUBBLE,
      alignItems: 'center',
      overflow: 'visible',
    },
    bubble: {
      width: BUBBLE,
      height: BUBBLE,
      borderRadius: BUBBLE / 2,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      // A ring instead of a shadow: a shadow on a view that moves every frame is redrawn
      // every frame on iOS.
      borderColor: '#FFFFFF',
      outlineColor: 'rgba(30,40,80,0.14)',
      outlineWidth: 1,
    },
    bubbleOn: { borderColor: accent, transform: [{ scale: 1.25 }] },
    initial: { fontSize: 13, fontWeight: '700', color: '#111111' },
    initialOn: { fontSize: 14 },
    dot: {
      position: 'absolute',
      right: -2,
      top: -2,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: accent,
      borderWidth: 1.5,
      borderColor: '#FFFFFF',
    },
    name: {
      marginTop: 4,
      width: 120,
      textAlign: 'center',
      fontSize: 12,
      fontWeight: '600',
      color: c.ink,
      textShadowColor: c.halo,
      textShadowRadius: 3,
      textShadowOffset: { width: 0, height: 0 },
    },
    controls: { position: 'absolute', right: 16 + EDGE / 2, bottom: 110, gap: 10 },
    bottom: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
    privacy: { paddingHorizontal: 14, paddingVertical: 8 },
    backdrop: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.feed,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: 12,
      maxHeight: '88%',
    },
    grip: {
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.line,
      alignSelf: 'center',
      marginBottom: 14,
    },
  });
