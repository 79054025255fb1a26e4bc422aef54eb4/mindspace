import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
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
import { Palette, accent, label, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { Person } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const land = feature(landTopo as any, (landTopo as any).objects.land) as any;

type Ring = [number, number][];

/** Douglas–Peucker on a closed ring (degrees). Rings that collapse are dropped. */
function simplifyRing(ring: Ring, tol: number): Ring | null {
  if (ring.length <= 4) return ring;
  const keep = new Uint8Array(ring.length);
  // A closed ring starts and ends on the same point: split it at the point farthest from the
  // start first, otherwise every distance to the (empty) first segment is 0 and all is lost.
  let split = 1;
  for (let i = 1; i < ring.length - 1; i++)
    if (
      Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) >
      Math.hypot(ring[split][0] - ring[0][0], ring[split][1] - ring[0][1])
    )
      split = i;
  keep[0] = keep[split] = keep[ring.length - 1] = 1;
  const stack: [number, number][] = [
    [0, split],
    [split, ring.length - 1],
  ];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = ring[a];
    const [bx, by] = ring[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let far = -1;
    let best = tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i];
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : null;
}

/** Same land with fewer points: far away, nobody sees the details (and they cost frames). */
function simplifyLand(tol: number) {
  const polys = (land.features ?? [land]).flatMap(
    (f: { geometry: { type: string; coordinates: Ring[][] | Ring[] } }) =>
      f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  ) as Ring[][];
  const coordinates = polys
    .map((poly) => poly.map((r) => simplifyRing(r, tol)).filter(Boolean) as Ring[])
    .filter((poly) => poly.length > 0);
  return { type: 'MultiPolygon', coordinates } as const;
}
const landFar = simplifyLand(0.7);
const landMid = simplifyLand(0.25);
const graticule = geoGraticule10();

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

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
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const { gesture: pager, page } = useContext(PagerContext);
  // At zoom 1 the globe is wider than the screen: it fills the page, the curve shows at the top.
  const baseR = Math.min(width * 0.75, height * 0.42);
  const cx = width / 2;
  const cy = height / 2 + 30;

  // rotation = [lambda, phi] in degrees (d3 convention: the point at -lambda,-phi faces us).
  // The refs are the truth; one animation loop copies them to the screen once per frame.
  const [view, setView] = useState({ rot: [-10, -35] as [number, number], zoom: 1 });
  const { rot, zoom } = view;
  const rotRef = useRef<[number, number]>(rot);
  const zoomRef = useRef(zoom);
  /** Zoom buttons ease towards this. */
  const zoomGoal = useRef<number | null>(null);
  const [selected, setSelected] = useState<Person | null>(null);
  const baseRef = useRef(baseR);
  baseRef.current = baseR;
  const interacting = useRef(false);
  /** Spin left after a fling, in degrees per frame. */
  const fling = useRef<[number, number]>([0, 0]);
  /** Flight to a person: from/to and start time. */
  const fly = useRef<{
    from: { l: number; p: number; z: number };
    to: { l: number; p: number; z: number };
    t0: number;
    person: Person;
  } | null>(null);
  const start = useRef({ rot: rot, zoom: 1 });
  const visible = page === 0;

  // The one loop: only while the page is on screen (it used to redraw the globe 60 times a
  // second behind the feed, slowing down the whole app).
  useEffect(() => {
    if (!visible) return;
    let id: number;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(64, now - last);
      last = now;
      let [l, p] = rotRef.current;
      let z = zoomRef.current;
      const f = fly.current;
      if (f) {
        const t = Math.min(1, (now - f.t0) / 750);
        const e = 1 - Math.pow(1 - t, 3);
        l = f.from.l + (f.to.l - f.from.l) * e;
        p = f.from.p + (f.to.p - f.from.p) * e;
        z = f.from.z + (f.to.z - f.from.z) * e;
        if (t >= 1) {
          fly.current = null;
          setSelected(f.person);
        }
      } else if (!interacting.current) {
        const [vl, vp] = fling.current;
        if (Math.abs(vl) + Math.abs(vp) > 0.01) {
          l += vl;
          p = clamp(p + vp, -85, 85);
          fling.current = [vl * 0.93, vp * 0.93];
        } else if (!selected) {
          // Slow idle spin (slower when zoomed in).
          l += (dt * 0.004) / z;
        }
        if (zoomGoal.current !== null) {
          z += (zoomGoal.current - z) * 0.2;
          if (Math.abs(zoomGoal.current - z) < 0.002) {
            z = zoomGoal.current;
            zoomGoal.current = null;
          }
        }
      }
      const [ol, op] = rotRef.current;
      if (l !== ol || p !== op || z !== zoomRef.current) {
        rotRef.current = [l, p];
        zoomRef.current = z;
        setView({ rot: [l, p], zoom: z });
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [visible, selected]);

  const grab = () => {
    interacting.current = true;
    fly.current = null;
    zoomGoal.current = null;
    fling.current = [0, 0];
  };
  // Native gestures: on the map a drag spins the globe and never slides the page (right edge
  // excepted, to go back to the feed). They only write the refs; the loop draws.
  const pan = usePanGesture({
    runOnJS: true,
    disableReanimated: true,
    minDistance: 4,
    block: pager,
    hitSlop: { right: -EDGE },
    onBegin: () => {
      start.current = { ...start.current, rot: rotRef.current };
    },
    onActivate: grab,
    onUpdate: (e) => {
      // The ground follows the finger: degrees per pixel at the current scale.
      const k = 57.3 / (baseRef.current * zoomRef.current);
      const r = start.current.rot;
      rotRef.current = [r[0] + e.translationX * k, clamp(r[1] - e.translationY * k, -85, 85)];
    },
    onDeactivate: (e) => {
      // Keep spinning with the speed of the throw (points/s → degrees per frame).
      const k = 57.3 / (baseRef.current * zoomRef.current);
      fling.current = [(e.velocityX * k) / 60, (-e.velocityY * k) / 60];
    },
    onFinalize: () => {
      interacting.current = false;
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    disableReanimated: true,
    block: pager,
    onBegin: () => {
      start.current = { ...start.current, zoom: zoomRef.current };
    },
    onActivate: grab,
    onUpdate: (e) => {
      zoomRef.current = clamp(start.current.zoom * e.scale, ZOOM_MIN, ZOOM_MAX);
    },
    onFinalize: () => {
      interacting.current = false;
    },
  });
  const mapGesture = useSimultaneousGestures(pan, pinch);

  const R = baseR * zoom;
  const projection = useMemo(
    () =>
      geoOrthographic()
        .scale(R)
        .translate([cx, cy])
        .rotate([rot[0], rot[1], 0])
        .clipAngle(90)
        // Coarser curve resampling (in pixels): invisible, far fewer points to draw.
        .precision(1.5),
    [rot, R, cx, cy]
  );
  // 1 decimal is plenty on screen and makes the path strings much shorter.
  const path = useMemo(() => geoPath(projection).digits(1), [projection]);
  const landShape = zoom < 1.8 ? landFar : zoom < 4 ? landMid : land;
  const center: [number, number] = [-rot[0], -rot[1]];
  const showNames = zoom >= 1.6;

  const zoomBy = (f: number) => {
    tap('light');
    zoomGoal.current = clamp((zoomGoal.current ?? zoomRef.current) * f, ZOOM_MIN, ZOOM_MAX);
  };

  /** Spin the globe so the person is centered, zoom in, then open their head. */
  const flyTo = (p: Person) => {
    tap('select');
    fling.current = [0, 0];
    zoomGoal.current = null;
    const from = { l: rotRef.current[0], p: rotRef.current[1], z: zoomRef.current };
    // Shortest way around in longitude.
    let toL = -p.lon;
    while (toL - from.l > 180) toL -= 360;
    while (toL - from.l < -180) toL += 360;
    // The person ends up a bit above the middle, so the sheet does not hide them.
    const to = { l: toL, p: -p.lat - 4 / Math.max(1, from.z), z: Math.max(from.z, 4) };
    fly.current = { from, to, t0: Date.now(), person: p };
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
            <Path
              d={path(graticule) ?? ''}
              stroke={colors.graticule}
              strokeWidth={0.6}
              fill="none"
            />
            <Path
              d={path(landShape as never) ?? ''}
              fill={colors.land}
              stroke={colors.landEdge}
              strokeWidth={0.6}
            />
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
                      fill="#111111"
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
                        { stroke: colors.halo, strokeWidth: 3.5 },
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
      </GestureDetector>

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
          zoomGoal.current = Math.max(1, zoomRef.current * 0.7);
        }}
      />
    </View>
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
