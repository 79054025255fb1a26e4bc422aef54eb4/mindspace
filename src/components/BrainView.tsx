import Ionicons from '@expo/vector-icons/Ionicons';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import {
  GestureDetector,
  GestureStateManager,
  State,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { CameraValues, SETTLE, useCamera } from '../camera';
import { prefetchImages } from '../images';
import {
  Camera,
  cameraFor,
  clamp,
  clampOnWall,
  snapToEdges,
  inQuad,
  PITCH_MAX,
  PITCH_MIN,
  POSTER_W,
  posterNeedsPieces,
  posterQuad,
  quadMatrix,
  tileQuad,
  rubberBand,
  screenToWall,
  View as ViewParams,
  viewParams,
  walkLimit,
} from '../scene';
import { PagerContext } from '../store';
import { TiltDriver, useTilt } from '../tilt';
import { cropItem, scaleItem, Side, sideDepth } from '../resize';
import { Brain, Item, itemRatio } from '../types';
import { tap } from './Glass';
import { PosterImage, wallSource } from './Poster';
import { RoomBackdrop } from './RoomBackdrop';

/**
 * - feed: drag sideways to look around 360°, tap = onPress, vertical drag scrolls the feed.
 * - view: drag to look around (and up/down a bit), pinch to walk forward, tilt for parallax.
 * - edit: same, plus tap selects an image; a drag that starts ON the selected image moves it
 *   (anywhere else it turns the camera). Near the screen edges the camera turns to follow it.
 *
 * Everything that moves runs on the UI thread: gestures (Gesture Handler) write the camera's
 * shared values, posters and walls are recomputed from them (Reanimated). React only renders
 * when the brain itself changes, never while you look around. A drag in the room blocks the
 * page swipe natively, so the app never starts sliding to the next page.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

/**
 * A drag that starts this close to a side of the screen, horizontal and fast, changes page
 * instead of turning the room. A slow one still turns the room.
 */
const PAGE_EDGE = 32;
/** How far (px) an edge drag goes before deciding, and the speed (px/ms) that means "next page". */
const EDGE_DECIDE = 14;
const EDGE_SPEED = 0.45;
/**
 * While carrying an image, this close to a side the camera turns (faster near the edge), once
 * the finger has stayed there CARRY_WAIT ms: a quick move to the side (into a corner) does not.
 */
const CARRY_EDGE = 56;
const CARRY_WAIT = 350;
/** Radians per second at the very edge. */
const CARRY_SPEED = 1.3;
/** Spin keeps going after a fling and slows down like an iOS list. Per millisecond. */
const DECELERATION = 0.996;
/** Pinch: meters walked per unit of log(scale). Same feel on every screen size. */
const PINCH_WALK = 3;
/** Where the arrival animation starts, relative to where you will end up. */
const SPAWN = { yaw: -0.7, pitch: 0.71, dolly: -1.5 };
const IS_WEB = Platform.OS === 'web';
/** Rotate handle above the selected image: its size and distance from the image's top side. */
const HANDLE = 36;
const HANDLE_GAP = 30;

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
  /** Feed only: a double tap (like a photo on Instagram). The single tap then waits a moment. */
  onDoubleTap?: (x: number, y: number) => void;
  /** Lets a parent drive or read the camera (zoom buttons, placing new images where you look). */
  camera?: CameraValues;
};

/** The image itself never changes while the camera moves, only its matrix does: memoized. */
const PosterContent = memo(function PosterContent({
  item,
  selected,
}: {
  item: Item;
  selected: boolean;
}) {
  return <PosterImage item={item} width={POSTER_W} outline={selected} gloss onWall />;
});

/**
 * An image partly behind you but partly on screen (over your head on the ceiling, under your
 * feet, beside you at the edge of the screen) is drawn as TILES × TILES pieces, each with its
 * own perspective: the pieces behind you are skipped, the rest still shows. Every other image
 * is one piece (much cheaper). See posterNeedsPieces. Hysteresis so it does not flip back and
 * forth: pieces from SPLIT_IN m from the camera plane, one piece again past SPLIT_OUT.
 */
