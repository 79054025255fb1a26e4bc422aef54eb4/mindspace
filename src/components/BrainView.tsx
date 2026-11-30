import { DeviceMotion } from 'expo-sensors';
import React, { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import {
  CameraTarget,
  cameraFor,
  clamp,
  clampOnWall,
  inQuad,
  itemAz,
  itemCorners,
  newTarget,
  PITCH_MAX,
  PITCH_MIN,
  project,
  quadMatrix,
  viewParams,
  walkLimit,
  wallHit,
} from '../scene';
import { PagerContext } from '../store';
import { Brain, Item, itemRatio } from '../types';
import { tap } from './Glass';
import { PosterImage } from './Poster';
import { prefetchImages } from '../images';
import { RoomBackdrop } from './RoomBackdrop';

/**
 * - feed: drag sideways to look around 360°, tap = onPress, vertical drag scrolls the feed.
 * - view: drag to look around (and up/down a bit), pinch to walk forward.
 * - edit: same, plus tap selects an image and dragging a selected image slides it along the walls.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

/** Strips on the left/right screen edges where a swipe still changes page. */
const PAGE_EDGE = 24;

/** Images are laid out at this width, then warped onto the wall by a perspective matrix. */
const BASE_W = 360;

const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};
/** RN takes a 4x4 matrix as `matrix`; react-native-web only understands it as `matrix3d`. */
const warp = (m: number[]) =>
  (Platform.OS === 'web' ? { matrix3d: m } : { matrix: m }) as unknown as { matrix: number[] };

const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

type Props = {
  brain: Brain;
  width: number;
  height: number;
  mode: BrainViewMode;
  style?: ViewStyle;
  /** When false the view is a still frame: no tilt, no animation (off-screen posts). */
  live?: boolean;
  /** Arrival animation: you "spawn" looking at the ceiling and settle on the room. */
  spawn?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMoveItem?: (item: Item) => void;
  onPress?: () => void;
  /** Lets a parent drive or read the camera (zoom buttons, placing new images where you look). */
  camRef?: React.RefObject<CameraTarget>;
};

/** The image itself never changes while the camera moves, only its matrix does: memoized. */
const Poster = memo(function Poster({ item, selected }: { item: Item; selected: boolean }) {
  return <PosterImage item={item} width={BASE_W} outline={selected} gloss />;
});

