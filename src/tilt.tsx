import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import {
  SensorType,
  SharedValue,
  useAnimatedReaction,
  useAnimatedSensor,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/**
 * Tilt the phone = the camera shifts a little: you feel the depth of the room.
 *
 * Phone angles (W3C convention: `beta` front/back, 90° when upright; `gamma`
 * left/right, > 0 when the right edge goes down) go through:
 * 1. a One-Euro filter: very smooth when the phone barely moves (no hand
 *    tremor), very reactive when it really moves (no lag);
 * 2. a slow recentering: whatever way you hold the phone becomes "straight"
 *    after a few seconds, so the view never stays shifted;
 * 3. soft limits (tanh) instead of hard stops.
 *
 * On iOS/Android the angles come from the gravity vector, read and filtered on
 * the UI thread (Reanimated sensor): it keeps working when JS is busy, and the
 * gravity frame is the same on both platforms. On the web, `deviceorientation`.
 */

export type Tilt = {
  /** Sideways camera shift, meters. */
  x: SharedValue<number>;
  /** Vertical camera shift, meters. */
  y: SharedValue<number>;
};

// ---------- Tuning ----------
/** One-Euro: cutoff (Hz) when still, how fast it opens up with speed, derivative cutoff. */
const MIN_CUTOFF = 1.0;
const SPEED_GAIN = 3.0;
const D_CUTOFF = 1.0;
/** Seconds for the "straight" pose to catch up with how you hold the phone. */
const RECENTER_S = 3.5;
/** Angle range (rad) used before the soft limit, and meters of camera shift per radian. */
const RANGE_X = 0.6;
const GAIN_X = 1.1;
const RANGE_Y = 0.4;
const GAIN_Y = 0.6;
/** Below this (meters, well under a pixel) the camera is not touched: nothing to redraw. */
const EPSILON = 0.0005;

// ---------- Filter (pure, runs on the UI thread on iOS/Android) ----------
type TiltState = {
  ready: boolean;
  t: number;
  beta: number;
  dBeta: number;
  gamma: number;
  dGamma: number;
  baseBeta: number;
  baseGamma: number;
};

const newState = (): TiltState => ({
  ready: false,
  t: 0,
  beta: 0,
  dBeta: 0,
  gamma: 0,
  dGamma: 0,
  baseBeta: 0,
  baseGamma: 0,
});

function wrapAngle(a: number) {
  'worklet';
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

function alpha(cutoff: number, dt: number) {
  'worklet';
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

/** Feeds one sample (radians, milliseconds), returns the camera shift in meters. Mutates `s`. */
function tiltStep(s: TiltState, beta: number, gamma: number, now: number) {
  'worklet';
  if (!s.ready) {
    s.ready = true;
    s.t = now;
    s.beta = s.baseBeta = beta;
    s.gamma = s.baseGamma = gamma;
    s.dBeta = s.dGamma = 0;
    return { x: 0, y: 0 };
  }
  const dt = Math.min(0.1, Math.max(0.001, (now - s.t) / 1000));
  s.t = now;

  // One-Euro on each angle (beta can wrap around when the phone is upside down).
  const db = wrapAngle(beta - s.beta) / dt;
  s.dBeta += (db - s.dBeta) * alpha(D_CUTOFF, dt);
  s.beta = wrapAngle(
    s.beta + wrapAngle(beta - s.beta) * alpha(MIN_CUTOFF + SPEED_GAIN * Math.abs(s.dBeta), dt)
  );

  const dg = (gamma - s.gamma) / dt;
  s.dGamma += (dg - s.dGamma) * alpha(D_CUTOFF, dt);
  s.gamma += (gamma - s.gamma) * alpha(MIN_CUTOFF + SPEED_GAIN * Math.abs(s.dGamma), dt);

  // The resting pose slowly follows the phone.
  const k = 1 - Math.exp(-dt / RECENTER_S);
  s.baseBeta = wrapAngle(s.baseBeta + wrapAngle(s.beta - s.baseBeta) * k);
  s.baseGamma += (s.gamma - s.baseGamma) * k;

  const rx = s.gamma - s.baseGamma;
  const ry = wrapAngle(s.beta - s.baseBeta);
  return {
    x: RANGE_X * Math.tanh(rx / RANGE_X) * GAIN_X,
    y: RANGE_Y * Math.tanh(ry / RANGE_Y) * GAIN_Y,
  };
}

function write(tilt: Tilt, o: { x: number; y: number }) {
  'worklet';
  if (Math.abs(o.x - tilt.x.value) > EPSILON) tilt.x.value = o.x;
  if (Math.abs(o.y - tilt.y.value) > EPSILON) tilt.y.value = o.y;
}

// ---------- Hooks / drivers ----------
export function useTilt(): Tilt {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  return useMemo(() => ({ x, y }), [x, y]);
}

/** Native: gravity sensor → angles → filter, all on the UI thread. */
function NativeTiltDriver({ tilt }: { tilt: Tilt }) {
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 'auto' });
  const state = useSharedValue<TiltState>(newState());

  useAnimatedReaction(
    () => gravity.sensor.value,
    (g) => {
      const n = Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z);
      if (n < 1) return; // no reading yet
      // Gravity points down, in the phone's frame (x right, y up the screen, z out of it).
      const beta = Math.atan2(-g.y, -g.z);
      const gamma = Math.atan2(g.x, Math.sqrt(g.y * g.y + g.z * g.z));
      state.modify((s) => {
        'worklet';
        write(tilt, tiltStep(s, beta, gamma, Date.now()));
        return s;
      }, false);
    }
  );
  return null;
}

/**
 * Web: the standard `deviceorientation` event already gives W3C beta/gamma (degrees).
 * (expo-sensors' DeviceMotion has no `rotation` on the web.) iOS Safari only sends it
 * after a permission prompt, which we do not ask for yet: no parallax there.
 */
function WebTiltDriver({ tilt }: { tilt: Tilt }) {
  const state = useRef(newState());
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      write(
        tilt,
        tiltStep(state.current, (e.beta * Math.PI) / 180, (e.gamma * Math.PI) / 180, Date.now())
      );
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [tilt]);
  return null;
}

const Driver = Platform.OS === 'web' ? WebTiltDriver : NativeTiltDriver;

/**
 * Mount only while the brain is on screen: the sensor runs only then.
 * When it unmounts, the camera glides back to straight.
 */
export function TiltDriver({ tilt }: { tilt: Tilt }) {
  useEffect(
    () => () => {
      tilt.x.value = withTiming(0, { duration: 300 });
      tilt.y.value = withTiming(0, { duration: 300 });
    },
    [tilt]
  );
  return <Driver tilt={tilt} />;
}
