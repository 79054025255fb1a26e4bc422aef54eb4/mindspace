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
 *
 * Functions marked 'worklet' also run on the UI thread (Reanimated), every frame.
 * Keep them allocation-light, and define a helper before the functions that use it
 * (a worklet captures what it uses when it is defined).
 */
import { Brain, Item, itemRatio, roomDims, Wall } from './types';

export const EYE = 1.6;
export const NEAR = 0.15;
/** How far you can look down / up (radians, ~70°): far enough to see the floor and the ceiling. */
export const PITCH_MIN = -1.22;
export const PITCH_MAX = 1.22;
/** Images are laid out at this width (local units), then warped onto the wall by a perspective matrix. */
export const POSTER_W = 360;

export function clamp(v: number, min: number, max: number) {
  'worklet';
  return Math.min(max, Math.max(min, v));
}

/**
 * iOS-style rubber band: inside [min, max] the value is untouched; beyond it, it
 * resists more and more and never goes further than `reach` past the limit.
 */
export function rubberBand(x: number, min: number, max: number, reach: number) {
  'worklet';
  const band = (o: number) => (1 - 1 / ((o * 0.55) / reach + 1)) * reach;
  if (x > max) return max + band(x - max);
  if (x < min) return min - band(min - x);
  return x;
}

/** What gestures drive (shared values on the UI thread, see camera.ts). */
export type CameraPose = {
  yaw: number;
  pitch: number;
  /** Meters walked forward along the view direction. */
  dolly: number;
};

/** The camera actually used to draw a frame. */
export type Camera = { yaw: number; pitch: number; x: number; y: number; z: number };

/** Where you look when you arrive. */
export const HOME_POSE: CameraPose = { yaw: 0, pitch: 0.04, dolly: 0 };

export type View = { w: number; h: number; cx: number; cy: number; f: number };

export function viewParams(w: number, h: number): View {
  'worklet';
  // Focal length from the geometric mean of the sides: ~66° on a square post,
  // ~48° wide on a full portrait screen. Feels natural in both.
  const f = Math.sqrt(w * h) / 2 / Math.tan((33 * Math.PI) / 180);
  return { w, h, cx: w / 2, cy: h / 2, f };
}

/** How far you can walk from the center before touching a wall. */
export function walkLimit(brain: Brain) {
  'worklet';
  const { w, d } = roomDims[brain.size];
  return Math.min(w, d) / 2 - 0.8;
}

