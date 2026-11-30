import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { BrainPost } from '../components/BrainPost';
import { BrainViewer } from '../components/BrainViewer';
import { GlassIcon } from '../components/Glass';
import { people } from '../data/mock';
import { PagerContext } from '../store';
import { colors, radius, type } from '../theme';
import { Person } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const land = feature(landTopo as any, (landTopo as any).objects.land) as any;
const graticule = geoGraticule10();

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

/** Left screen: a globe you spin; dots are people's heads. */
export function WorldScreen() {
  const { width, height } = useWindowDimensions();
  const { setSwipeEnabled } = useContext(PagerContext);
  const size = Math.min(width - 24, height - 260, 620);
  const baseR = size / 2 - 6;

  // rotation = [lambda, phi] in degrees (d3 convention: the point at -lambda,-phi faces us)
  const [rot, setRot] = useState<[number, number]>([-10, -30]);
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<Person | null>(null);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const interacting = useRef(false);
  const anim = useRef<number | null>(null);
  const start = useRef({ rot: rot, zoom: 1, dist: 0 });

  // Slow idle spin until the user touches it.
  useEffect(() => {
    let last = Date.now();
    let id: number;
    const tick = () => {
      const now = Date.now();
      if (!interacting.current && anim.current === null && !selected) {
        setRot(([l, p]) => [l + (now - last) * 0.004, p]);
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
          start.current = { rot: rotRef.current, zoom: zoomRef.current, dist: touchDistance(e) };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          const dist = touchDistance(e);
          if (dist > 0) {
            if (s.dist === 0) s.dist = dist;
            setZoom(clamp(s.zoom * (dist / s.dist), 1, 4));
            return;
          }
          const k = 0.35 / zoomRef.current;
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

  const projection = useMemo(
    () =>
      geoOrthographic()
        .scale(baseR * zoom)
        .translate([size / 2, size / 2])
        .rotate([rot[0], rot[1], 0])
        .clipAngle(90),
    [rot, zoom, size, baseR]
  );
  const path = useMemo(() => geoPath(projection), [projection]);
  const center: [number, number] = [-rot[0], -rot[1]];

  /** Spin the globe so the person is centered, zoom in, then open their head. */
  const flyTo = (p: Person) => {
    if (anim.current !== null) cancelAnimationFrame(anim.current);
    const from = { l: rotRef.current[0], p: rotRef.current[1], z: zoomRef.current };
    // Shortest way around in longitude.
    let toL = -p.lon;
    while (toL - from.l > 180) toL -= 360;
    while (toL - from.l < -180) toL += 360;
    const to = { l: toL, p: -p.lat, z: 2.4 };
    const t0 = Date.now();
    const D = 700;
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
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={type.title}>Le monde</Text>
        <Text style={type.caption}>
          {people.length} cerveaux à visiter · fais tourner, touche un point
        </Text>
      </View>

      <View
        style={{ width: size, height: size }}
        // Lock the horizontal pager while the finger is on the globe.
        onTouchStart={() => setSwipeEnabled(false)}
        onTouchEnd={() => setSwipeEnabled(true)}
        onTouchCancel={() => setSwipeEnabled(true)}
        {...responder.panHandlers}
      >
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={baseR * zoom} fill={colors.ocean} />
          <Path d={path(graticule) ?? ''} stroke="#E2E5E8" strokeWidth={0.6} fill="none" />
          <Path d={path(land) ?? ''} fill={colors.land} />
          <G>
            {people.map((p) => {
              if (geoDistance([p.lon, p.lat], center) > Math.PI / 2 - 0.05) return null;
              const xy = projection([p.lon, p.lat]);
              if (!xy) return null;
              const on = selected?.id === p.id;
              return (
                <G key={p.id}>
                  <Circle
                    cx={xy[0]}
                    cy={xy[1]}
                    r={14}
                    fill="transparent"
                    onPress={() => flyTo(p)}
                  />
                  <Circle
                    cx={xy[0]}
                    cy={xy[1]}
                    r={on ? 8 : 5.5}
                    fill="#fff"
                    onPress={() => flyTo(p)}
                  />
                  <Circle
                    cx={xy[0]}
                    cy={xy[1]}
                    r={on ? 5 : 3.5}
                    fill={colors.dot}
                    onPress={() => flyTo(p)}
                  />
                </G>
              );
            })}
          </G>
        </Svg>
      </View>

      <View style={styles.zoomRow}>
        <GlassIcon icon="−" label="Dézoomer" onPress={() => setZoom((z) => clamp(z / 1.4, 1, 4))} />
        <GlassIcon icon="+" label="Zoomer" onPress={() => setZoom((z) => clamp(z * 1.4, 1, 4))} />
      </View>

      <Text style={[type.caption, styles.privacy]}>
        Chaque point est un lieu choisi par la personne, jamais sa position exacte.
      </Text>

      <PersonSheet
        person={selected}
        onClose={() => {
          setSelected(null);
          setZoom(1.2);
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
                name={person.name}
                place={person.place}
                brain={person.brain}
                width={postW}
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
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', paddingTop: 110 },
  header: {
    alignSelf: 'stretch',
    paddingHorizontal: 20,
    marginBottom: 12,
    maxWidth: 560,
    width: '100%',
    marginHorizontal: 'auto',
  },
  zoomRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  roundText: { fontSize: 20, color: colors.ink },
  privacy: { textAlign: 'center', paddingHorizontal: 32, marginTop: 14 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg,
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
