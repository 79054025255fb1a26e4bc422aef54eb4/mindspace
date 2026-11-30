import { useMemo } from 'react';
import { SharedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { HOME_POSE } from './scene';

/**
 * The camera lives in shared values, on the UI thread: gestures write them,
 * posters and walls read them, and React never re-renders while you look around.
 * Parents can read them (`cam.yaw.value`) or animate them (recenter, walk buttons).
 */
export type CameraValues = {
  yaw: SharedValue<number>;
  pitch: SharedValue<number>;
  dolly: SharedValue<number>;
};

/** Soft but quick, no wobble: used for every "go back to a nice place" motion. */
export const SETTLE = { damping: 22, stiffness: 190, mass: 1 } as const;

export function useCamera(): CameraValues {
  const yaw = useSharedValue(HOME_POSE.yaw);
  const pitch = useSharedValue(HOME_POSE.pitch);
  const dolly = useSharedValue(HOME_POSE.dolly);
  return useMemo(() => ({ yaw, pitch, dolly }), [yaw, pitch, dolly]);
}

/** Jump straight back to the arrival pose (no animation, e.g. before a spawn). */
export function resetCamera(cam: CameraValues) {
  cam.yaw.value = HOME_POSE.yaw;
  cam.pitch.value = HOME_POSE.pitch;
  cam.dolly.value = HOME_POSE.dolly;
}

/** Glide back to facing the front wall, from wherever you are (keeps the number of full turns). */
export function recenterCamera(cam: CameraValues) {
  const turn = 2 * Math.PI;
  cam.yaw.value = withSpring(Math.round(cam.yaw.value / turn) * turn, SETTLE);
  cam.pitch.value = withSpring(HOME_POSE.pitch, SETTLE);
  cam.dolly.value = withSpring(HOME_POSE.dolly, SETTLE);
}