export function cameraFor(t: CameraPose, tilt: { x: number; y: number }, brain: Brain): Camera {
  'worklet';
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
  'worklet';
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

function toScreen(v: View, q: V3) {
  'worklet';
  return { x: v.cx + (q[0] * v.f) / q[2], y: v.cy - (q[1] * v.f) / q[2] };
}

/** World point → screen. `k` = pixels per meter at that depth. Null when behind you. */
export function project(v: View, cam: Camera, px: number, py: number, pz: number) {
  'worklet';
  const q = toCam(cam, [px, py, pz]);
  if (q[2] < NEAR) return null;
  const k = v.f / q[2];
  return { x: v.cx + q[0] * k, y: v.cy - q[1] * k, k, depth: q[2] };
}

/** Clip a polygon (camera space) to Z >= NEAR. */
function clipNear(poly: V3[]): V3[] {
  'worklet';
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

/** World polygon → screen polygon, clipped against the camera plane (fewer than 3 points = behind you). */
export function polygonScreen(v: View, cam: Camera, pts: V3[]) {
  'worklet';
  const cs: V3[] = [];
  for (let i = 0; i < pts.length; i++) cs.push(toCam(cam, pts[i]));
  const c = clipNear(cs);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < c.length; i++) out.push(toScreen(v, c[i]));
  return out;
}

/** Drawn when a shape is fully behind you: an empty path. */
export const EMPTY_PATH = 'M0 0';

/** World polygon → SVG path (`d`), clipped against the camera plane. */
export function polygonPath(v: View, cam: Camera, pts: V3[]) {
  'worklet';
  const c = polygonScreen(v, cam, pts);
  if (c.length < 3) return EMPTY_PATH;
  let d = '';
  for (let i = 0; i < c.length; i++)
    d += `${i ? 'L' : 'M'}${c[i].x.toFixed(1)} ${c[i].y.toFixed(1)}`;
  return d + 'Z';
}

/** World segment → screen segment [x1, y1, x2, y2], clipped. Null when behind you. */
export function segmentScreen(
  v: View,
  cam: Camera,
  a: V3,
  b: V3
): [number, number, number, number] | null {
  'worklet';
  let qa = toCam(cam, a);
  let qb = toCam(cam, b);
  if (qa[2] < NEAR && qb[2] < NEAR) return null;
  const cut = (p: V3, o: V3): V3 => {
    'worklet';
    const t = (NEAR - p[2]) / (o[2] - p[2]);
    return [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, NEAR];
  };
  if (qa[2] < NEAR) qa = cut(qa, qb);
  if (qb[2] < NEAR) qb = cut(qb, qa);
  const sa = toScreen(v, qa);
  const sb = toScreen(v, qb);
  return [sa.x, sa.y, sb.x, sb.y];
}

/** World segment → SVG path piece ("M…L…"), clipped. Empty string when behind you. */
export function segmentPath(v: View, cam: Camera, a: V3, b: V3) {
  'worklet';
  const s = segmentScreen(v, cam, a, b);
  return s ? `M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}` : '';
}

/** The six faces of the room, with corners in world space. */
export function roomFaces(brain: Brain) {
  'worklet';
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

// ---------- Images on walls ----------

/**
 * A face of the box as a surface to stick images on: its origin, its "right" and "up"
 * directions as seen when facing it, the normal pointing into the room, and the range of
 * (u, v) coordinates on it. Walls: u along the wall, v = height above the floor. Floor: u to
 * the east, v to the north. Ceiling: u to the east, v to the south (facing north and looking
 * up, the south side of the ceiling is the top of the screen). Always right × up = normal, so
 * no face is seen mirrored from inside the box.
 */
export function wallBasis(brain: Brain, wall: Wall) {
  'worklet';
  const { w, h, d } = roomDims[brain.size];
  const up: V3 = [0, 1, 0];
  switch (wall) {
    case 'north':
      return {
        origin: [0, 0, -d / 2] as V3,
        right: [1, 0, 0] as V3,
        up,
        normal: [0, 0, 1] as V3,
        hu: w / 2,
        v0: 0,
        v1: h,
      };
    case 'east':
      return {
        origin: [w / 2, 0, 0] as V3,
        right: [0, 0, 1] as V3,
        up,
        normal: [-1, 0, 0] as V3,
        hu: d / 2,
        v0: 0,
        v1: h,
      };
    case 'south':
      return {
        origin: [0, 0, d / 2] as V3,
        right: [-1, 0, 0] as V3,
        up,
        normal: [0, 0, -1] as V3,
        hu: w / 2,
        v0: 0,
        v1: h,
      };
    case 'west':
      return {
        origin: [-w / 2, 0, 0] as V3,
        right: [0, 0, -1] as V3,
        up,
        normal: [1, 0, 0] as V3,
        hu: d / 2,
        v0: 0,
        v1: h,
      };
    case 'floor':
      return {
        origin: [0, 0, 0] as V3,
        right: [1, 0, 0] as V3,
        up: [0, 0, -1] as V3,
        normal: [0, 1, 0] as V3,
        hu: w / 2,
        v0: -d / 2,
        v1: d / 2,
      };
    case 'ceiling':
    default:
      return {
        origin: [0, h, 0] as V3,
        right: [1, 0, 0] as V3,
        up: [0, 0, 1] as V3,
        normal: [0, -1, 0] as V3,
        hu: w / 2,
        v0: -d / 2,
        v1: d / 2,
      };
  }
}

/** Which wall you see when looking from the center towards azimuth `az`, and where on it. */
export function wallHit(brain: Brain, az: number): { wall: Wall; u: number } {
  'worklet';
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
  'worklet';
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
  const { w, h, d } = roomDims[brain.size];
  // Distance along the ray to the face it meets on each axis (no inner function that mutates
  // outer variables: inside a worklet it would only update its own copy of them).
  const tx = dx > 1e-6 ? (w / 2 - cam.x) / dx : dx < -1e-6 ? (-w / 2 - cam.x) / dx : Infinity;
  const tz = dz < -1e-6 ? (-d / 2 - cam.z) / dz : dz > 1e-6 ? (d / 2 - cam.z) / dz : Infinity;
  const ty = dy < -1e-6 ? -cam.y / dy : dy > 1e-6 ? (h - cam.y) / dy : Infinity;
  const best = Math.min(tx > 0 ? tx : Infinity, tz > 0 ? tz : Infinity, ty > 0 ? ty : Infinity);
  if (!Number.isFinite(best)) return null;
  const wall: Wall =
    best === ty
      ? dy < 0
        ? 'floor'
        : 'ceiling'
      : best === tx
        ? dx > 0
          ? 'east'
          : 'west'
        : dz < 0
          ? 'north'
          : 'south';
  const px = cam.x + dx * best;
  const py = cam.y + dy * best;
  const pz = cam.z + dz * best;
  const b = wallBasis(brain, wall);
  const ox = px - b.origin[0];
  const oy = py - b.origin[1];
  const oz = pz - b.origin[2];
  return {
    wall,
    u: ox * b.right[0] + oy * b.right[1] + oz * b.right[2],
    v: wall === 'floor' || wall === 'ceiling' ? ox * b.up[0] + oy * b.up[1] + oz * b.up[2] : py,
  };
}

/** Where the center of the view lands (new images go there: wall, floor or ceiling). */
export function lookHit(brain: Brain, cam: Camera) {
  'worklet';
  return screenToWall(brain, { w: 1, h: 1, cx: 0, cy: 0, f: 1 }, cam, 0, 0);
}

/**
 * Half width / half height of the box around an image on its wall, its tilt included
 * (a tilted poster takes more room).
 */
export function itemExtents(item: Item, size = item.size) {
  'worklet';
  const r = itemRatio(item);
  const c = Math.abs(Math.cos(item.angle ?? 0));
  const s = Math.abs(Math.sin(item.angle ?? 0));
  return { hw: (size / 2) * (r * c + s), hh: (size / 2) * (r * s + c) };
}

/** Space (m) kept between an image and the sides of its face: just enough not to touch. */
const EDGE_GAP = 0.01;

/** Keep an image fully on its face of the box (tilt included). */
export function clampOnWall(brain: Brain, item: Item): Item {
  'worklet';
  const b = wallBasis(brain, item.wall);
  // Size at which the tilted box exactly fills the face's height / width.
  const unit = itemExtents(item, 1);
  const size = clamp(
    item.size,
    0.25,
    Math.min((b.v1 - b.v0 - 0.2) / (2 * unit.hh), (2 * b.hu - 0.1) / (2 * unit.hw))
  );
  const { hw, hh } = itemExtents(item, size);
  return {
    ...item,
    size,
    u: clamp(item.u, -b.hu + hw + EDGE_GAP, b.hu - hw - EDGE_GAP),
    v: clamp(item.v, b.v0 + hh + EDGE_GAP, b.v1 - hh - EDGE_GAP),
  };
}

/**
 * Magnet: an image brought within `dist` (m) of its face's sides is pulled flush against them,
 * so it can sit right in a corner. Returns the item unchanged if no side is that close.
 */
export function snapToEdges(brain: Brain, item: Item, dist = 0.12): Item {
  'worklet';
  const b = wallBasis(brain, item.wall);
  const { hw, hh } = itemExtents(item, item.size);
  const uMin = -b.hu + hw + EDGE_GAP;
  const uMax = b.hu - hw - EDGE_GAP;
  const vMin = b.v0 + hh + EDGE_GAP;
  const vMax = b.v1 - hh - EDGE_GAP;
  const u = item.u - uMin < dist ? uMin : uMax - item.u < dist ? uMax : item.u;
  const v = item.v - vMin < dist ? vMin : vMax - item.v < dist ? vMax : item.v;
  return u === item.u && v === item.v ? item : { ...item, u, v };
}

/** World position of the image center (a hair off its face so it sits on top of it). */
export function itemCenter(brain: Brain, item: Item): V3 {
  'worklet';
  const b = wallBasis(brain, item.wall);
  return [
    b.origin[0] + b.right[0] * item.u + b.up[0] * item.v + b.normal[0] * 0.01,
    b.origin[1] + b.right[1] * item.u + b.up[1] * item.v + b.normal[1] * 0.01,
    b.origin[2] + b.right[2] * item.u + b.up[2] * item.v + b.normal[2] * 0.01,
  ];
}

/** Azimuth of an image seen from the room center (used to slide it along the walls). */
export function itemAz(brain: Brain, item: Item) {
  'worklet';
  const c = itemCenter(brain, item);
  return Math.atan2(c[0], -c[2]);
}

/** The image's 4 corners in world space: top-left, top-right, bottom-right, bottom-left. */
export function itemCorners(brain: Brain, item: Item, grow = 1): V3[] {
  'worklet';
  const b = wallBasis(brain, item.wall);
  const c = itemCenter(brain, item);
  const hh = (item.size * grow) / 2;
  const hw = hh * itemRatio(item);
  // Tilt in the face's plane (x to its right, y to its up), clockwise when facing it.
  const ca = Math.cos(item.angle ?? 0);
  const sa = Math.sin(item.angle ?? 0);
  const R = b.right;
  const U = b.up;
  const at = (sx: number, sy: number): V3 => {
    'worklet';
    const x = hw * sx * ca + hh * sy * sa;
    const y = -hw * sx * sa + hh * sy * ca;
    return [c[0] + R[0] * x + U[0] * y, c[1] + R[1] * x + U[1] * y, c[2] + R[2] * x + U[2] * y];
  };
  return [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
}

/**
 * A point of the image in world space, from fractions of the image: fx 0 → 1 from its left to
 * its right, fy 0 → 1 from its top to its bottom (same frame as itemCorners).
 */
export function itemPoint(brain: Brain, item: Item, grow: number, fx: number, fy: number): V3 {
  'worklet';
  const b = wallBasis(brain, item.wall);
  const c = itemCenter(brain, item);
  const hh = (item.size * grow) / 2;
  const hw = hh * itemRatio(item);
  const ca = Math.cos(item.angle ?? 0);
  const sa = Math.sin(item.angle ?? 0);
  const sx = fx * 2 - 1;
  const sy = 1 - fy * 2;
  const x = hw * sx * ca + hh * sy * sa;
  const y = -hw * sx * sa + hh * sy * ca;
  return [
    c[0] + b.right[0] * x + b.up[0] * y,
    c[1] + b.right[1] * x + b.up[1] * y,
    c[2] + b.right[2] * x + b.up[2] * y,
  ];
}

/**
 * How far in front of the camera the image's closest corner is (meters, negative = behind).
 */
export function posterMinDepth(cam: Camera, brain: Brain, item: Item, grow = 1) {
  'worklet';
  const corners = itemCorners(brain, item, grow);
  let min = Infinity;
  for (let i = 0; i < 4; i++) min = Math.min(min, toCam(cam, corners[i])[2]);
  return min;
}

/** Distance (m) from an image's face under which it may be drawn in pieces. */
export const PIECES_WITHIN = 1.8;

/**
 * Does this image need to be drawn in pieces (tileQuad)? Only when it is partly in front of
 * you and partly behind (or almost), AND the part in front shows on screen: an image entirely
 * behind you, or beside you out of view, is simply hidden. (Drawing every such image in
 * pieces made the room slow and crashed it: dozens of copies of each picture.)
 * `margin` (m): how close to the camera plane counts as "almost behind".
 */
export function posterNeedsPieces(v: View, cam: Camera, brain: Brain, item: Item, margin: number) {
  'worklet';
  // Only images close to you: the ceiling over your head, the floor, a wall you walked up to.
  // Turning from the middle of the room, the walls never need it (turning fast, images at the
  // edge of the screen were cut into pieces and put back together all the time: it stuttered).
  const b = wallBasis(brain, item.wall);
  const away =
    (cam.x - b.origin[0]) * b.normal[0] +
    (cam.y - b.origin[1]) * b.normal[1] +
    (cam.z - b.origin[2]) * b.normal[2];
  if (away > PIECES_WITHIN) return false;
  const corners = itemCorners(brain, item, 1);
  let min = Infinity;
  let max = -Infinity;
  let shown = false;
  for (let i = 0; i < 4; i++) {
    const q = toCam(cam, corners[i]);
    min = Math.min(min, q[2]);
    max = Math.max(max, q[2]);
    if (q[2] >= NEAR) {
      const x = v.cx + (q[0] * v.f) / q[2];
      const y = v.cy - (q[1] * v.f) / q[2];
      if (x > -v.w * 0.5 && x < v.w * 1.5 && y > -v.h * 0.5 && y < v.h * 1.5) shown = true;
    }
  }
  return min < NEAR + margin && max > NEAR && shown;
}

/**
 * Where a piece of the image is on screen (TL, TR, BR, BL), the piece given in fractions of
 * the image. Null when a corner of the piece is behind you: an image that passes over your
 * head is drawn piece by piece, and only the pieces in front of you show.
 */
export function tileQuad(
  v: View,
  cam: Camera,
  brain: Brain,
  item: Item,
  grow: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  'worklet';
  const fx = [x0, x1, x1, x0];
  const fy = [y0, y0, y1, y1];
  const q: { x: number; y: number }[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    const w = itemPoint(brain, item, grow, fx[i], fy[i]);
    const p = project(v, cam, w[0], w[1], w[2]);
    if (!p) return null;
    q.push({ x: p.x, y: p.y });
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (maxX < -20 || minX > v.w + 20 || maxY < -20 || minY > v.h + 20) return null;
  return q;
}

/**
 * 4x4 matrix (CSS matrix3d / RN `matrix` order) that maps a bw×bh view, with
 * transform-origin at its top-left, onto the screen quad q (TL, TR, BR, BL).
 * Classic square-to-quad homography (Heckbert), lifted into 3D.
 */
export function quadMatrix(q: { x: number; y: number }[], bw: number, bh: number): number[] | null {
  'worklet';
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

/**
 * Where an image is on screen right now: its 4 projected corners (TL, TR, BR, BL),
 * or null when it is behind you, too close, or fully off to the side.
 * `grow` scales it around its center (pop-in animation).
 */
export function posterQuad(v: View, cam: Camera, brain: Brain, item: Item, grow = 1) {
  'worklet';
  const corners = itemCorners(brain, item, grow);
  const q: { x: number; y: number }[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < 4; i++) {
    const p = project(v, cam, corners[i][0], corners[i][1], corners[i][2]);
    if (!p) return null;
    q.push({ x: p.x, y: p.y });
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
  }
  if (maxX < -20 || minX > v.w + 20) return null;
  return q;
}

/** The same homography as a 3x3 matrix, row-major (Skia's `matrix` prop). */
export function toMatrix3(m: number[]) {
  'worklet';
  return [m[0], m[4], m[12], m[1], m[5], m[13], m[3], m[7], 1];
}

/** Is a screen point inside a convex quad? */
export function inQuad(q: { x: number; y: number }[], x: number, y: number) {
  'worklet';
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
