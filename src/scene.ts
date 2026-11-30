/**
 * 360° 2.5D engine — no 3D library.
 *
 * You stand in the middle of a white room. The camera turns all the way around
 * (yaw), looks a bit up/down (pitch), walks forward/back (dolly) and shifts with
 * the phone's tilt. Images are flat cards that always face you, so placing them
 * only needs a perspective divide. The room's faces and floor grid are projected
 * and clipped against the camera plane, so it stays correct at any angle.
 *
 * Units are meters. y is up; at yaw 0 you look towards -z. The room is centered on you.
 */
import { Brain, roomDims } from './types';

export const EYE = 1.6;
export const NEAR = 0.15;
export const PITCH_MIN = -0.5;
export const PITCH_MAX = 0.6;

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

/** How far you can walk from the center before touching a wall. */
export const walkLimit = (brain: Brain) => {
  const { w, d } = roomDims[brain.size];
  return Math.min(w, d) / 2 - 0.8;
};

export function cameraFor(t: CameraTarget, tilt: { x: number; y: number }, brain: Brain): Camera {
  const s = Math.sin(t.yaw);
  const c = Math.cos(t.yaw);
  const { w, d } = roomDims[brain.size];
  // forward = (s, 0, -c), right = (c, 0, s)
  return {
    yaw: t.yaw,
    pitch: t.pitch,
    x: clamp(s * t.dolly + c * tilt.x, -w / 2 + 0.4, w / 2 - 0.4),
    y: EYE + tilt.y,
    z: clamp(-c * t.dolly + s * tilt.x, -d / 2 + 0.4, d / 2 - 0.4),
  };
}

type V3 = [number, number, number];

/** World → camera space (X right, Y up, Z forward). */
function toCam(cam: Camera, p: V3): V3 {
  const dx = p[0] - cam.x;
  const dy = p[1] - cam.y;
  const dz = p[2] - cam.z;
  const s = Math.sin(cam.yaw);
  const c = Math.cos(cam.yaw);
  const X = dx * c + dz * s;
  const Zf = dx * s - dz * c;
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  return [X, dy * cp - Zf * sp, Zf * cp + dy * sp];
}

const toScreen = (v: View, q: V3) => ({ x: v.cx + (q[0] * v.f) / q[2], y: v.cy - (q[1] * v.f) / q[2] });

/** World point → screen. `k` = pixels per meter at that depth. Null when behind you. */
export function project(v: View, cam: Camera, px: number, py: number, pz: number) {
  const q = toCam(cam, [px, py, pz]);
  if (q[2] < NEAR) return null;
  const k = v.f / q[2];
  return { x: v.cx + q[0] * k, y: v.cy - q[1] * k, k, depth: q[2] };
}

/** Clip a polygon (camera space) to Z >= NEAR. */
function clipNear(poly: V3[]): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ina = a[2] >= NEAR;
    const inb = b[2] >= NEAR;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
    }
  }
  return out;
}

/** World polygon → SVG points string, or null if fully behind. */
export function polygon(v: View, cam: Camera, pts: V3[]) {
  const c = clipNear(pts.map((p) => toCam(cam, p)));
  if (c.length < 3) return null;
  return c
    .map((q) => {
      const s = toScreen(v, q);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(' ');
}

/** World segment → screen segment, clipped. */
export function segment(v: View, cam: Camera, a: V3, b: V3) {
  let qa = toCam(cam, a);
  let qb = toCam(cam, b);
  if (qa[2] < NEAR && qb[2] < NEAR) return null;
  const cut = (p: V3, o: V3): V3 => {
    const t = (NEAR - p[2]) / (o[2] - p[2]);
    return [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, NEAR];
  };
  if (qa[2] < NEAR) qa = cut(qa, qb);
  if (qb[2] < NEAR) qb = cut(qb, qa);
  const sa = toScreen(v, qa);
  const sb = toScreen(v, qb);
  return { x1: sa.x, y1: sa.y, x2: sb.x, y2: sb.y };
}

/** The six faces of the room, with corners in world space. */
export function roomFaces(brain: Brain) {
  const { w, h, d } = roomDims[brain.size];
  const L = -w / 2;
  const R = w / 2;
  const B = -d / 2;
  const F = d / 2;
  return {
    floor: [[L, 0, B], [R, 0, B], [R, 0, F], [L, 0, F]] as V3[],
    ceiling: [[L, h, B], [R, h, B], [R, h, F], [L, h, F]] as V3[],
    north: [[L, 0, B], [R, 0, B], [R, h, B], [L, h, B]] as V3[],
    south: [[L, 0, F], [R, 0, F], [R, h, F], [L, h, F]] as V3[],
    west: [[L, 0, B], [L, 0, F], [L, h, F], [L, h, B]] as V3[],
    east: [[R, 0, B], [R, 0, F], [R, h, F], [R, h, B]] as V3[],
  };
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Angle + distance of a point around the room center, and back. */
export const polar = (p: V3) => ({ az: Math.atan2(p[0], -p[2]), dist: Math.hypot(p[0], p[2]) });
export const fromPolar = (az: number, dist: number, y: number): V3 => [Math.sin(az) * dist, y, -Math.cos(az) * dist];

/** Farthest an image can be from the center in a given direction without going through a wall. */
export function maxDist(brain: Brain, az: number) {
  const { w, d } = roomDims[brain.size];
  const sx = Math.abs(Math.sin(az)) || 1e-6;
  const sz = Math.abs(Math.cos(az)) || 1e-6;
  return Math.min((w / 2 - 0.15) / sx, (d / 2 - 0.15) / sz);
}
