import { DeviceMotion } from 'expo-sensors';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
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
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { CameraValues, SETTLE, useCamera } from '../camera';
import {
  Camera,
  cameraFor,
  clamp,
  clampOnWall,
  inQuad,
  itemAz,
  itemCorners,
  PITCH_MAX,
  PITCH_MIN,
  project,
  quadMatrix,
  rubberBand,
  View as ViewParams,
  viewParams,
  walkLimit,
  wallHit,
} from '../scene';
import { PagerContext } from '../store';
import { Brain, formatRatio, Item } from '../types';
import { tap } from './Glass';
import { CutPreview } from './ImageEditor';
import { RoomBackdrop } from './RoomBackdrop';

/**
 * - feed: drag sideways to look around 360°, tap = onPress, vertical drag scrolls the feed.
 * - view: drag to look around (and up/down a bit), pinch to walk forward.
 * - edit: same, plus tap selects an image and dragging a selected image slides it along the walls.
 *
 * Everything that moves runs on the UI thread: gestures (Gesture Handler) write the
 * camera's shared values, posters and walls are recomputed from them (Reanimated).
 * React only renders when the brain itself changes, never while you look around.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

/** Images are laid out at this width, then warped onto the wall by a perspective matrix. */
const BASE_W = 360;
const IS_WEB = Platform.OS === 'web';

/** How quickly the tilt catches up with the sensor (1/s). Smooths its 30 Hz steps. */
const TILT_RATE = 14;
/** Spin keeps going after a fling and slows down like an iOS list. Per millisecond. */
const DECELERATION = 0.996;
/** Pinch: meters walked per unit of log(scale). Same feel on every screen size. */
const PINCH_WALK = 2.6;

/** Where the arrival animation starts, relative to where you will end up. */
const SPAWN = { yaw: -0.7, pitch: 0.71, dolly: -1.5 };

/** Calls the latest version of a callback, through a function that never changes. */
function useEvent<A extends unknown[]>(fn: ((...args: A) => void) | undefined) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: A) => ref.current?.(...args), []);
}

type Props = {
  brain: Brain;
  width: number;
  height: number;
  mode: BrainViewMode;
  style?: ViewStyle;
  /** When false the view is a still frame: no tilt, no arrival animation (off-screen posts). */
  live?: boolean;
  /** Arrival animation: you "spawn" looking at the ceiling and settle on the room. */
  spawn?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMoveItem?: (item: Item) => void;
  onPress?: () => void;
  /** Lets a parent drive or read the camera (recenter, walk buttons, placing new images where you look). */
  camera?: CameraValues;
};

/** The image itself never changes while the camera moves, only its matrix does: memoized. */
const PosterContent = memo(function PosterContent({ item, selected }: { item: Item; selected: boolean }) {
  return <CutPreview item={item} width={BASE_W} outline={selected} gloss />;
});

