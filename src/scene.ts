/**
 * 360° 2.5D engine — no 3D library.
 *
 * You stand in the middle of a white room. The camera turns all the way around
 * (yaw), looks a bit up/down (pitch), walks forward/back (dolly) and shifts with
 * the phone's tilt. The room's faces are projected and clipped against the camera
 * plane, so it stays correct at any angle. Images are stuck flat on the walls: we
 * project their 4 corners and warp the image view with a perspective matrix
 * (homography), so they behave exactly like posters on a wall.
 *
 * Units are meters. y is up; at yaw 0 you look towards -z. The room is centered on you.
 */
import { Brain, Item, itemRatio, roomDims, Wall } from './types';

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

const toScreen = (v: View, q: V3) => ({
  x: v.cx + (q[0] * v.f) / q[2],
  y: v.cy - (q[1] * v.f) / q[2],
});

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
    floor: [
      [L, 0, B],
      [R, 0, B],
      [R, 0, F],
      [L, 0, F],
    ] as V3[],
    ceiling: [
      [L, h, B],
      [R, h, B],
      [R, h, F],
      [L, h, F],
    ] as V3[],
    north: [
      [L, 0, B],
      [R, 0, B],
      [R, h, B],
      [L, h, B],
    ] as V3[],
    south: [
      [L, 0, F],
      [R, 0, F],
      [R, h, F],
      [L, h, F],
    ] as V3[],
    west: [
      [L, 0, B],
      [L, 0, F],
      [L, h, F],
      [L, h, B],
    ] as V3[],
    east: [
      [R, 0, B],
      [R, 0, F],
      [R, h, F],
      [R, h, B],
    ] as V3[],
  };
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// ---------- Images on walls ----------

/** Middle of a wall at floor level, its "right" direction (when facing it) and half its length. */
export function wallBasis(brain: Brain, wall: Wall) {
  const { w, d } = roomDims[brain.size];
  switch (wall) {
    case 'north':
      return {
        origin: [0, 0, -d / 2] as V3,
        right: [1, 0, 0] as V3,
        normal: [0, 0, 1] as V3,
        half: w / 2,
      };
    case 'east':
      return {
        origin: [w / 2, 0, 0] as V3,
        right: [0, 0, 1] as V3,
        normal: [-1, 0, 0] as V3,
        half: d / 2,
      };
    case 'south':
      return {
        origin: [0, 0, d / 2] as V3,
        right: [-1, 0, 0] as V3,
        normal: [0, 0, -1] as V3,
        half: w / 2,
      };
    case 'west':
      return {
        origin: [-w / 2, 0, 0] as V3,
        right: [0, 0, -1] as V3,
        normal: [1, 0, 0] as V3,
        half: d / 2,
      };
  }
}

/** Which wall you see when looking from the center towards azimuth `az`, and where on it. */
export function wallHit(brain: Brain, az: number): { wall: Wall; u: number } {
  const { w, d } = roomDims[brain.size];
  const dx = Math.sin(az);
  const dz = -Math.cos(az);
  const tx = Math.abs(dx) > 1e-6 ? w / 2 / Math.abs(dx) : Infinity;
  const tz = Math.abs(dz) > 1e-6 ? d / 2 / Math.abs(dz) : Infinity;
  const t = Math.min(tx, tz);
  const p: V3 = [dx * t, 0, dz * t];
  const wall: Wall = tx < tz ? (dx > 0 ? 'east' : 'west') : dz < 0 ? 'north' : 'south';
  const b = wallBasis(brain, wall);
  return { wall, u: (p[0] - b.origin[0]) * b.right[0] + (p[2] - b.origin[2]) * b.right[2] };
}

/**
 * The point of the walls under a screen point: cast the ray from the eye through that pixel
 * (inverse of the projection) and keep the first wall it meets. Used to drag an image exactly
 * under the finger, whatever the camera does meanwhile. `v` can fall outside the wall
 * (floor / ceiling): clampOnWall brings it back.
 */
