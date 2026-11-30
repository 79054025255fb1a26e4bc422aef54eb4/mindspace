import { DeviceMotion } from 'expo-sensors';
import React, { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import {
  CameraTarget,
  cameraFor,
  clamp,
  clampOnWall,
  inQuad,
  itemCorners,
  newTarget,
  PITCH_MAX,
  PITCH_MIN,
  project,
  quadMatrix,
  screenToWall,
  viewParams,
  walkLimit,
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
 * - edit: same, plus tap selects an image; a drag that starts ON the selected image moves it
 *   (anywhere else it turns the camera). Near the screen edges the camera turns to follow it.
 *
 * Gestures are native (react-native-gesture-handler): a drag in the room blocks the page swipe
 * at the OS level, so the app never starts sliding to the next page.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

/** Full-screen room only: strips on the left/right edges where a swipe still changes page. */
const PAGE_EDGE = 24;
/** While carrying an image, this close to a side the camera turns (faster near the edge). */
const CARRY_EDGE = 70;
const CARRY_SPEED = 0.022;

/** Images are laid out at this width, then warped onto the wall by a perspective matrix. */
const BASE_W = 360;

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
  const { gesture: pager } = useContext(PagerContext);
  const ownTarget = useRef<CameraTarget>(newTarget());
  const target = camRef ?? ownTarget;
  const tilt = useRef({ x: 0, y: 0 });
  const rawTilt = useRef({ x: 0, y: 0 });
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

  /** What the current touch does: look around, or carry the selected image. */
  const touch = useRef({
    kind: 'look' as 'look' | 'item' | 'twist',
    yaw: 0,
    pitch: 0,
    dolly: 0,
    item: null as Item | null,
    /** Offset between the finger's point on the wall and the image center, kept while carrying. */
    du: 0,
    dv: 0,
    x: 0,
    y: 0,
  });
  /** Two fingers on the selected image (see startTwist): declared before the gestures use it. */
  const twist = useRef({
    on: false,
    item: null as Item | null,
    scale: 1,
    rot: 0,
    snapped: true,
    /** Pinch and rotation each begin / finalize: the twist ends when both are done. */
    live: 0,
  });
  // While dragging an image we render a local copy and only save on release.
  const [dragged, setDragged] = useState<Item | null>(null);
  const draggedRef = useRef<Item | null>(null);

  /** Puts the carried image under the finger, for the camera as it is right now. */
  const carry = () => {
    const t = touch.current;
    if (t.kind !== 'item' || !t.item) return;
    const b = brainRef.current;
    const cam = cameraFor(target.current!, tilt.current, b);
    const hit = screenToWall(b, v, cam, t.x, t.y);
    if (!hit) return;
    const next = clampOnWall(b, { ...t.item, wall: hit.wall, u: hit.u + t.du, v: hit.v + t.dv });
    draggedRef.current = next;
    setDragged(next);
  };
  const carryRef = useRef(carry);
  carryRef.current = carry;

  useEffect(() => {
    if (!live) return;
    let id: number;
    let last = { yaw: NaN, pitch: 0, dolly: 0, tx: 0, ty: 0 };
    const tick = () => {
      const tg = target.current!;
      // Carrying an image close to a side: the camera turns gently towards it.
      const tc = touch.current;
      if (grabbing.current && tc.kind === 'item') {
        const edge =
          tc.x < CARRY_EDGE
            ? -(1 - tc.x / CARRY_EDGE)
            : tc.x > width - CARRY_EDGE
              ? 1 - (width - tc.x) / CARRY_EDGE
              : 0;
        if (edge !== 0) {
          tg.yaw += CARRY_SPEED * edge;
          carryRef.current();
        }
      }
      // Fling momentum.
      if (!grabbing.current && Math.abs(tg.spin) > 0.0002) {
        tg.yaw += tg.spin;
        tg.spin *= 0.94;
      } else if (!grabbing.current) tg.spin = 0;
      // Phone tilt, smoothed (the sensor is coarser than the screen refresh).
      tilt.current = {
        x: tilt.current.x + (rawTilt.current.x - tilt.current.x) * 0.25,
        y: tilt.current.y + (rawTilt.current.y - tilt.current.y) * 0.25,
      };
      const e = eased.current;
      const t = (Date.now() - t0.current) / 1000;
      // Finger on the room: the view sticks to it, no lag. Otherwise ease (fling, buttons, spawn).
      const k = grabbing.current ? 1 : spawn && t < 1.6 ? 0.045 : 0.2;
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
  }, [live, target, spawn, width]);

  // Tilt the phone = the camera shifts a little sideways/up: you feel the depth of the room.
  useEffect(() => {
    if (!live) return;
    let sub: { remove: () => void } | null = null;
    let base: number | null = null;
    let cancelled = false;
    DeviceMotion.isAvailableAsync()
      .then((ok) => {
        if (!ok || cancelled) return;
        if (Platform.OS !== 'web') DeviceMotion.setUpdateInterval(16);
        sub = DeviceMotion.addListener(({ rotation }) => {
          if (!rotation) return;
          if (base === null) base = rotation.beta;
          rawTilt.current = {
            x: clamp(rotation.gamma, -0.6, 0.6) * 1.1,
            y: clamp(rotation.beta - base, -0.4, 0.4) * 0.6,
          };
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
      rawTilt.current = { x: 0, y: 0 };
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

  const { cam, t } = frame;

  type Drawn = { item: Item; quad: { x: number; y: number }[] | null; matrix: number[] | null };

  // Drawn in the order the images were stuck on the walls: the latest one is on top. From inside
  // a box no wall can hide another, so this order is always right (no depth sorting needed).
  // Images out of view stay mounted but hidden: turning around never reloads them.
  const drawn = useMemo(
    () =>
      brain.items.map<Drawn>((raw) => {
        const it = dragged && raw.id === dragged.id ? dragged : raw;
        const born = seen.current!.get(it.id) ?? -10;
        const grow = clamp((t - born) / 0.55, 0, 1);
        const s = grow >= 1 ? 1 : Math.max(0.01, easeOutBack(grow));
        const pts = itemCorners(brain, it, s).map((c) => project(v, cam, c[0], c[1], c[2]));
        const quad = pts.every((p) => p) ? pts.map((p) => ({ x: p!.x, y: p!.y })) : null;
        const xs = quad?.map((q) => q.x) ?? [];
        const onScreen = quad && !(Math.max(...xs) < -20 || Math.min(...xs) > v.w + 20);
        const matrix = onScreen ? quadMatrix(quad, BASE_W, BASE_W / itemRatio(it)) : null;
        return { item: it, quad: matrix ? quad : null, matrix };
      }),
    [brain, dragged, v, cam, t]
  );

  // Fetch every image of the room as soon as it opens, not when you turn to face it.
  const uris = brain.items.map((i) => i.uri).join('\n');
  useEffect(() => {
    if (uris) prefetchImages(uris.split('\n'));
  }, [uris]);

  const live2 = useRef({ brain, mode, selectedId, onSelect, onMoveItem, onPress, drawn, v });
  live2.current = { brain, mode, selectedId, onSelect, onMoveItem, onPress, drawn, v };

  /** Front-most image under the finger (the last stuck one wins). */
  const pick = (x: number, y: number) => {
    const ds = live2.current.drawn;
    for (let i = ds.length - 1; i >= 0; i--) {
      const q = ds[i].quad;
      if (q && inQuad(q, x, y)) return ds[i];
    }
    return null;
  };

  const feed = mode === 'feed';
  const endTouch = () => {
    grabbing.current = false;
    const tc = touch.current;
    if (tc.kind === 'item') {
      if (draggedRef.current) live2.current.onMoveItem?.(draggedRef.current);
      draggedRef.current = null;
      setDragged(null);
      tc.kind = 'look';
      tc.item = null;
    }
    // After a twist, lifting the fingers must not fling the camera.
    if (tc.kind === 'twist') tc.kind = 'look';
  };

  const pan = usePanGesture({
    runOnJS: true,
    disableReanimated: true,
    // The page swipe waits for this drag to fail: in a room, a drag is always for the room.
    block: pager,
    // In the feed, only a sideways drag is for the room; up/down scrolls the feed.
    activeOffsetX: feed ? [-6, 6] : undefined,
    failOffsetY: feed ? [-12, 12] : undefined,
    minDistance: feed ? undefined : 2,
    // Full-screen room: a thin strip on each side still swipes to the next page.
    hitSlop: mode === 'edit' ? { left: -PAGE_EDGE, right: -PAGE_EDGE } : undefined,
    onBegin: (e) => {
      const tg = target.current!;
      const { brain: b, selectedId: sel, mode: m } = live2.current;
      const tc = touch.current;
      tc.kind = 'look';
      tc.item = null;
      tc.yaw = tg.yaw;
      tc.pitch = tg.pitch;
      tc.dolly = tg.dolly;
      tc.x = e.x;
      tc.y = e.y;
      // Carry the selected image only if the finger starts on it.
      if (m === 'edit' && sel) {
        const hit = pick(e.x, e.y);
        if (hit && hit.item.id === sel) {
          const item = b.items.find((i) => i.id === sel) ?? null;
          const w = item && screenToWall(b, v, cameraFor(tg, tilt.current, b), e.x, e.y);
          if (item && w) {
            tc.kind = 'item';
            tc.item = item;
            tc.du = w.wall === item.wall ? item.u - w.u : 0;
            tc.dv = item.v - w.v;
          }
        }
      }
    },
    onActivate: () => {
      grabbing.current = true;
      target.current!.spin = 0;
      if (touch.current.kind === 'item') tap('select');
    },
    onUpdate: (e) => {
      const tc = touch.current;
      tc.x = e.x;
      tc.y = e.y;
      // Two fingers on the image: the twist / pinch drives it, the camera stays put.
      if (twist.current.on || tc.kind === 'twist') return;
      if (tc.kind === 'item') {
        carry();
        return;
      }
      // Content follows the finger, 1:1.
      const tg = target.current!;
      const f = live2.current.v.f;
      tg.yaw = tc.yaw - e.translationX / f;
      if (!feed) tg.pitch = clamp(tc.pitch + e.translationY / f, PITCH_MIN, PITCH_MAX);
    },
    onDeactivate: (e) => {
      // Fling to keep spinning (velocity is in points per second; spin is per frame).
      if (touch.current.kind === 'look' && Math.abs(e.velocityX) > 250)
        target.current!.spin = -e.velocityX / 60 / live2.current.v.f;
    },
    onFinalize: endTouch,
  });

  /**
   * Two fingers on the selected image: twist to tilt it, pinch to resize it (like a sticker).
   * Two fingers anywhere else: pinch walks forward / back.
   */
  const startTwist = (x: number, y: number) => {
    const tw = twist.current;
    if (tw.on) return true;
    const { mode: m, selectedId: sel, brain: b } = live2.current;
    if (m !== 'edit' || !sel) return false;
    const hit = pick(x, y);
    if (!hit || hit.item.id !== sel) return false;
    // Take over from a one-finger carry if there was one.
    const base = draggedRef.current ?? b.items.find((i) => i.id === sel) ?? null;
    if (!base) return false;
    touch.current.kind = 'twist';
    touch.current.item = null;
    Object.assign(tw, { on: true, item: base, scale: 1, rot: 0, snapped: true });
    tap('select');
    return true;
  };
  const applyTwist = () => {
    const tw = twist.current;
    if (!tw.on || !tw.item) return;
    let angle = (tw.item.angle ?? 0) + tw.rot;
    // Snaps to straight (0°, ±90°, 180°) within ~4°, with a tick when it lands.
    const straight = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const snap = Math.abs(angle - straight) < 0.07;
    if (snap) angle = straight;
    if (snap && !tw.snapped) tap('select');
    tw.snapped = snap;
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const next = clampOnWall(brainRef.current, {
      ...tw.item,
      size: tw.item.size * tw.scale,
      angle: Math.abs(angle) < 1e-6 ? 0 : angle,
    });
    draggedRef.current = next;
    setDragged(next);
  };
  const beginTwoFingers = () => {
    twist.current.live++;
  };
  const endTwist = () => {
    const tw = twist.current;
    tw.live = Math.max(0, tw.live - 1);
    if (!tw.on || tw.live > 0) return;
    tw.on = false;
    tw.item = null;
    if (draggedRef.current) live2.current.onMoveItem?.(draggedRef.current);
    draggedRef.current = null;
    setDragged(null);
  };

  const pinch = usePinchGesture({
    runOnJS: true,
    disableReanimated: true,
    enabled: !feed,
    block: pager,
    onBegin: () => {
      touch.current.dolly = target.current!.dolly;
      beginTwoFingers();
    },
    onActivate: (e) => {
      startTwist(e.focalX, e.focalY);
    },
    onUpdate: (e) => {
      if (twist.current.on) {
        twist.current.scale = e.scale;
        applyTwist();
        return;
      }
      const lim = walkLimit(live2.current.brain);
      target.current!.dolly = clamp(touch.current.dolly + Math.log(e.scale) * 3, -lim, lim);
    },
    onFinalize: endTwist,
  });

  const rotation = useRotationGesture({
    runOnJS: true,
    disableReanimated: true,
    enabled: mode === 'edit',
    block: pager,
    onBegin: beginTwoFingers,
    onActivate: (e) => {
      startTwist(e.anchorX, e.anchorY);
    },
    onUpdate: (e) => {
      if (!twist.current.on) return;
      twist.current.rot = e.rotation;
      applyTwist();
    },
    onFinalize: endTwist,
  });

  const tapGesture = useTapGesture({
    runOnJS: true,
    disableReanimated: true,
    maxDistance: 10,
    onActivate: (e) => {
      const l = live2.current;
      if (l.mode === 'feed') l.onPress?.();
      else if (l.mode === 'edit') {
        const hit = pick(e.x, e.y);
        if (hit) tap('select');
        l.onSelect?.(hit ? hit.item.id : null);
      }
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, rotation, tapGesture);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }, style]}>
        <RoomBackdrop v={v} cam={cam} brain={brain} />
        {/* One keyed list, in stuck order: moving in or out of view never remounts an image. */}
        {drawn.map(({ item, matrix }) => (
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
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: 0, top: 0, transformOrigin: [0, 0, 0] },
  hidden: { opacity: 0 },
});
