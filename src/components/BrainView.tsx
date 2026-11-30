import { DeviceMotion } from 'expo-sensors';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, PanResponder, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import {
  Camera,
  CameraTarget,
  cameraFor,
  clamp,
  project,
  pxPerMeter,
  roomPolygons,
  shade,
  viewParams,
  ZOOM_MAX,
  ZOOM_MIN,
} from '../scene';
import { PagerContext } from '../store';
import { Brain, formatRatio, Item } from '../types';
import { CutPreview } from './ImageEditor';

/**
 * - feed: horizontal drag pans the camera, tap = onPress, vertical drag scrolls the feed.
 * - view: drag pans, pinch zooms.
 * - edit: same, plus tap selects an image and dragging a selected image moves it.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

type Props = {
  brain: Brain;
  width: number;
  height: number;
  mode: BrainViewMode;
  style?: ViewStyle;
  /** When false the view is static: no tilt, no animation loop (off-screen posts). */
  live?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMoveItem?: (item: Item) => void;
  onPress?: () => void;
  /** Lets a parent drive the camera (e.g. +/− buttons). */
  camRef?: React.RefObject<CameraTarget>;
};

export function BrainView({
  brain,
  width,
  height,
  mode,
  style,
  live = true,
  selectedId,
  onSelect,
  onMoveItem,
  onPress,
  camRef,
}: Props) {
  const { setSwipeEnabled } = useContext(PagerContext);
  const ownTarget = useRef<CameraTarget>({ pan: 0, zoom: 1 });
  const target = camRef ?? ownTarget;
  const tilt = useRef({ x: 0, y: 0 });
  const v = useMemo(() => viewParams(brain, width, height), [brain.size, width, height]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cam, setCam] = useState<Camera>(() => cameraFor(v, target.current!, tilt.current));

  // Ease the camera towards where gestures and tilt want it.
  const camLive = useRef(cam);
  camLive.current = cam;
  useEffect(() => {
    if (!live) {
      setCam(cameraFor(v, target.current!, { x: 0, y: 0 }));
      return;
    }
    let id: number;
    const tick = () => {
      const want = cameraFor(v, target.current!, tilt.current);
      const c = camLive.current;
      const n = { x: c.x + (want.x - c.x) * 0.16, y: c.y + (want.y - c.y) * 0.16, z: c.z + (want.z - c.z) * 0.16 };
      if (Math.abs(n.x - c.x) + Math.abs(n.y - c.y) + Math.abs(n.z - c.z) > 0.0004) setCam(n);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [live, v, target]);

  // Tilt the phone = the camera slides a little, like the old iPhone parallax wallpaper.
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
            x: clamp(rotation.gamma, -0.6, 0.6) * 0.9,
            y: clamp(rotation.beta - base, -0.4, 0.4) * 0.5,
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

  // While dragging an image we render a local copy and only save on release.
  const [dragPos, setDragPos] = useState<{ id: string; pos: [number, number, number] } | null>(null);
  const items = useMemo(
    () =>
      brain.items
        .map((i) => (dragPos && i.id === dragPos.id ? { ...i, pos: dragPos.pos } : i))
        .sort((a, b) => a.pos[2] - b.pos[2]), // far first, near last (painter's order)
    [brain.items, dragPos],
  );

  /** Screen rectangle of each image for the current camera. */
  const rects = useMemo(
    () =>
      items.map((it) => {
        const p = project(v, cam, it.pos[0], it.pos[1], it.pos[2]);
        if (!p) return null;
        const h = it.size * p.k;
        const w = h * formatRatio[it.format];
        return { id: it.id, left: p.x - w / 2, top: p.y - h / 2, w, h };
      }),
    [items, v, cam],
  );

  const live2 = useRef({ brain, mode, selectedId, onSelect, onMoveItem, onPress, dragPos, rects, cam, v });
  live2.current = { brain, mode, selectedId, onSelect, onMoveItem, onPress, dragPos, rects, cam, v };
  const start = useRef({ pan: 0, zoom: 1, dist: 0, moved: false, item: null as Item | null, cam });

  const pick = (x: number, y: number): string | null => {
    const rs = live2.current.rects;
    for (let i = rs.length - 1; i >= 0; i--) {
      const r = rs[i];
      if (r && x >= r.left && x <= r.left + r.w && y >= r.top && y <= r.top + r.h) return r.id;
    }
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
          const { brain: b, selectedId: sel, mode: m, cam: c } = live2.current;
          start.current = {
            pan: target.current!.pan,
            zoom: target.current!.zoom,
            dist: touchDistance(e),
            moved: false,
            item: m === 'edit' && sel ? (b.items.find((i) => i.id === sel) ?? null) : null,
            cam: c,
          };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          if (Math.abs(g.dx) + Math.abs(g.dy) > 6) s.moved = true;
          const { mode: m, v: vv } = live2.current;
          const dist = touchDistance(e);
          if (dist > 0 && m !== 'feed') {
            if (s.dist === 0) s.dist = dist;
            target.current!.zoom = clamp(s.zoom * (s.dist / dist), ZOOM_MIN, ZOOM_MAX);
            return;
          }
          if (s.item) {
            const it = s.item;
            const k = pxPerMeter(vv, s.cam, it.pos[2]);
            const nx = clamp(it.pos[0] + g.dx / k, -vv.w / 2, vv.w / 2);
            const ny = clamp(it.pos[1] - g.dy / k, it.size / 2, vv.h + 0.5);
            setDragPos({ id: it.id, pos: [nx, ny, it.pos[2]] });
            return;
          }
          // Content follows the finger: move the camera the other way, measured at the back wall.
          target.current!.pan = s.pan - g.dx / pxPerMeter(vv, s.cam, -vv.d / 2);
        },
        onPanResponderRelease: (e) => {
          setSwipeEnabled(true);
          const s = start.current;
          const { mode: m, onPress: press, onSelect: select, onMoveItem: move, brain: b, dragPos: dp } = live2.current;
          if (s.item && dp) {
            const it = b.items.find((i) => i.id === dp.id);
            if (it) move?.({ ...it, pos: dp.pos });
            setDragPos(null);
            return;
          }
          if (s.moved) return;
          if (m === 'feed') press?.();
          else if (m === 'edit') select?.(pick(e.nativeEvent.locationX, e.nativeEvent.locationY));
        },
        onPanResponderTerminate: () => {
          setSwipeEnabled(true);
          setDragPos(null);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const poly = roomPolygons(v, cam);
  const c = brain.color;

  return (
    <View style={[{ width, height, overflow: 'hidden', backgroundColor: c }, style]} {...responder.panHandlers}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Polygon points={poly.ceiling} fill={shade(c, 0.97)} />
        <Polygon points={poly.floor} fill={shade(c, 0.88)} />
        <Polygon points={poly.left} fill={shade(c, 0.93)} />
        <Polygon points={poly.right} fill={shade(c, 0.93)} />
        <Polygon points={poly.back} fill={c} stroke={shade(c, 0.86)} strokeWidth={0.75} />
      </Svg>
      {items.map((it, i) => {
        const r = rects[i];
        if (!r) return null;
        return (
          <View key={it.id} pointerEvents="none" style={[styles.card, { left: r.left, top: r.top }]}>
            <CutPreview item={it} width={r.w} outline={it.id === selectedId} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute' },
});
