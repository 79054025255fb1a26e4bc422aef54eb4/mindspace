import { useFrame, useLoader, useThree } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { colors } from '../theme';
import { Brain, formatRatio, Item, roomDims } from '../types';
import { cutGeometry } from './cut';

/** Camera state, mutated by gestures and read every frame (no React re-render needed). */
export type CameraState = { yaw: number; pitch: number; zoom: number };

export type ThreeHandle = { camera: THREE.Camera; scene: THREE.Scene };

export const FOV = 50;

/** Where the camera looks and how far it sits so the whole room fits the view (portrait or square). */
export function cameraFrame(brain: Brain, aspect: number) {
  const { w, h, d } = roomDims[brain.size];
  const target = new THREE.Vector3(0, h * 0.45, -d * 0.1);
  const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const fitWidth = w / 2 / (t * aspect);
  const fitHeight = h / 2 / t;
  const dist = Math.max(fitWidth, fitHeight) * 0.98;
  return { target, dist };
}

function shade(hex: string, k: number) {
  return new THREE.Color(hex).multiplyScalar(k);
}

function Room({ brain }: { brain: Brain }) {
  const { w, h, d } = roomDims[brain.size];
  const wall = useMemo(() => new THREE.Color(colors.room), []);
  const side = useMemo(() => shade(colors.room, 0.94), []);
  const floor = useMemo(() => shade(colors.room, 0.88), []);
  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color={floor} />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, h / 2, -d / 2]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color={wall} />
      </mesh>
      {/* Side walls: one-sided, so they disappear when the camera is outside them. */}
      <mesh position={[-w / 2, h / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[d, h]} />
        <meshBasicMaterial color={side} />
      </mesh>
      <mesh position={[w / 2, h / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[d, h]} />
        <meshBasicMaterial color={side} />
      </mesh>
    </group>
  );
}

function Picture({ item, selected }: { item: Item; selected: boolean }) {
  const texture = useLoader(THREE.TextureLoader, item.uri);
  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }, [texture]);
  const geo = useMemo(
    () => cutGeometry(item),
    // Only rebuild when the cut changes, not when the image moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.format, item.shape, item.scale, item.x, item.y, item.imgW, item.imgH],
  );
  return (
    <group position={item.pos} scale={item.size}>
      {selected && (
        <mesh geometry={geo} position={[0, 0, -0.004]} scale={1 + 0.05 / formatRatio[item.format]}>
          <meshBasicMaterial color="#111111" />
        </mesh>
      )}
      <mesh geometry={geo} userData={{ itemId: item.id }}>
        <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Placeholder while an image loads: the cut shape in a soft grey. */
function PictureLoading({ item }: { item: Item }) {
  const geo = useMemo(() => cutGeometry(item), [item]);
  return (
    <mesh geometry={geo} position={item.pos} scale={item.size}>
      <meshBasicMaterial color="#E3E3E0" />
    </mesh>
  );
}

function CameraRig({ brain, cam }: { brain: Brain; cam: React.RefObject<CameraState> }) {
  const size = useThree((st) => st.size);
  const aspect = size.width / Math.max(1, size.height);
  const { target, dist } = useMemo(() => cameraFrame(brain, aspect), [brain.size, aspect]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useMemo(() => ({ yaw: 0, pitch: 0.12, zoom: 1 }), []);
  useFrame(({ camera }) => {
    const t = cam.current!;
    // Ease towards the requested camera for a soft, Apple-like feel.
    cur.yaw += (t.yaw - cur.yaw) * 0.18;
    cur.pitch += (t.pitch - cur.pitch) * 0.18;
    cur.zoom += (t.zoom - cur.zoom) * 0.18;
    const r = dist * cur.zoom;
    camera.position.set(
      target.x + Math.sin(cur.yaw) * Math.cos(cur.pitch) * r,
      target.y + Math.sin(cur.pitch) * r,
      target.z + Math.cos(cur.yaw) * Math.cos(cur.pitch) * r,
    );
    camera.lookAt(target);
  });
  return null;
}

/** Hands the camera + scene to the outside so taps can be ray-cast against images. */
function Bridge({ handle }: { handle: React.RefObject<ThreeHandle | null> }) {
  const { camera, scene } = useThree();
  useEffect(() => {
    handle.current = { camera, scene };
  }, [camera, scene, handle]);
  return null;
}

export function BrainScene({
  brain,
  cam,
  handle,
  selectedId,
}: {
  brain: Brain;
  cam: React.RefObject<CameraState>;
  handle: React.RefObject<ThreeHandle | null>;
  selectedId?: string | null;
}) {
  return (
    <>
      <color attach="background" args={[shade(colors.room, 0.97)]} />
      <Room brain={brain} />
      {brain.items.map((it) => (
        <Suspense key={it.id} fallback={<PictureLoading item={it} />}>
          <Picture item={it} selected={it.id === selectedId} />
        </Suspense>
      ))}
      <CameraRig brain={brain} cam={cam} />
      <Bridge handle={handle} />
    </>
  );
}