export function BrainView({
  brain,
  width,
  height,
  mode,
  style,
  live = true,
  spawn,
  selectedId,
  onSelect,
  onMoveItem,
  onPress,
  camRef,
}: Props) {
  const { setSwipeEnabled } = useContext(PagerContext);
  const { width: screenW } = useWindowDimensions();
  const ownTarget = useRef<CameraTarget>(newTarget());
  const target = camRef ?? ownTarget;
  const tilt = useRef({ x: 0, y: 0 });
  const v = useMemo(() => viewParams(width, height), [width, height]);
  const brainRef = useRef(brain);
  brainRef.current = brain;

  // The eased camera (what we draw) and the clock, both advanced every frame.
  const eased = useRef<CameraTarget>(
    spawn
      ? { yaw: target.current!.yaw - 0.7, pitch: 0.75, dolly: -1.5, spin: 0 }
      : { ...target.current! }
  );
  const [frame, setFrame] = useState({ cam: cameraFor(eased.current, tilt.current, brain), t: 0 });
  const t0 = useRef(Date.now());
  const grabbing = useRef(false);
  const lastBorn = useRef(-10);

  useEffect(() => {
    if (!live) return;
    let id: number;
    let last = { yaw: NaN, pitch: 0, dolly: 0, tx: 0, ty: 0 };
    const tick = () => {
      const tg = target.current!;
      // Fling momentum.
      if (!grabbing.current && Math.abs(tg.spin) > 0.0002) {
        tg.yaw += tg.spin;
        tg.spin *= 0.94;
      } else if (!grabbing.current) tg.spin = 0;
      const e = eased.current;
      const t = (Date.now() - t0.current) / 1000;
      const k = spawn && t < 1.6 ? 0.045 : 0.2;
      e.yaw += (tg.yaw - e.yaw) * k;
      e.pitch += (tg.pitch - e.pitch) * k;
      e.dolly += (tg.dolly - e.dolly) * k;
      // Only re-render when something actually moved (or a pop-in is playing): saves battery.
      const moved =
        Number.isNaN(last.yaw) ||
        Math.abs(e.yaw - last.yaw) +
          Math.abs(e.pitch - last.pitch) +
          Math.abs(e.dolly - last.dolly) >
          0.00005 ||
        Math.abs(tilt.current.x - last.tx) + Math.abs(tilt.current.y - last.ty) > 0.0005;
      if (moved || t - lastBorn.current < 0.7) {
        last = {
          yaw: e.yaw,
          pitch: e.pitch,
          dolly: e.dolly,
          tx: tilt.current.x,
          ty: tilt.current.y,
        };
        setFrame({ cam: cameraFor(e, tilt.current, brainRef.current), t });
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [live, target, spawn]);

  // Tilt the phone = the camera shifts a little sideways/up: you feel the depth of the room.
  useEffect(() => {
    if (!live) return;
    let sub: { remove: () => void } | null = null;
    let base: number | null = null;
    let cancelled = false;
    DeviceMotion.isAvailableAsync()
      .then((ok) => {
        if (!ok || cancelled) return;
        DeviceMotion.setUpdateInterval(33);
        sub = DeviceMotion.addListener(({ rotation }) => {
          if (!rotation) return;
          if (base === null) base = rotation.beta;
          tilt.current = {
            x: clamp(rotation.gamma, -0.6, 0.6) * 1.1,
            y: clamp(rotation.beta - base, -0.4, 0.4) * 0.6,
          };
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
      tilt.current = { x: 0, y: 0 };
    };
  }, [live]);

  // Pop-in animation for images added while this view is open.
  const seen = useRef<Map<string, number> | null>(null);
  if (!seen.current) seen.current = new Map(brain.items.map((i) => [i.id, -10]));
  for (const it of brain.items)
    if (!seen.current.has(it.id)) {
      // Real clock, not frame.t: the frame clock only advances when the camera moves, so a new
      // image could stay a dot until you turned around (no tilt sensor on the web).
      const now = (Date.now() - t0.current) / 1000;
      seen.current.set(it.id, now);
      lastBorn.current = now;
    }

  // While dragging an image we render a local copy and only save on release.
  const [dragged, setDragged] = useState<Item | null>(null);

  const { cam, t } = frame;

  type Drawable = { item: Item; depth: number; quad: { x: number; y: number }[]; matrix: number[] };

  // Images out of view are kept mounted but hidden: turning around never reloads them.
  const { drawables, hidden } = useMemo(() => {
    const out: Drawable[] = [];
    const off: Item[] = [];
    for (const raw of brain.items) {
      const it = dragged && raw.id === dragged.id ? dragged : raw;
      const born = seen.current!.get(it.id) ?? -10;
      const grow = clamp((t - born) / 0.55, 0, 1);
      const s = grow >= 1 ? 1 : Math.max(0.01, easeOutBack(grow));
      const pts = itemCorners(brain, it, s).map((c) => project(v, cam, c[0], c[1], c[2]));
      const quad = pts.every((p) => p) ? pts.map((p) => ({ x: p!.x, y: p!.y })) : null;
      const xs = quad?.map((q) => q.x) ?? [];
      const onScreen = quad && !(Math.max(...xs) < -20 || Math.min(...xs) > v.w + 20);
      const matrix = onScreen ? quadMatrix(quad, BASE_W, BASE_W / itemRatio(it)) : null;
      if (!quad || !matrix) {
        off.push(it); // behind you, too close or off to the side
        continue;
      }
      const depth = pts.reduce((a, p) => a + p!.depth, 0) / 4;
      out.push({ item: it, depth, quad, matrix });
    }
    return { drawables: out.sort((a, b) => b.depth - a.depth), hidden: off }; // far first
  }, [brain, dragged, v, cam, t]);

  // Fetch every image of the room as soon as it opens, not when you turn to face it.
  const uris = brain.items.map((i) => i.uri).join('\n');
  useEffect(() => {
    if (uris) prefetchImages(uris.split('\n'));
  }, [uris]);

  const live2 = useRef({
    brain,
    mode,
    selectedId,
    onSelect,
    onMoveItem,
    onPress,
    dragged,
    drawables,
    v,
  });
  live2.current = { brain, mode, selectedId, onSelect, onMoveItem, onPress, dragged, drawables, v };
  const start = useRef({
    yaw: 0,
    pitch: 0,
    dolly: 0,
    dist: 0,
    moved: false,
    item: null as Item | null,
    az: 0,
  });

  /** Front-most image under the finger. */
  const pick = (x: number, y: number) => {
    const ds = live2.current.drawables;
    for (let i = ds.length - 1; i >= 0; i--) if (inQuad(ds[i].quad, x, y)) return ds[i];
    return null;
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: () => true,
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => live2.current.mode === 'feed',
        onPanResponderGrant: (e) => {
          setSwipeEnabled(false);
          grabbing.current = true;
          const tg = target.current!;
          tg.spin = 0;
          const { brain: b, selectedId: sel, mode: m } = live2.current;
          const item = m === 'edit' && sel ? (b.items.find((i) => i.id === sel) ?? null) : null;
          start.current = {
            yaw: tg.yaw,
            pitch: tg.pitch,
            dolly: tg.dolly,
            dist: touchDistance(e),
            moved: false,
            item,
            az: item ? itemAz(b, item) : 0,
          };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          if (Math.abs(g.dx) + Math.abs(g.dy) > 6) s.moved = true;
          const { mode: m, v: vv, brain: b } = live2.current;
          const tg = target.current!;
          const dist = touchDistance(e);
          if (dist > 0 && m !== 'feed') {
            if (s.dist === 0) s.dist = dist;
            const lim = walkLimit(b);
            tg.dolly = clamp(s.dolly + (dist - s.dist) * 0.012, -lim, lim);
            return;
          }
          if (s.item) {
            // Slide the poster along the walls (it can turn corners) and up/down.
            const it = s.item;
            const az = s.az + g.dx / vv.f;
            const { wall, u } = wallHit(b, az);
            const k = vv.f / 5; // ~pixels per meter on a wall a few meters away
            setDragged(clampOnWall(b, { ...it, wall, u, v: it.v - g.dy / k }));
            return;
          }
          // Content follows the finger.
          tg.yaw = s.yaw - g.dx / vv.f;
          if (m !== 'feed') tg.pitch = clamp(s.pitch + g.dy / vv.f, PITCH_MIN, PITCH_MAX);
        },
        onPanResponderRelease: (e, g) => {
          setSwipeEnabled(true);
          grabbing.current = false;
          const s = start.current;
          const l = live2.current;
          if (s.item && l.dragged) {
            l.onMoveItem?.(l.dragged);
            setDragged(null);
            return;
          }
          if (s.moved) {
            // Fling to keep spinning.
            if (!s.item && Math.abs(g.vx) > 0.3) target.current!.spin = (-g.vx * 16) / l.v.f;
            return;
          }
          if (l.mode === 'feed') {
            l.onPress?.();
            return;
          }
          if (l.mode === 'edit') {
            const hit = pick(e.nativeEvent.locationX, e.nativeEvent.locationY);
            if (hit) tap('select');
            l.onSelect?.(hit ? hit.item.id : null);
          }
        },
        onPanResponderTerminate: () => {
          setSwipeEnabled(true);
          grabbing.current = false;
          setDragged(null);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <View
      style={[{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }, style]}
      // The pages scroll natively and would start moving before our gesture is granted: lock
      // the swipe as soon as a finger lands, except on the screen edges (kept to change page).
      onTouchStart={(e) => {
        const x = e.nativeEvent.pageX;
        if (x > PAGE_EDGE && x < screenW - PAGE_EDGE) setSwipeEnabled(false);
      }}
      onTouchEnd={() => setSwipeEnabled(true)}
      onTouchCancel={() => setSwipeEnabled(true)}
      {...responder.panHandlers}
    >
      <RoomBackdrop v={v} cam={cam} brain={brain} />
      {/* One list (same keys) so an image moving in or out of view is never remounted. */}
      {[...hidden.map((item) => ({ item, matrix: null })), ...drawables].map(({ item, matrix }) => (
        <View
          key={item.id}
          pointerEvents="none"
          style={[
            styles.poster,
            { width: BASE_W, height: BASE_W / itemRatio(item) },
            matrix ? { transform: [warp(matrix)] } : styles.hidden,
          ]}
        >
          <Poster item={item} selected={!!matrix && item.id === selectedId} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: 0, top: 0, transformOrigin: [0, 0, 0] },
  hidden: { opacity: 0 },
});
