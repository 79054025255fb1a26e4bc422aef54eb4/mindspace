/**
 * 360° 2.5D engine — no 3D library.
 *
 * You stand in the middle of a Frutiger Aero world. The camera turns all the way
 * around (yaw), looks a bit up/down (pitch), dollies forward (zoom) and shifts
 * with the phone's tilt. Images and bubbles are flat cards that always face you,
 * so placing them only needs a perspective divide — that's what keeps it light
 * and crisp. The scenery (sky, sun, clouds, hills) is "infinitely far" and only
 * follows the camera's rotation, so near things slide over it: depth.
 *
 * Units are meters. y is up; at yaw 0 you look towards -z.
 */

export const EYE = 1.6;
export const NEAR = 0.3;
export const PITCH_MIN = -0.45;
export const PITCH_MAX = 0.55;
export const DOLLY_MIN = -1.5;
export const DOLLY_MAX = 4;

/** What gestures drive. */
export type CameraTarget = {
  yaw: number;
  pitch: number;
  /** Meters walked forward along the view direction. */
  dolly: number;
  /** Spin velocity after a fling, decays every frame. */
  spin: number;
};

/** The camera actually used to draw a frame. */
export type Camera = { yaw: number; pitch: number; x: number; y: number; z: number };

export const newTarget = (): CameraTarget => ({ yaw: 0, pitch: 0.04, dolly: 0, spin: 0 });

export type View = { w: number; h: number; cx: number; cy: number; f: number };

export function viewParams(w: number, h: number): View {
  // Focal length from the geometric mean of the sides: ~66° on a square post,
  // ~48° wide on a full portrait screen. Feels natural in both.
  const f = Math.sqrt(w * h) / 2 / Math.tan((33 * Math.PI) / 180);
  return { w, h, cx: w / 2, cy: h / 2, f };
}

export function cameraFor(t: CameraTarget, tilt: { x: number; y: number }): Camera {
  const s = Math.sin(t.yaw);
  const c = Math.cos(t.yaw);
  // forward = (s, 0, -c), right = (c, 0, s)
  return {
    yaw: t.yaw,
    pitch: t.pitch,
    x: s * t.dolly + c * tilt.x,
    y: EYE + tilt.y,
    z: -c * t.dolly + s * tilt.x,
  };
}

/** World point → screen. `k` = pixels per meter at that depth. Null when behind you. */
export function project(v: View, cam: Camera, px: number, py: number, pz: number) {
  const dx = px - cam.x;
  const dy = py - cam.y;
  const dz = pz - cam.z;
  const s = Math.sin(cam.yaw);
  const c = Math.cos(cam.yaw);
  const X = dx * c + dz * s;
  const Zf = dx * s - dz * c;
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const Y = dy * cp - Zf * sp;
  const Z = Zf * cp + dy * sp;
  if (Z < NEAR) return null;
  const k = v.f / Z;
  return { x: v.cx + X * k, y: v.cy - Y * k, k, depth: Z };
}

/** A direction (azimuth, elevation) at infinity → screen. Only the rotation matters. */
export function projectDir(v: View, cam: Camera, az: number, elev: number) {
  const ce = Math.cos(elev);
  return project(v, { ...cam, x: 0, y: 0, z: 0 }, Math.sin(az) * ce * 1000, Math.sin(elev) * 1000, -Math.cos(az) * ce * 1000);
}

/** Screen y of something at a given elevation, for a screen column (used for hills). */
export function elevToY(v: View, cam: Camera, elev: number) {
  return v.cy - v.f * Math.tan(elev - cam.pitch);
}

export function columnAz(v: View, cam: Camera, sx: number) {
  return cam.yaw + Math.atan((sx - v.cx) / v.f);
}

// ---------- Frutiger Aero scenery ----------

export const SUN = { az: 0.55, elev: 0.42 };

/** Rolling hills, periodic over 360° so they wrap seamlessly. Elevation in radians. */
export const hillFar = (az: number) => 0.05 + 0.022 * Math.sin(3 * az + 1.3) + 0.012 * Math.sin(7 * az + 0.4);
export const hillNear = (az: number) => 0.012 + 0.03 * Math.sin(2 * az + 0.2) + 0.012 * Math.sin(5 * az + 3.1);

export type Cloud = { az: number; elev: number; size: number };
export const CLOUDS: Cloud[] = [
  { az: -0.3, elev: 0.22, size: 0.16 },
  { az: 0.4, elev: 0.3, size: 0.12 },
  { az: 1.2, elev: 0.18, size: 0.2 },
  { az: 2.0, elev: 0.26, size: 0.14 },
  { az: 2.7, elev: 0.16, size: 0.18 },
  { az: 3.5, elev: 0.28, size: 0.13 },
  { az: 4.3, elev: 0.2, size: 0.19 },
  { az: 5.1, elev: 0.24, size: 0.15 },
  { az: 5.8, elev: 0.14, size: 0.12 },
];

export type BubbleSeed = { id: number; az: number; dist: number; y0: number; r: number; speed: number; phase: number };

/** Deterministic bubbles floating around you (same in every brain). */
export const BUBBLES: BubbleSeed[] = Array.from({ length: 18 }, (_, i) => {
  const rnd = (k: number) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    id: i,
    az: rnd(1) * Math.PI * 2,
    dist: 2.2 + rnd(2) * 9,
    y0: rnd(3) * 5,
    r: 0.08 + rnd(4) * 0.28,
    speed: 0.08 + rnd(5) * 0.18,
    phase: rnd(6) * Math.PI * 2,
  };
});

/** Bubble position at time t (seconds): rises slowly, wobbles, loops from the ground. */
export function bubbleAt(b: BubbleSeed, t: number): [number, number, number] {
  const y = ((b.y0 + b.speed * t) % 5.2) - 0.3;
  const az = b.az + 0.04 * Math.sin(t * 0.5 + b.phase);
  return [Math.sin(az) * b.dist, y, -Math.cos(az) * b.dist];
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Angle + distance of a point around you, and back. */
export const polar = (p: [number, number, number]) => ({ az: Math.atan2(p[0], -p[2]), dist: Math.hypot(p[0], p[2]) });
export const fromPolar = (az: number, dist: number, y: number): [number, number, number] => [
  Math.sin(az) * dist,
  y,
  -Math.cos(az) * dist,
];
