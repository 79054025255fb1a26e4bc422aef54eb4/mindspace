import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  G,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { BrainPost } from '../components/BrainPost';
import { BrainViewer } from '../components/BrainViewer';
import { Glass, GlassIcon, tap } from '../components/Glass';
import { people } from '../data/mock';
import { PagerContext } from '../store';
import { accent, colors, label, radius } from '../theme';
import { Person } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const land = feature(landTopo as any, (landTopo as any).objects.land) as any;
const graticule = geoGraticule10();

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

/** Zoom limits: < 1 shows the whole globe, high values feel like a flat city map. */
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 12;
/** SVG text uses a serif font on the web unless told otherwise. */
const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, sans-serif' : undefined;
/** A strip on the right edge keeps the swipe to the next page working (the map takes the rest). */
const EDGE = 28;

/**
 * Left screen, like the Snap Map: the globe fills the whole screen, people are bubbles on it.
 * Drag to spin, pinch to zoom down to a city, touch a bubble to fly there and open their brain.
 */
export function WorldScreen() {
  const { width, height } = useWindowDimensions();
  const { setSwipeEnabled } = useContext(PagerContext);
  // At zoom 1 the globe is wider than the screen: it fills the page, the curve shows at the top.
  const baseR = Math.min(width * 0.75, height * 0.42);
  const cx = width / 2;
  const cy = height / 2 + 30;

  // rotation = [lambda, phi] in degrees (d3 convention: the point at -lambda,-phi faces us)
  const [rot, setRot] = useState<[number, number]>([-10, -35]);
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<Person | null>(null);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const baseRef = useRef(baseR);
  baseRef.current = baseR;
  const interacting = useRef(false);
  const anim = useRef<number | null>(null);
  const start = useRef({ rot: rot, zoom: 1, dist: 0 });

  // Slow idle spin until the user touches it (slower when zoomed in).
  useEffect(() => {
    let last = Date.now();
    let id: number;
    const tick = () => {
      const now = Date.now();
      if (!interacting.current && anim.current === null && !selected) {
        setRot(([l, p]) => [l + ((now - last) * 0.004) / zoomRef.current, p]);
      }
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [selected]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          interacting.current = true;
          if (anim.current !== null) cancelAnimationFrame(anim.current);
          anim.current = null;
          start.current = { rot: rotRef.current, zoom: zoomRef.current, dist: touchDistance(e) };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          const dist = touchDistance(e);
          if (dist > 0) {
            if (s.dist === 0) s.dist = dist;
            setZoom(clamp(s.zoom * (dist / s.dist), ZOOM_MIN, ZOOM_MAX));
            return;
          }
          // The ground follows the finger: degrees per pixel at the current scale.
          const k = 57.3 / (baseRef.current * zoomRef.current);
          setRot([s.rot[0] + g.dx * k, clamp(s.rot[1] - g.dy * k, -85, 85)]);
        },
        onPanResponderRelease: () => {
          interacting.current = false;
        },
        onPanResponderTerminate: () => {
          interacting.current = false;
        },
      }),
    []
  );

  const R = baseR * zoom;
  const projection = useMemo(
    () => geoOrthographic().scale(R).translate([cx, cy]).rotate([rot[0], rot[1], 0]).clipAngle(90),
    [rot, R, cx, cy]
  );
  const path = useMemo(() => geoPath(projection), [projection]);
  const center: [number, number] = [-rot[0], -rot[1]];
  const showNames = zoom >= 1.6;

  const zoomBy = (f: number) => {
    tap('light');
    setZoom((z) => clamp(z * f, ZOOM_MIN, ZOOM_MAX));
  };

  /** Spin the globe so the person is centered, zoom in, then open their head. */
  const flyTo = (p: Person) => {
    tap('select');
    if (anim.current !== null) cancelAnimationFrame(anim.current);
    const from = { l: rotRef.current[0], p: rotRef.current[1], z: zoomRef.current };
    // Shortest way around in longitude.
    let toL = -p.lon;
    while (toL - from.l > 180) toL -= 360;
    while (toL - from.l < -180) toL += 360;
    // The person ends up a bit above the middle, so the sheet does not hide them.
    const to = { l: toL, p: -p.lat - 4 / Math.max(1, from.z), z: Math.max(from.z, 4) };
    const t0 = Date.now();
    const D = 750;
    const step = () => {
      const t = Math.min(1, (Date.now() - t0) / D);
      const e = 1 - Math.pow(1 - t, 3);
      setRot([from.l + (to.l - from.l) * e, from.p + (to.p - from.p) * e]);
      setZoom(from.z + (to.z - from.z) * e);
      if (t < 1) anim.current = requestAnimationFrame(step);
      else {
        anim.current = null;
        setSelected(p);
      }
    };
    anim.current = requestAnimationFrame(step);
  };

  return (
    // Explicit size: everything inside is absolutely positioned, nothing else gives it a height.
    <View style={[styles.screen, { width, height }]}>
      <LinearGradient
        colors={['#F4F6FA', '#E9EDF4', '#F7F8FB']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={StyleSheet.absoluteFill}
        // Lock the horizontal pager while the finger is on the map (except on the right edge).
        onTouchStart={(e) => {
          if (e.nativeEvent.pageX < width - EDGE) setSwipeEnabled(false);
        }}
        onTouchEnd={() => setSwipeEnabled(true)}
        onTouchCancel={() => setSwipeEnabled(true)}
        {...responder.panHandlers}
      >
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="atmo" cx="50%" cy="50%" r="50%">
              <Stop offset="0.9" stopColor="#9DB4FF" stopOpacity="0" />
              <Stop offset="0.93" stopColor="#9DB4FF" stopOpacity="0.35" />
              <Stop offset="1" stopColor="#9DB4FF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          {/* Soft atmosphere around the globe. */}
          <Circle cx={cx} cy={cy} r={R * 1.075} fill="url(#atmo)" />
          <Circle cx={cx} cy={cy} r={R} fill={colors.ocean} />
          <Path d={path(graticule) ?? ''} stroke="#E2E5EA" strokeWidth={0.6} fill="none" />
          <Path d={path(land) ?? ''} fill={colors.land} stroke="#FFFFFF" strokeWidth={0.6} />
          <G>
            {people.map((p) => {
              if (geoDistance([p.lon, p.lat], center) > Math.PI / 2 - 0.05) return null;
              const xy = projection([p.lon, p.lat]);
              if (!xy) return null;
              const on = selected?.id === p.id;
              const r = on ? 19 : 15;
              const press = () => flyTo(p);
              return (
                <G key={p.id}>
                  <Circle cx={xy[0]} cy={xy[1] + 2} r={r + 1} fill="rgba(30,40,80,0.12)" />
                  <Circle
                    cx={xy[0]}
                    cy={xy[1]}
                    r={r}
                    fill="#FFFFFF"
                    stroke={on ? accent : '#FFFFFF'}
                    strokeWidth={on ? 3 : 2}
                    onPress={press}
                  />
                  <SvgText
                    x={xy[0]}
                    y={xy[1] + 5}
                    fontSize={on ? 15 : 13}
                    fontWeight="700"
                    fontFamily={FONT}
                    fill={colors.ink}
                    textAnchor="middle"
                    onPress={press}
                  >
                    {p.name[0].toUpperCase()}
                  </SvgText>
                  <Circle
                    cx={xy[0] + r * 0.72}
                    cy={xy[1] - r * 0.72}
                    r={4}
                    fill={accent}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                  {showNames &&
                    // A white outline first, then the name: readable on land and on sea.
                    [
                      { stroke: '#FFFFFF', strokeWidth: 3.5 },
                      { stroke: 'none', strokeWidth: 0 },
                    ].map((o, k) => (
                      <SvgText
                        key={k}
                        x={xy[0]}
                        y={xy[1] + r + 15}
                        fontSize={12}
                        fontWeight="600"
                        fontFamily={FONT}
                        fill={colors.ink}
                        stroke={o.stroke}
                        strokeWidth={o.strokeWidth}
                        strokeLinejoin="round"
                        textAnchor="middle"
                        onPress={press}
                      >
                        {p.name}
                      </SvgText>
                    ))}
                </G>
              );
            })}
          </G>
        </Svg>
      </View>

      <View style={styles.top} pointerEvents="box-none">
        <Glass radius={999} style={styles.chip}>
          <View style={styles.liveDot} />
          <Text style={styles.chipText}>{people.length} cerveaux autour du monde</Text>
        </Glass>
      </View>

      <View style={styles.controls} pointerEvents="box-none">
        <GlassIcon icon="+" label="Zoomer" onPress={() => zoomBy(1.6)} />
        <GlassIcon icon="−" label="Dézoomer" onPress={() => zoomBy(1 / 1.6)} />
      </View>

      <View style={styles.bottom} pointerEvents="none">
        <Glass radius={999} style={styles.privacy}>
          <Text style={label}>Lieux approximatifs · jamais de position exacte</Text>
        </Glass>
      </View>

      <PersonSheet
        person={selected}
        onClose={() => {
          setSelected(null);
          setZoom((z) => Math.max(1, z * 0.7));
        }}
      />
    </View>
  );
}

function PersonSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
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

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.bg, overflow: 'hidden' },
  top: { position: 'absolute', top: 104, left: 0, right: 0, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: accent },
  controls: { position: 'absolute', right: 16 + EDGE / 2, bottom: 110, gap: 10 },
  bottom: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
  privacy: { paddingHorizontal: 14, paddingVertical: 8 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.feed,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 12,
    maxHeight: '88%',
  },
  grip: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 14,
  },
});