const TILES = 5;
const SPLIT_IN = 0.3;
const SPLIT_OUT = 0.6;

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
  const h = POSTER_W / itemRatio(item);
  // Pop-in with a little bounce for images added while the view is open.
  const grow = useSharedValue(born ? 0.01 : 1);
  useEffect(() => {
    if (born) grow.value = withTiming(1, { duration: 550, easing: Easing.out(Easing.back(1.4)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // In pieces or in one piece: decided on the UI thread, inside the style below (no extra
  // per-frame work for the usual image, all in front of you), React only hears when it changes.
  const [split, setSplit] = useState(false);
  const splitSV = useSharedValue(false);
  /** The pieces are on screen (React has mounted them): only then does the whole image hide. */
  const piecesShown = useSharedValue(false);
  useEffect(() => {
    piecesShown.value = split;
  }, [split, piecesShown]);

  const style = useAnimatedStyle(() => {
    const d = dragged.value;
    const it = d && d.id === item.id ? d : item;
    const c = cam.value;
    if (splitSV.value) {
      // Drawn in pieces: back to one piece once well in front of you (or out of view).
      if (!posterNeedsPieces(v, c, room, it, SPLIT_OUT)) {
        splitSV.value = false;
        scheduleOnRN(setSplit, false);
      }
      // Until the pieces are there, keep the last frame of the whole image (no blink).
      return piecesShown.value ? { opacity: 0 } : {};
    }
    const q = posterQuad(v, c, room, it, grow.value);
    if (!q) {
      // A corner behind you: if the rest shows, draw it in pieces.
      if (posterNeedsPieces(v, c, room, it, SPLIT_IN)) {
        splitSV.value = true;
        scheduleOnRN(setSplit, true);
        return {};
      }
      return { opacity: 0 };
    }
    const m = quadMatrix(q, POSTER_W, h);
    if (!m) return { opacity: 0 };
    // RN takes a 4x4 matrix as `matrix`; react-native-web only understands it as `matrix3d`.
    return {
      opacity: 1,
      transform: [(IS_WEB ? { matrix3d: m } : { matrix: m }) as unknown as { matrix: number[] }],
    };
  }, [item, room, v, h]);

  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[styles.poster, { width: POSTER_W, height: h }, style]}
      >
        <PosterContent item={item} selected={selected} />
      </Animated.View>
      {split &&
        Array.from({ length: TILES * TILES }, (_, k) => (
          <PosterTile
            key={k}
            col={k % TILES}
            row={Math.floor(k / TILES)}
            item={item}
            room={room}
            v={v}
            cam={cam}
            dragged={dragged}
            grow={grow}
            h={h}
            selected={selected}
          />
        ))}
    </>
  );
});

/** One piece of an image drawn in pieces: the whole image, clipped to its piece, warped there. */
const PosterTile = memo(function PosterTile({
  col,
  row,
  item,
  room,
  v,
  cam,
  dragged,
  grow,
  h,
  selected,
}: {
  col: number;
  row: number;
  item: Item;
  room: Brain;
  v: ViewParams;
  cam: SharedValue<Camera>;
  dragged: SharedValue<Item | null>;
  grow: SharedValue<number>;
  h: number;
  selected: boolean;
}) {
  const tw = POSTER_W / TILES;
  const th = h / TILES;
  // Each piece overlaps its neighbours by a pixel so no seam shows between them.
  const pw = tw + 1;
  const ph = th + 1;
  const style = useAnimatedStyle(() => {
    const d = dragged.value;
    const it = d && d.id === item.id ? d : item;
    const x0 = (col * tw) / POSTER_W;
    const y0 = (row * th) / h;
    const q = tileQuad(v, cam.value, room, it, grow.value, x0, y0, x0 + pw / POSTER_W, y0 + ph / h);
    if (!q) return { opacity: 0 };
    const m = quadMatrix(q, pw, ph);
    if (!m) return { opacity: 0 };
    return {
      opacity: 1,
      transform: [(IS_WEB ? { matrix3d: m } : { matrix: m }) as unknown as { matrix: number[] }],
    };
  }, [item, room, v, h]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.poster, { width: pw, height: ph, overflow: 'hidden' }, style]}
    >
      <View
        style={{
          position: 'absolute',
          left: -col * tw,
          top: -row * th,
          width: POSTER_W,
          height: h,
        }}
      >
        <PosterContent item={item} selected={selected} />
      </View>
    </Animated.View>
  );
});

/** What a gesture can `block` (the type is not exported by Gesture Handler). */
type GestureBlock = NonNullable<NonNullable<Parameters<typeof usePanGesture>[0]>['block']>;