export function screenToWall(
  brain: Brain,
  view: View,
  cam: Camera,
  sx: number,
  sy: number
): { wall: Wall; u: number; v: number } | null {
  // Ray in camera space, then back to world space (toCam inverted).
  const X = (sx - view.cx) / view.f;
  const Y = -(sy - view.cy) / view.f;
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const s = Math.sin(cam.yaw);
  const c = Math.cos(cam.yaw);
  const dy = Y * cp + sp;
  const zf = -Y * sp + cp;
  const dx = X * c + zf * s;
  const dz = X * s - zf * c;
  const { w, d } = roomDims[brain.size];
  let best = Infinity;
  let wall: Wall | null = null;
  const hit = (t: number, wl: Wall) => {
    if (t > 0 && t < best) {
      best = t;
      wall = wl;
    }
  };
  if (dx > 1e-6) hit((w / 2 - cam.x) / dx, 'east');
  if (dx < -1e-6) hit((-w / 2 - cam.x) / dx, 'west');
  if (dz < -1e-6) hit((-d / 2 - cam.z) / dz, 'north');
  if (dz > 1e-6) hit((d / 2 - cam.z) / dz, 'south');
  if (!wall) return null;
  const px = cam.x + dx * best;
  const pz = cam.z + dz * best;
  const b = wallBasis(brain, wall);
  return {
    wall,
    u: (px - b.origin[0]) * b.right[0] + (pz - b.origin[2]) * b.right[2],
    v: cam.y + dy * best,
  };
}

/**
 * Half width / half height of the box around an image on its wall, its tilt included
 * (a tilted poster takes more room).
 */
export function itemExtents(item: Item, size = item.size) {
  const r = itemRatio(item);
  const c = Math.abs(Math.cos(item.angle ?? 0));
  const s = Math.abs(Math.sin(item.angle ?? 0));
  return { hw: (size / 2) * (r * c + s), hh: (size / 2) * (r * s + c) };
}

/** Keep an image fully on its wall and between floor and ceiling (tilt included). */
export function clampOnWall(brain: Brain, item: Item): Item {
  const { h } = roomDims[brain.size];
  const half = wallBasis(brain, item.wall).half;
  // Size at which the tilted box exactly fills the wall's height / width.
  const unit = itemExtents(item, 1);
  const size = clamp(
    item.size,
    0.25,
    Math.min((h - 0.2) / (2 * unit.hh), (2 * half - 0.1) / (2 * unit.hw))
  );
  const { hw, hh } = itemExtents(item, size);
  return {
    ...item,
    size,
    u: clamp(item.u, -half + hw + 0.05, half - hw - 0.05),
    v: clamp(item.v, hh + 0.05, h - hh - 0.05),
  };
}

/** World position of the image center (a hair off the wall so it sits on top of it). */
export function itemCenter(brain: Brain, item: Item): V3 {
  const b = wallBasis(brain, item.wall);
  return [
    b.origin[0] + b.right[0] * item.u + b.normal[0] * 0.01,
    item.v,
    b.origin[2] + b.right[2] * item.u + b.normal[2] * 0.01,
  ];
}

/** Azimuth of an image seen from the room center (used to slide it along the walls). */
export function itemAz(brain: Brain, item: Item) {
  const c = itemCenter(brain, item);
  return Math.atan2(c[0], -c[2]);
}

/** The image's 4 corners in world space: top-left, top-right, bottom-right, bottom-left. */
export function itemCorners(brain: Brain, item: Item, grow = 1): V3[] {
  const b = wallBasis(brain, item.wall);
  const c = itemCenter(brain, item);
  const hh = (item.size * grow) / 2;
  const hw = hh * itemRatio(item);
  // Tilt in the wall's plane (x along the wall, y up), clockwise when facing the wall.
  const ca = Math.cos(item.angle ?? 0);
  const sa = Math.sin(item.angle ?? 0);
  const at = (sx: number, sy: number): V3 => {
    const x = hw * sx * ca + hh * sy * sa;
    const y = -hw * sx * sa + hh * sy * ca;
    return [c[0] + b.right[0] * x, c[1] + y, c[2] + b.right[2] * x];
  };
  return [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
}

/**
 * 4x4 matrix (CSS matrix3d / RN `matrix` order) that maps a bw×bh view, with
 * transform-origin at its top-left, onto the screen quad q (TL, TR, BR, BL).
 * Classic square-to-quad homography (Heckbert), lifted into 3D.
 */
export function quadMatrix(q: { x: number; y: number }[], bw: number, bh: number): number[] | null {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  // Scale from a unit square to the bw×bh view.
  return [a / bw, d / bw, 0, g / bw, b / bh, e / bh, 0, h / bh, 0, 0, 1, 0, p0.x, p0.y, 0, 1];
}

/** Is a screen point inside a convex quad? */
export function inQuad(q: { x: number; y: number }[], x: number, y: number) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}
