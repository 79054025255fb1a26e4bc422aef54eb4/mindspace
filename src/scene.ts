/**
 * 2.5D camera: the camera never rotates, it only slides (pan), dollies (zoom) and
 * gets a small offset from the phone's tilt. Every image is a flat card facing the
 * camera, so a simple perspective divide places it exactly — near cards move and
 * grow faster than far ones, which is the whole depth effect.
 *
 * World units are meters. x right, y up, z towards the viewer (back wall at z = -d/2).
 */
import { Brain, roomDims } from './types';

export const FOV_DEG = 50;
const T = Math.tan(((FOV_DEG / 2) * Math.PI) / 180);

/** What gestures control. */
export type CameraTarget = {
  /** Horizontal pan in meters. */
  pan: number;
  /** 1 = default distance, < 1 closer, > 1 further. */
  zoom: number;
};

/** Where the camera actually is, after easing and tilt. */
export type Camera = { x: number; y: number; z: number };

export const ZOOM_MIN = 0.35;
export const ZOOM_MAX = 1.7;
const NEAR = 0.25;

export function viewParams(brain: Brain, viewW: number, viewH: number) {
  const { w, h, d } = roomDims[brain.size];
  const f = viewH / 2 / T; // focal length in pixels
  // Default distance: the back wall takes ~55% of the view height.
  const dist0 = h / (0.55 * 2 * T);
  return { w, h, d, f, dist0, cx: viewW / 2, cy: viewH / 2, eyeY: h * 0.48 };
}

export type View = ReturnType<typeof viewParams>;

export function cameraFor(v: View, t: CameraTarget, tilt: { x: number; y: number }): Camera {
  const pan = clamp(t.pan, -v.w / 2 + 0.3, v.w / 2 - 0.3);
  return {
    x: clamp(pan + tilt.x, -v.w / 2 + 0.1, v.w / 2 - 0.1),
    y: v.eyeY + tilt.y,
    z: -v.d / 2 + v.dist0 * t.zoom,
  };
}

/** World point → screen point. Returns null when behind the camera. */
export function project(v: View, cam: Camera, x: number, y: number, z: number) {
  const depth = cam.z - z;
  if (depth < NEAR) return null;
  const k = v.f / depth;
  return { x: v.cx + (x - cam.x) * k, y: v.cy - (y - cam.y) * k, k };
}

/** Pixels per meter at a given depth, used to turn finger moves into world moves. */
export function pxPerMeter(v: View, cam: Camera, z: number) {
  return v.f / Math.max(NEAR, cam.z - z);
}

/** The room's faces as screen polygons. Walls extend from the back wall up to the camera. */
export function roomPolygons(v: View, cam: Camera) {
  const { w, h, d } = v;
  const zb = -d / 2;
  const zf = cam.z - NEAR;
  const P = (x: number, y: number, z: number) => {
    const p = project(v, cam, x, y, z)!;
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  };
  const L = -w / 2;
  const R = w / 2;
  return {
    back: [P(L, 0, zb), P(R, 0, zb), P(R, h, zb), P(L, h, zb)].join(' '),
    floor: [P(L, 0, zb), P(R, 0, zb), P(R, 0, zf), P(L, 0, zf)].join(' '),
    ceiling: [P(L, h, zb), P(R, h, zb), P(R, h, zf), P(L, h, zf)].join(' '),
    left: [P(L, 0, zb), P(L, h, zb), P(L, h, zf), P(L, 0, zf)].join(' '),
    right: [P(R, 0, zb), P(R, h, zb), P(R, h, zf), P(R, 0, zf)].join(' '),
  };
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Darken (k < 1) or lighten (k > 1) a hex color. */
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c: number) => {
    const v = k <= 1 ? c * k : c + (255 - c) * (k - 1);
    return Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  };
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