/** One image on a wall: its 4 corners are projected and the view is warped there, on the UI thread. */
const Poster = memo(function Poster({
  item,
  room,
  v,
  cam,
  dragged,
  selected,
  born,
}: {
  item: Item;
  room: Brain;
  v: ViewParams;
  cam: SharedValue<Camera>;
  dragged: SharedValue<Item | null>;
  selected: boolean;
  born: boolean;
}) {
  const h = BASE_W / formatRatio[item.format];
  // Pop-in with a little bounce for images added while the view is open.
  const grow = useSharedValue(born ? 0.01 : 1);
  useEffect(() => {
    if (born) grow.value = withTiming(1, { duration: 550, easing: Easing.out(Easing.back(1.4)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => {
    const d = dragged.value;
    const it = d && d.id === item.id ? d : item;
    const corners = itemCorners(room, it, grow.value);
    const c = cam.value;
    const q: { x: number; y: number }[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < 4; i++) {
      const p = project(v, c, corners[i][0], corners[i][1], corners[i][2]);
      if (!p) return { opacity: 0 }; // behind you (or too close)
      q.push({ x: p.x, y: p.y });
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
    }
    if (maxX < -20 || minX > v.w + 20) return { opacity: 0 };
    const m = quadMatrix(q, BASE_W, h);
    if (!m) return { opacity: 0 };
    // RN takes a 4x4 matrix as `matrix`; react-native-web only understands it as `matrix3d`.
    return { opacity: 1, transform: [(IS_WEB ? { matrix3d: m } : { matrix: m }) as unknown as { matrix: number[] }] };
  }, [item, room, v, h]);

  return (
    <Animated.View pointerEvents="none" style={[styles.poster, { width: BASE_W, height: h }, style]}>
      <PosterContent item={item} selected={selected} />
    </Animated.View>
  );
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
  camera,
}: Props) {
  const { pagerGesture } = useContext(PagerContext);
  const ownCamera = useCamera();
  const cam = camera ?? ownCamera;
  const v = useMemo(() => viewParams(width, height), [width, height]);

  // What the gestures need to know, mirrored on the UI thread.
  const brainSV = useSharedValue(brain);
  const vSV = useSharedValue(v);
  const selSV = useSharedValue<string | null>(selectedId ?? null);
  /** While an image is dragged, its live position (saved on release). */
  const dragged = useSharedValue<Item | null>(null);
  useEffect(() => {
    brainSV.value = brain;
    // The store now has the dropped position: stop overriding it.
    dragged.value = null;
  }, [brain, brainSV, dragged]);
  useEffect(() => {
    vSV.value = v;
  }, [v, vSV]);
  useEffect(() => {
    selSV.value = selectedId ?? null;
  }, [selectedId, selSV]);

  // ---------- Arrival ("spawn") ----------
  const spawnT = useSharedValue(spawn ? 1 : 0);
  useEffect(() => {
    if (spawn && live) spawnT.value = withTiming(0, { duration: 1700, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  }, [spawn, live, spawnT]);

  // ---------- Tilt: the camera shifts a little, you feel the depth of the room ----------
  const rawTiltX = useSharedValue(0);
  const rawTiltY = useSharedValue(0);
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const tiltLoop = useFrameCallback((f) => {
    const dx = rawTiltX.value - tiltX.value;
    const dy = rawTiltY.value - tiltY.value;
    if (Math.abs(dx) + Math.abs(dy) < 0.0002) return;
    // Frame-rate independent smoothing: same feel at 60 and 120 Hz.
    const a = 1 - Math.exp((-TILT_RATE * (f.timeSincePreviousFrame ?? 16)) / 1000);
    tiltX.value += dx * a;
    tiltY.value += dy * a;
  }, false);

  useEffect(() => {
    tiltLoop.setActive(live);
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
          rawTiltX.value = clamp(rotation.gamma, -0.6, 0.6) * 1.1;
          rawTiltY.value = clamp(rotation.beta - base, -0.4, 0.4) * 0.6;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
      tiltLoop.setActive(false);
      rawTiltX.value = 0;
      rawTiltY.value = 0;
      tiltX.value = 0;
      tiltY.value = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // ---------- The camera actually drawn ----------
  const drawn = useDerivedValue(() => {
    const s = spawnT.value;
    return cameraFor(
      { yaw: cam.yaw.value + SPAWN.yaw * s, pitch: cam.pitch.value + SPAWN.pitch * s, dolly: cam.dolly.value + SPAWN.dolly * s },
      { x: tiltX.value, y: tiltY.value },
      brainSV.value,
    );
  });

  // ---------- Callbacks back to React (only on discrete events, never per frame) ----------
  const press = useEvent(onPress);
  const moveItem = useEvent(onMoveItem);
  const select = useEvent((id: string | null) => {
    if (id) tap('select');
    onSelect?.(id);
  });
  const haptic = useCallback((kind: 'light' | 'select') => tap(kind), []);

  /** Front-most image under the finger (last drawn = on top). */
  const pickAt = (x: number, y: number) => {
    'worklet';
    const b = brainSV.value;
    const c = drawn.value;
    const vv = vSV.value;
    const dr = dragged.value;
    for (let i = b.items.length - 1; i >= 0; i--) {
      const it = dr && dr.id === b.items[i].id ? dr : b.items[i];
      const corners = itemCorners(b, it);
      const q: { x: number; y: number }[] = [];
      let ok = true;
      for (let k = 0; k < 4; k++) {
        const p = project(vv, c, corners[k][0], corners[k][1], corners[k][2]);
        if (!p) {
          ok = false;
          break;
        }
        q.push({ x: p.x, y: p.y });
      }
      if (ok && inQuad(q, x, y)) return it.id;
    }
    return null;
  };

  // ---------- Gestures (all callbacks run on the UI thread) ----------
  const pitchAcc = useSharedValue(0);
  const dollyStart = useSharedValue(0);
  const pinching = useSharedValue(false);
  const dragBase = useSharedValue<{ item: Item; az: number } | null>(null);
  const dragDx = useSharedValue(0);
  const dragDy = useSharedValue(0);
  const isFeed = mode === 'feed';
  const isEdit = mode === 'edit';

  const pan = usePanGesture({
    // Feed: only a sideways drag looks around, a vertical one is left to the list.
    activeOffsetX: isFeed ? [-8, 8] : undefined,
    failOffsetY: isFeed ? [-10, 10] : undefined,
    minDistance: isFeed ? undefined : 6,
    block: pagerGesture,
    onBegin: () => {
      // Touching the room stops a spin right away, like catching a list.
      cancelAnimation(cam.yaw);
    },
    onActivate: () => {
      cancelAnimation(cam.pitch);
      pitchAcc.value = cam.pitch.value;
      const sel = selSV.value;
      const it = isEdit && sel ? brainSV.value.items.find((i) => i.id === sel) : undefined;
      dragBase.value = it ? { item: it, az: itemAz(brainSV.value, it) } : null;
      dragDx.value = 0;
      dragDy.value = 0;
    },
    onUpdate: (e) => {
      if (pinching.value || e.numberOfPointers > 1) return; // two fingers = walking
      const vv = vSV.value;
      const base = dragBase.value;
      if (base) {
        // Slide the poster along the walls (it can turn corners) and up/down.
        dragDx.value += e.changeX;
        dragDy.value += e.changeY;
        const b = brainSV.value;
        const { wall, u } = wallHit(b, base.az + dragDx.value / vv.f);
        const k = vv.f / 5; // ~pixels per meter on a wall a few meters away
        const next = clampOnWall(b, { ...base.item, wall, u, v: base.item.v - dragDy.value / k });
        if (next.wall !== (dragged.value ?? base.item).wall) scheduleOnRN(haptic, 'select');
        dragged.value = next;
        return;
      }
      // Content follows the finger, 1:1, no smoothing: zero lag.
      cam.yaw.value -= e.changeX / vv.f;
      if (!isFeed) {
        pitchAcc.value += e.changeY / vv.f;
        cam.pitch.value = rubberBand(pitchAcc.value, PITCH_MIN, PITCH_MAX, 0.18);
      }
    },
    onDeactivate: (e) => {
      if (dragBase.value) {
        const dropped = dragged.value;
        dragBase.value = null;
        if (e.canceled || !dropped) dragged.value = null;
        else {
          scheduleOnRN(moveItem, dropped);
          scheduleOnRN(haptic, 'light');
        }
        return;
      }
      const p = cam.pitch.value;
      if (p > PITCH_MAX || p < PITCH_MIN) cam.pitch.value = withSpring(clamp(p, PITCH_MIN, PITCH_MAX), SETTLE);
      // Fling: keep spinning with the finger's real speed, then slow down.
      if (!e.canceled && Math.abs(e.velocityX) > 150)
        cam.yaw.value = withDecay({ velocity: -e.velocityX / vSV.value.f, deceleration: DECELERATION });
    },
  });

  const pinch = usePinchGesture({
    enabled: !isFeed,
    block: pagerGesture,
    onActivate: () => {
      cancelAnimation(cam.dolly);
      const lim = walkLimit(brainSV.value);
      dollyStart.value = clamp(cam.dolly.value, -lim, lim);
      pinching.value = true;
    },
    onUpdate: (e) => {
      const lim = walkLimit(brainSV.value);
      cam.dolly.value = rubberBand(dollyStart.value + Math.log(Math.max(e.scale, 0.01)) * PINCH_WALK, -lim, lim, 0.5);
    },
    onFinalize: () => {
      if (!pinching.value) return;
      pinching.value = false;
      const lim = walkLimit(brainSV.value);
      const d = cam.dolly.value;
      if (d > lim || d < -lim) cam.dolly.value = withSpring(clamp(d, -lim, lim), SETTLE);
    },
  });

  const tapGesture = useTapGesture({
    block: pagerGesture,
    onActivate: (e) => {
      if (isFeed) scheduleOnRN(press);
      else if (isEdit) scheduleOnRN(select, pickAt(e.x, e.y));
    },
  });

  const panOrTap = useCompetingGestures(pan, tapGesture);
  const gesture = useSimultaneousGestures(panOrTap, pinch);

  // ---------- Posters ----------
  // Only the room size matters to place an image: keep the posters' input small and stable.
  const room = useMemo<Brain>(() => ({ size: brain.size, items: [] }), [brain.size]);
  // Images added while this view is open pop in with a bounce.
  const seen = useRef<Set<string> | null>(null);
  if (!seen.current) seen.current = new Set(brain.items.map((i) => i.id));

  return (
    <GestureDetector gesture={gesture} touchAction={isFeed ? 'pan-y' : 'none'}>
      <View style={[{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }, style]}>
        <RoomBackdrop v={v} cam={drawn} brain={brain} />
        {brain.items.map((it) => {
          const born = !seen.current!.has(it.id);
          if (born) seen.current!.add(it.id);
          return (
            <Poster
              key={it.id}
              item={it}
              room={room}
              v={v}
              cam={drawn}
              dragged={dragged}
              selected={it.id === selectedId}
              born={born}
            />
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: 0, top: 0, transformOrigin: [0, 0, 0] },
});
