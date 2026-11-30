import { Canvas } from '@react-three/fiber';
import React, { useContext, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, PanResponder, StyleSheet, View, ViewStyle } from 'react-native';
import * as THREE from 'three';
import { PagerContext } from '../store';
import { BrainScene, CameraState, FOV, ThreeHandle } from '../three/BrainScene';
import { Brain, Item, roomDims } from '../types';

/**
 * - feed: horizontal drag turns the camera, tap = onPress, vertical drag scrolls the feed.
 * - view: drag turns, pinch zooms.
 * - edit: same, plus tap selects an image and dragging a selected image moves it.
 */
export type BrainViewMode = 'feed' | 'view' | 'edit';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const YAW = 0.6;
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
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMoveItem?: (item: Item) => void;
  onPress?: () => void;
  /** Lets a parent drive zoom (e.g. +/− buttons). */
  camRef?: React.RefObject<CameraState>;
};

export function BrainView({ brain, width, height, mode, style, selectedId, onSelect, onMoveItem, onPress, camRef }: Props) {
  const { setSwipeEnabled } = useContext(PagerContext);
  const ownCam = useRef<CameraState>({ yaw: 0, pitch: 0.12, zoom: 1 });
  const cam = camRef ?? ownCam;
  const handle = useRef<ThreeHandle | null>(null);

  // While dragging an image we render a local copy and only save on release.
  const [dragPos, setDragPos] = useState<{ id: string; pos: [number, number, number] } | null>(null);
  const shown = useMemo(
    () =>
      dragPos
        ? { ...brain, items: brain.items.map((i) => (i.id === dragPos.id ? { ...i, pos: dragPos.pos } : i)) }
        : brain,
    [brain, dragPos],
  );

  const live = useRef({ brain, mode, selectedId, onSelect, onMoveItem, onPress, width, height, dragPos });
  live.current = { brain, mode, selectedId, onSelect, onMoveItem, onPress, width, height, dragPos };

  const start = useRef({ yaw: 0, zoom: 1, dist: 0, moved: false, item: null as Item | null });

  const pick = (x: number, y: number): string | null => {
    const h = handle.current;
    const { width: w, height: hh } = live.current;
    if (!h) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / hh) * 2 + 1), h.camera);
    const hit = ray.intersectObjects(h.scene.children, true).find((i) => i.object.userData?.itemId);
    return hit ? (hit.object.userData.itemId as string) : null;
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Capture so the GL view underneath never steals the touch.
        onStartShouldSetPanResponderCapture: () => true,
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => live.current.mode === 'feed',
        onPanResponderGrant: (e) => {
          setSwipeEnabled(false);
          const { brain: b, selectedId: sel, mode: m } = live.current;
          start.current = {
            yaw: cam.current!.yaw,
            zoom: cam.current!.zoom,
            dist: touchDistance(e),
            moved: false,
            item: m === 'edit' && sel ? (b.items.find((i) => i.id === sel) ?? null) : null,
          };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          if (Math.abs(g.dx) + Math.abs(g.dy) > 6) s.moved = true;
          const { mode: m, height: hh, brain: b } = live.current;
          const dist = touchDistance(e);
          if (dist > 0 && m !== 'feed') {
            if (s.dist === 0) s.dist = dist;
            cam.current!.zoom = clamp(s.zoom * (s.dist / dist), 0.45, 1.3);
            return;
          }
          if (s.item) {
            // Move the selected image in the plane facing the camera.
            const h = handle.current;
            if (!h) return;
            const it = s.item;
            const itemPos = new THREE.Vector3(...it.pos);
            const d = h.camera.position.distanceTo(itemPos);
            const k = (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * d) / hh;
            const yaw = cam.current!.yaw;
            const { w, h: rh, d: rd } = roomDims[b.size];
            const nx = clamp(it.pos[0] + Math.cos(yaw) * g.dx * k, -w / 2, w / 2);
            const nz = clamp(it.pos[2] - Math.sin(yaw) * g.dx * k, -rd / 2 + 0.02, rd / 2);
            const ny = clamp(it.pos[1] - g.dy * k, it.size / 2, rh + 0.5);
            setDragPos({ id: it.id, pos: [nx, ny, nz] });
            return;
          }
          cam.current!.yaw = clamp(s.yaw - g.dx * 0.005, -YAW, YAW);
        },
        onPanResponderRelease: (e) => {
          setSwipeEnabled(true);
          const s = start.current;
          const { mode: m, onPress: press, onSelect: select, onMoveItem: move, brain: b, dragPos: dp } = live.current;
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

  return (
    <View style={[{ width, height, overflow: 'hidden' }, style]} {...responder.panHandlers}>
      <Canvas
        flat
        style={StyleSheet.absoluteFill}
        camera={{ fov: FOV, near: 0.05, far: 100, position: [0, 1.5, 7] }}
      >
        <BrainScene brain={shown} cam={cam} handle={handle} selectedId={selectedId} />
      </Canvas>
    </View>
  );
}