/** The 8 resize handles of the selected image: corners = size, sides = crop. */
type HandleKind = 'tl' | 'tr' | 'br' | 'bl' | Side;
const HANDLE_KINDS: HandleKind[] = ['tl', 'tr', 'br', 'bl', 't', 'r', 'b', 'l'];
/** Touch area of a resize handle (the visible part is smaller). */
const GRIP = 40;

/** Where a handle is on screen, from the image's quad (TL, TR, BR, BL), and its edge's angle. */
function gripAt(q: { x: number; y: number }[], kind: HandleKind) {
  'worklet';
  const corner = { tl: 0, tr: 1, br: 2, bl: 3 } as Record<string, number>;
  if (kind in corner) return { x: q[corner[kind]].x, y: q[corner[kind]].y, a: 0 };
  const [i, j] = kind === 't' ? [0, 1] : kind === 'r' ? [1, 2] : kind === 'b' ? [2, 3] : [3, 0];
  return {
    x: (q[i].x + q[j].x) / 2,
    y: (q[i].y + q[j].y) / 2,
    a: Math.atan2(q[j].y - q[i].y, q[j].x - q[i].x),
  };
}

const ResizeHandle = memo(function ResizeHandle({
  kind,
  enabled,
  selectedNow,
  vSV,
  cam,
  brainSV,
  dragged,
  owner,
  block,
  onDrop,
  onTick,
}: {
  kind: HandleKind;
  enabled: boolean;
  selectedNow: () => Item | null;
  vSV: SharedValue<ViewParams>;
  cam: SharedValue<Camera>;
  brainSV: SharedValue<Brain>;
  dragged: SharedValue<Item | null>;
  owner: SharedValue<'carry' | 'other'>;
  /** The room's gestures (and the pages') that wait while a handle is held. */
  block: GestureBlock;
  onDrop: (it: Item) => void;
  onTick: (kind: 'light' | 'select') => void;
}) {
  const side = kind.length === 1;
  const grab = useSharedValue<{ item: Item; u: number; v: number; fx: number; fy: number } | null>(
    null
  );
  const style = useAnimatedStyle(() => {
    const it = selectedNow();
    const q = it ? posterQuad(vSV.value, cam.value, brainSV.value, it) : null;
    // Side handles only when the image is big enough on screen to tell them apart.
    const wide = q ? Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) : 0;
    const tall = q ? Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y) : 0;
    if (!q || (side && Math.min(wide, tall) < 90))
      return {
        opacity: 0,
        transform: [{ translateX: -9999 }, { translateY: 0 }, { rotate: '0rad' }],
      };
    const g = gripAt(q, kind);
    return {
      opacity: 1,
      transform: [
        { translateX: g.x - GRIP / 2 },
        { translateY: g.y - GRIP / 2 },
        { rotate: `${g.a}rad` },
      ],
    };
  });
  const gesture = usePanGesture({
    enabled,
    minDistance: 0,
    block,
    onBegin: () => {
      const it = selectedNow();
      const q = it ? posterQuad(vSV.value, cam.value, brainSV.value, it) : null;
      if (!it || !q) return;
      const g = gripAt(q, kind);
      const w = screenToWall(brainSV.value, vSV.value, cam.value, g.x, g.y);
      if (!w || w.wall !== it.wall) return;
      grab.value = { item: it, u: w.u, v: w.v, fx: g.x, fy: g.y };
      scheduleOnRN(onTick, 'select');
    },
    onUpdate: (e) => {
      const g = grab.value;
      if (!g) return;
      const w = screenToWall(
        brainSV.value,
        vSV.value,
        cam.value,
        g.fx + e.translationX,
        g.fy + e.translationY
      );
      // The finger went past the image's face: wait for it to come back.
      if (!w || w.wall !== g.item.wall) return;
      const start = { u: g.u, v: g.v };
      const now = { u: w.u, v: w.v };
      owner.value = 'other';
      dragged.value = side
        ? cropItem(brainSV.value, g.item, kind as Side, sideDepth(g.item, kind as Side, start, now))
        : scaleItem(brainSV.value, g.item, start, now);
    },
    onFinalize: () => {
      if (!grab.value) return;
      grab.value = null;
      const dropped = dragged.value;
      if (dropped) {
        scheduleOnRN(onDrop, dropped);
        scheduleOnRN(onTick, 'light');
      }
    },
  });
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[styles.grip, style]}
        accessibilityLabel={side ? 'Recadrer l’image' : 'Changer la taille de l’image'}
        accessibilityRole="adjustable"
      >
        <View style={side ? styles.gripSide : styles.gripCorner} />
      </Animated.View>
    </GestureDetector>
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
  onDoubleTap,
  camera,
}: Props) {
  const { gesture: pager } = useContext(PagerContext);
  const ownCamera = useCamera();
  const cam = camera ?? ownCamera;
  const v = useMemo(() => viewParams(width, height), [width, height]);
  const feed = mode === 'feed';
  const edit = mode === 'edit';

  // What the gestures need to know, mirrored on the UI thread.
  const brainSV = useSharedValue(brain);
  const vSV = useSharedValue(v);
  const selSV = useSharedValue<string | null>(selectedId ?? null);
  /** While an image is carried, its live position (saved on release). */
  const dragged = useSharedValue<Item | null>(null);
  /**
   * Who last wrote `dragged`. A touch on a handle (resize, rotate) also starts the room's own
   * drag underneath, which is then cancelled: it must not wipe what the handle did.
   */
  const dragOwner = useSharedValue<'carry' | 'other'>('other');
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
    if (spawn && live)
      spawnT.value = withTiming(0, { duration: 1700, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  }, [spawn, live, spawnT]);

  // ---------- Tilt (parallax): sensor only while on screen, off with "reduce motion" ----------
  const tilt = useTilt();
  const reduceMotion = useReducedMotion();

  // ---------- The camera actually drawn ----------
  /** Computed right now (gestures need it before the next frame's derived values). */
  const currentCamera = () => {
    'worklet';
    const s = spawnT.value;
    return cameraFor(
      {
        yaw: cam.yaw.value + SPAWN.yaw * s,
        pitch: cam.pitch.value + SPAWN.pitch * s,
        dolly: cam.dolly.value + SPAWN.dolly * s,
      },
      { x: tilt.x.value, y: tilt.y.value },
      brainSV.value
    );
  };
  // Written out here, not through currentCamera(): Reanimated only watches the shared values a
  // derived value references itself, not those hidden inside a function it calls.
  const drawn = useDerivedValue(() => {
    const s = spawnT.value;
    return cameraFor(
      {
        yaw: cam.yaw.value + SPAWN.yaw * s,
        pitch: cam.pitch.value + SPAWN.pitch * s,
        dolly: cam.dolly.value + SPAWN.dolly * s,
      },
      { x: tilt.x.value, y: tilt.y.value },
      brainSV.value
    );
  });

  // ---------- Callbacks back to React (only on discrete events, never per frame) ----------
  const press = useEvent(onPress);
  const doublePress = useEvent(onDoubleTap);
  const select = useEvent(onSelect);
  const moveItem = useEvent(onMoveItem);
  const haptic = useCallback((kind: 'light' | 'select') => tap(kind), []);

  /** Front-most image under the finger (the last stuck one wins). */
  const pickAt = (x: number, y: number) => {
    'worklet';
    const b = brainSV.value;
    const c = currentCamera();
    const vv = vSV.value;
    const dr = dragged.value;
    for (let i = b.items.length - 1; i >= 0; i--) {
      const it = dr && dr.id === b.items[i].id ? dr : b.items[i];
      const q = posterQuad(vv, c, b, it);
      if (q && inQuad(q, x, y)) return it;
    }
    return null;
  };

  // ---------- Carrying the selected image ----------
  /** The image being carried, and the offset between the finger's point on the wall and its center. */
  const carried = useSharedValue<{ item: Item; du: number; dv: number } | null>(null);
  const fingerX = useSharedValue(0);
  const fingerY = useSharedValue(0);

  /** Puts the carried image under the finger, for the camera as it is right now. */
  const carry = () => {
    'worklet';
    const c = carried.value;
    if (!c) return;
    const b = brainSV.value;
    const hit = screenToWall(b, vSV.value, currentCamera(), fingerX.value, fingerY.value);
    if (!hit) return;
    // The grab offset only makes sense on the face it was taken on: on another face (wall →
    // floor…) the image centers under the finger.
    const same = hit.wall === c.item.wall;
    const free = clampOnWall(b, {
      ...c.item,
      wall: hit.wall,
      u: hit.u + (same ? c.du : 0),
      v: hit.v + (same ? c.dv : 0),
    });
    const next = snapToEdges(b, free);
    const prev = dragged.value ?? c.item;
    dragOwner.value = 'carry';
    // A little tick at each corner crossed, and when the magnet pulls it against a side.
    const stuck = (it: Item) => it.u !== free.u || it.v !== free.v;
    if (next.wall !== prev.wall || (next !== free && prev.wall === next.wall && !stuck(prev)))
      scheduleOnRN(haptic, 'select');
    dragged.value = next;
  };

  // Near a side while carrying, the camera turns gently towards it (time-based: same at 60/120 Hz).
  /** How long (ms) the carrying finger has been near a side. */
  const edgeDwell = useSharedValue(0);
  const edgeTurn = useFrameCallback((f) => {
    if (!carried.value) {
      edgeDwell.value = 0;
      return;
    }
    const x = fingerX.value;
    const w = vSV.value.w;
    const edge =
      x < CARRY_EDGE ? -(1 - x / CARRY_EDGE) : x > w - CARRY_EDGE ? 1 - (w - x) / CARRY_EDGE : 0;
    const dt = f.timeSincePreviousFrame ?? 16;
    if (edge === 0) {
      edgeDwell.value = 0;
      return;
    }
    edgeDwell.value += dt;
    // Starts gently once the finger has waited there, then reaches full speed.
    const ramp = Math.min(1, Math.max(0, (edgeDwell.value - CARRY_WAIT) / 400));
    if (ramp === 0) return;
    cam.yaw.value += (CARRY_SPEED * edge * ramp * dt) / 1000;
    carry();
  }, false);
  useEffect(() => {
    edgeTurn.setActive(edit && live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, live]);

  // ---------- Two fingers on the selected image: twist to tilt it, pinch to resize it ----------
  /** The image being twisted (its state when the two fingers landed) and the gesture so far. */
  const twist = useSharedValue<{ item: Item; scale: number; rot: number; snapped: boolean } | null>(
    null
  );
  /** Pinch and rotation each begin / finalize: the twist ends when both are done. */
  const twoFingers = useSharedValue(0);

  /** Starts a twist if both fingers are on the selected image. True when twisting. */
  const startTwist = (x: number, y: number) => {
    'worklet';
    if (twist.value) return true;
    const sel = selSV.value;
    if (!edit || !sel) return false;
    const hit = pickAt(x, y);
    if (!hit || hit.id !== sel) return false;
    // A one-finger carry hands over to the twist, from where the image was before it: the
    // first finger may have nudged it before the second one landed.
    const base = carried.value?.item ?? dragged.value ?? hit;
    carried.value = null;
    twist.value = { item: base, scale: 1, rot: 0, snapped: true };
    scheduleOnRN(haptic, 'select');
    return true;
  };
  const applyTwist = () => {
    'worklet';
    const tw = twist.value;
    if (!tw) return;
    let angle = (tw.item.angle ?? 0) + tw.rot;
    // Snaps to straight (0°, ±90°, 180°) within ~4°, with a tick when it lands.
    const straight = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    const snap = Math.abs(angle - straight) < 0.07;
    if (snap) angle = straight;
    if (snap && !tw.snapped) scheduleOnRN(haptic, 'select');
    if (snap !== tw.snapped) twist.value = { ...tw, snapped: snap };
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    dragOwner.value = 'other';
    dragged.value = clampOnWall(brainSV.value, {
      ...tw.item,
      size: tw.item.size * tw.scale,
      angle: Math.abs(angle) < 1e-6 ? 0 : angle,
    });
  };
  const endTwoFingers = () => {
    'worklet';
    twoFingers.value = Math.max(0, twoFingers.value - 1);
    if (twoFingers.value > 0 || !twist.value) return;
    twist.value = null;
    const dropped = dragged.value;
    if (dropped) {
      // Keep showing it there until the store has it (cleared when `brain` changes).
      scheduleOnRN(moveItem, dropped);
      scheduleOnRN(haptic, 'light');
    }
  };

  // ---------- Gestures (all callbacks run on the UI thread) ----------
  const pitchAcc = useSharedValue(0);
  const dollyStart = useSharedValue(0);
  const pinching = useSharedValue(false);
  // Where and when the finger went down (to tell a page swipe from the edge apart).
  const { width: screenW } = useWindowDimensions();
  const screenWSV = useSharedValue(screenW);
  useEffect(() => {
    screenWSV.value = screenW;
  }, [screenW, screenWSV]);
  const down = useSharedValue({ x: 0, y: 0, ax: 0, t: 0 });
  // Only where there are pages to swipe to (not in the full-screen visit, a modal).
  const edgeSwipes = !!pager && mode !== 'view';

  const pan = usePanGesture({
    // The page swipe waits for this drag to fail: in a room, a drag is always for the room.
    block: pager,
    // We decide ourselves when the drag is for the room (onTouchesMove): in the feed only a
    // sideways drag is (up/down scrolls the feed), and a fast swipe from a screen edge is for the
    // pages. Failing lets the gestures waiting for this one (pages, feed list) take over.
    manualActivation: true,
    onTouchesDown: (e) => {
      if (e.numberOfTouches !== 1) return;
      const t = e.changedTouches[0];
      down.value = { x: t.x, y: t.y, ax: t.absoluteX, t: Date.now() };
    },
    onTouchesMove: (e) => {
      if (e.state !== State.BEGAN) return; // already decided
      if (e.numberOfTouches > 1) {
        GestureStateManager.activate(e.handlerTag); // two fingers: the room (pinch to walk)
        return;
      }
      const t = e.allTouches[0];
      const d = down.value;
      const adx = Math.abs(t.x - d.x);
      const ady = Math.abs(t.y - d.y);
      if (feed) {
        if (ady > 12 && ady >= adx) {
          GestureStateManager.fail(e.handlerTag); // scrolling the feed
          return;
        }
        if (adx < 6) return;
      } else if (adx + ady < 2) return;
      const w = screenWSV.value;
      const fromEdge = edgeSwipes && !carried.value && (d.ax < PAGE_EDGE || d.ax > w - PAGE_EDGE);
      if (fromEdge) {
        if (adx + ady < EDGE_DECIDE) return; // wait a little to see how it moves
        const speed = adx / Math.max(1, Date.now() - d.t);
        if (adx > ady && speed > EDGE_SPEED) {
          GestureStateManager.fail(e.handlerTag); // a quick swipe from the edge: next page
          return;
        }
      }
      GestureStateManager.activate(e.handlerTag);
    },
    onBegin: (e) => {
      // Touching the room stops a spin right away, like catching a list.
      cancelAnimation(cam.yaw);
      fingerX.value = e.x;
      fingerY.value = e.y;
      carried.value = null;
      // Carry the selected image only if the finger starts on it.
      const sel = selSV.value;
      if (edit && sel) {
        const hit = pickAt(e.x, e.y);
        if (hit && hit.id === sel) {
          const w = screenToWall(brainSV.value, vSV.value, currentCamera(), e.x, e.y);
          if (w)
            carried.value = {
              item: hit,
              du: w.wall === hit.wall ? hit.u - w.u : 0,
              dv: hit.v - w.v,
            };
        }
      }
    },
    onActivate: () => {
      cancelAnimation(cam.pitch);
      pitchAcc.value = cam.pitch.value;
      if (carried.value) scheduleOnRN(haptic, 'select');
    },
    onUpdate: (e) => {
      fingerX.value = e.x;
      fingerY.value = e.y;
      if (carried.value) {
        carry();
        return;
      }
      if (twist.value) return; // two fingers on the image: the twist drives it
      if (pinching.value || e.numberOfPointers > 1) return; // two fingers = walking
      // Content follows the finger, 1:1, no smoothing: zero lag.
      const f = vSV.value.f;
      cam.yaw.value -= e.changeX / f;
      if (!feed) {
        pitchAcc.value += e.changeY / f;
        cam.pitch.value = rubberBand(pitchAcc.value, PITCH_MIN, PITCH_MAX, 0.18);
      }
    },
    onDeactivate: (e) => {
      if (carried.value || twist.value) return; // dropped in onFinalize / endTwoFingers
      const p = cam.pitch.value;
      if (p > PITCH_MAX || p < PITCH_MIN)
        cam.pitch.value = withSpring(clamp(p, PITCH_MIN, PITCH_MAX), SETTLE);
      // Fling: keep spinning with the finger's real speed, then slow down.
      if (!e.canceled && Math.abs(e.velocityX) > 250)
        cam.yaw.value = withDecay({
          velocity: -e.velocityX / vSV.value.f,
          deceleration: DECELERATION,
        });
    },
    onFinalize: (e) => {
      if (!carried.value) return;
      carried.value = null;
      const dropped = dragged.value;
      if (e.canceled || !dropped) {
        if (dragOwner.value === 'carry') dragged.value = null;
      } else {
        // Keep showing it there until the store has it (cleared when `brain` changes).
        scheduleOnRN(moveItem, dropped);
        scheduleOnRN(haptic, 'light');
      }
    },
  });

  // Pinch to walk forward / back (never through the walls; a little give at the limits).
  const pinch = usePinchGesture({
    enabled: !feed,
    block: pager,
    onBegin: () => {
      twoFingers.value += 1;
    },
    onActivate: (e) => {
      if (startTwist(e.focalX, e.focalY)) return;
      cancelAnimation(cam.dolly);
      const lim = walkLimit(brainSV.value);
      dollyStart.value = clamp(cam.dolly.value, -lim, lim);
      pinching.value = true;
    },
    onUpdate: (e) => {
      const tw = twist.value;
      if (tw) {
        twist.value = { ...tw, scale: e.scale };
        applyTwist();
        return;
      }
      if (!pinching.value) return;
      const lim = walkLimit(brainSV.value);
      cam.dolly.value = rubberBand(
        dollyStart.value + Math.log(Math.max(e.scale, 0.01)) * PINCH_WALK,
        -lim,
        lim,
        0.5
      );
    },
    onFinalize: () => {
      endTwoFingers();
      if (!pinching.value) return;
      pinching.value = false;
      const lim = walkLimit(brainSV.value);
      const d = cam.dolly.value;
      if (d > lim || d < -lim) cam.dolly.value = withSpring(clamp(d, -lim, lim), SETTLE);
    },
  });

  const rotation = useRotationGesture({
    enabled: edit,
    block: pager,
    onBegin: () => {
      twoFingers.value += 1;
    },
    onActivate: (e) => {
      startTwist(e.anchorX, e.anchorY);
    },
    onUpdate: (e) => {
      const tw = twist.value;
      if (!tw) return;
      twist.value = { ...tw, rot: e.rotation };
      applyTwist();
    },
    onFinalize: endTwoFingers,
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDistance: 20,
    enabled: feed && !!onDoubleTap,
    onActivate: (e) => {
      scheduleOnRN(doublePress, e.x, e.y);
    },
  });

  const tapGesture = useTapGesture({
    maxDistance: 10,
    requireToFail: feed && onDoubleTap ? doubleTap : undefined,
    onActivate: (e) => {
      if (feed) scheduleOnRN(press);
      else if (edit) {
        const hit = pickAt(e.x, e.y);
        if (hit) scheduleOnRN(haptic, 'select');
        scheduleOnRN(select, hit ? hit.id : null);
      }
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, rotation, tapGesture, doubleTap);

  // ---------- Rotate handle on the selected image (Canva-style) ----------
  /** The selected image as drawn right now (a carried / twisted copy wins). */
  const selectedNow = () => {
    'worklet';
    const sel = selSV.value;
    if (!edit || !sel) return null;
    const d = dragged.value;
    if (d && d.id === sel) return d;
    const items = brainSV.value.items;
    for (let i = 0; i < items.length; i++) if (items[i].id === sel) return items[i];
    return null;
  };
  /** Where the handle sits: a little above the middle of the image's top side, on screen. */
  const handleAt = (q: { x: number; y: number }[]) => {
    'worklet';
    const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
    const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    const tx = (q[0].x + q[1].x) / 2;
    const ty = (q[0].y + q[1].y) / 2;
    const len = Math.max(1, Math.hypot(tx - cx, ty - cy));
    return {
      cx,
      cy,
      x: tx + ((tx - cx) / len) * HANDLE_GAP,
      y: ty + ((ty - cy) / len) * HANDLE_GAP,
    };
  };
  const handleStyle = useAnimatedStyle(() => {
    const it = selectedNow();
    const q = it ? posterQuad(vSV.value, drawn.value, brainSV.value, it) : null;
    if (!q) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    const h = handleAt(q);
    return {
      opacity: 1,
      transform: [{ translateX: h.x - HANDLE / 2 }, { translateY: h.y - HANDLE / 2 }],
    };
  });
  const turn = useSharedValue<{
    item: Item;
    cx: number;
    cy: number;
    a0: number;
    fx: number;
    fy: number;
    snapped: boolean;
  } | null>(null);
  const handlePan = usePanGesture({
    enabled: edit,
    minDistance: 0,
    // The room's own gestures (look, walk, select) wait: this touch is for the handle.
    block: pager ? [pan, pinch, rotation, tapGesture, pager] : [pan, pinch, rotation, tapGesture],
    onBegin: () => {
      const it = selectedNow();
      const q = it ? posterQuad(vSV.value, drawn.value, brainSV.value, it) : null;
      if (!it || !q) return;
      const h = handleAt(q);
      turn.value = {
        item: it,
        cx: h.cx,
        cy: h.cy,
        a0: Math.atan2(h.y - h.cy, h.x - h.cx),
        fx: h.x,
        fy: h.y,
        snapped: true,
      };
      scheduleOnRN(haptic, 'select');
    },
    onUpdate: (e) => {
      const t = turn.value;
      if (!t) return;
      // The finger's angle around the image center, on screen (clockwise = clockwise on the face).
      const a = Math.atan2(t.fy + e.translationY - t.cy, t.fx + e.translationX - t.cx);
      let angle = (t.item.angle ?? 0) + a - t.a0;
      angle = Math.atan2(Math.sin(angle), Math.cos(angle));
      // Sticks to straight (0°, ±90°, 180°) within ~4°, with a tick when it lands.
      const straight = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
      const snap = Math.abs(angle - straight) < 0.07;
      if (snap) angle = straight;
      if (snap && !t.snapped) scheduleOnRN(haptic, 'select');
      if (snap !== t.snapped) turn.value = { ...t, snapped: snap };
      dragOwner.value = 'other';
      dragged.value = clampOnWall(brainSV.value, {
        ...t.item,
        angle: Math.abs(angle) < 1e-6 ? 0 : angle,
      });
    },
    onFinalize: () => {
      if (!turn.value) return;
      turn.value = null;
      const dropped = dragged.value;
      if (dropped) {
        // Keep showing it there until the store has it (cleared when `brain` changes).
        scheduleOnRN(moveItem, dropped);
        scheduleOnRN(haptic, 'light');
      }
    },
  });

  /** While a handle is held, the room's gestures (and the pages) wait. */
  const handleBlock = useMemo(
    () => (pager ? [pan, pinch, rotation, tapGesture, pager] : [pan, pinch, rotation, tapGesture]),
    [pager, pan, pinch, rotation, tapGesture]
  );

  // ---------- Drawing ----------
  // Only the room size matters to place an image: keep the posters' input small and stable.
  const room = useMemo<Brain>(() => ({ size: brain.size, items: [] }), [brain.size]);
  // Images added while this view is open pop in with a bounce.
  const initialIds = useRef<Set<string> | null>(null);
  if (!initialIds.current) initialIds.current = new Set(brain.items.map((i) => i.id));
  const born = useMemo(
    () => new Set(brain.items.filter((i) => !initialIds.current!.has(i.id)).map((i) => i.id)),
    [brain.items]
  );

  // Fetch every image of the room as soon as it opens, not when you turn to face it.
  const uris = brain.items.map(wallSource).join('\n');
  useEffect(() => {
    if (uris) prefetchImages(uris.split('\n'));
  }, [uris]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }, style]}>
        {live && !reduceMotion && <TiltDriver tilt={tilt} />}
        <RoomBackdrop v={v} cam={drawn} brain={brain} />
        {/* Drawn in the order the images were stuck: the latest one is on top. From inside a box no
            wall can hide another, so this order is always right (no depth sorting needed). */}
        {brain.items.map((it) => (
          <Poster
            key={it.id}
            item={it}
            room={room}
            v={v}
            cam={drawn}
            dragged={dragged}
            selected={it.id === selectedId}
            born={born.has(it.id)}
          />
        ))}
        {/* Only while an image is selected: no per-frame work for them otherwise. */}
        {edit &&
          !!selectedId &&
          HANDLE_KINDS.map((k) => (
            <ResizeHandle
              key={k}
              kind={k}
              enabled={edit}
              selectedNow={selectedNow}
              vSV={vSV}
              cam={drawn}
              brainSV={brainSV}
              dragged={dragged}
              owner={dragOwner}
              block={handleBlock}
              onDrop={moveItem}
              onTick={haptic}
            />
          ))}
        {edit && (
          <GestureDetector gesture={handlePan}>
            <Animated.View
              style={[styles.handle, handleStyle]}
              accessibilityLabel="Tourner l’image"
              accessibilityRole="adjustable"
            >
              <Ionicons name="sync" size={17} color="#111111" />
            </Animated.View>
          </GestureDetector>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: 0, top: 0, transformOrigin: [0, 0, 0] },
  grip: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: GRIP,
    height: GRIP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gripCorner: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(17,17,17,0.35)',
  },
  gripSide: {
    width: 22,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(17,17,17,0.35)',
  },
  handle: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: HANDLE,
    height: HANDLE,
    borderRadius: HANDLE / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#5B7CFF',
  },
});
