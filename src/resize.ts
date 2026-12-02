/**
 * Resizing a placed image with its handles (Canva-style), on the UI thread:
 * - a corner makes the whole image bigger or smaller (never stretched);
 * - a side crops it from that side (the opposite side stays where it is), and can bring back
 *   what was cropped, never beyond the photo.
 * Everything in the image's face coordinates (u, v in meters), tilt (`angle`) included.
 */
import { clampOnWall } from './scene';
import { Brain, Item, itemRatio } from './types';

export type Side = 't' | 'r' | 'b' | 'l';
type P = { u: number; v: number };

/** Smallest image (m) and smallest crop (share of the photo) a handle can make. */
export const MIN_SIZE = 0.2;
export const MIN_CROP = 0.05;

/** Corner: the image grows or shrinks around its center as the finger moves away or closer. */
export function scaleItem(brain: Brain, item: Item, start: P, now: P): Item {
  'worklet';
  const r0 = Math.hypot(start.u - item.u, start.v - item.v);
  const r1 = Math.hypot(now.u - item.u, now.v - item.v);
  if (r0 < 1e-3) return item;
  return clampOnWall(brain, { ...item, size: Math.max(MIN_SIZE, (item.size * r1) / r0) });
}

/** Unit vector (u, v) pointing out of the image through a side, tilt included. */
export function sideOut(item: Item, side: Side) {
  'worklet';
  const ca = Math.cos(item.angle ?? 0);
  const sa = Math.sin(item.angle ?? 0);
  // The image's own right is (ca, -sa) on the face, its own up is (sa, ca).
  if (side === 'r') return { u: ca, v: -sa };
  if (side === 'l') return { u: -ca, v: sa };
  if (side === 't') return { u: sa, v: ca };
  return { u: -sa, v: -ca };
}

/** How far (m) a finger moved from `start` to `now` INTO the image through a side. */
export function sideDepth(item: Item, side: Side, start: P, now: P) {
  'worklet';
  const o = sideOut(item, side);
  return -((now.u - start.u) * o.u + (now.v - start.v) * o.v);
}

/** The crop after moving a side `d` meters inward (negative = outward), or null if invalid. */
function cropBy(item: Item, side: Side, d: number) {
  'worklet';
  const { crop, imgW, imgH } = item;
  const rot = crop.rot ?? 0;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const fw = crop.w * imgW;
  const fh = crop.h * imgH;
  const fcx = (crop.x + crop.w / 2) * imgW;
  const fcy = (crop.y + crop.h / 2) * imgH;
  // Photo pixels per meter on the wall (the same both ways: the image is never stretched).
  const k = fh / item.size;
  const horizontal = side === 'l' || side === 'r';
  const w = horizontal ? fw - d * k : fw;
  const h = horizontal ? fh : fh - d * k;
  if (w < MIN_CROP * imgW || h < MIN_CROP * imgH) return null;
  // The frame's center moves half way, along the frame's own axes (y downwards in the photo).
  const lx = side === 'l' ? (d * k) / 2 : side === 'r' ? (-d * k) / 2 : 0;
  const ly = side === 't' ? (d * k) / 2 : side === 'b' ? (-d * k) / 2 : 0;
  const cx = fcx + lx * c - ly * s;
  const cy = fcy + lx * s + ly * c;
  // The whole frame must stay on the photo.
  for (let i = 0; i < 4; i++) {
    const sx = i === 1 || i === 2 ? 1 : -1;
    const sy = i >= 2 ? 1 : -1;
    const px = cx + ((sx * w) / 2) * c - ((sy * h) / 2) * s;
    const py = cy + ((sx * w) / 2) * s + ((sy * h) / 2) * c;
    if (px < -0.5 || py < -0.5 || px > imgW + 0.5 || py > imgH + 0.5) return null;
  }
  return { x: (cx - w / 2) / imgW, y: (cy - h / 2) / imgH, w: w / imgW, h: h / imgH, rot };
}

/**
 * Side: crops (d > 0) or uncrops (d < 0) the image by `d` meters from that side; the opposite
 * side does not move on the wall. Goes as far as allowed when `d` asks too much.
 */
export function cropItem(brain: Brain, item: Item, side: Side, d: number): Item {
  'worklet';
  let ok = cropBy(item, side, d) ? d : 0;
  if (ok !== d) {
    // Too far: the largest move that still fits (binary search).
    let lo = 0;
    let hi = d;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (cropBy(item, side, mid)) lo = mid;
      else hi = mid;
    }
    ok = lo;
  }
  const crop = cropBy(item, side, ok);
  if (!crop || ok === 0) return item;
  const horizontal = side === 'l' || side === 'r';
  const size = horizontal ? item.size : item.size - ok;
  if (size < MIN_SIZE || (horizontal && size * itemRatio({ ...item, crop }) < MIN_SIZE))
    return item;
  // The center moves half the way inward, so the opposite side stays put.
  const o = sideOut(item, side);
  return clampOnWall(brain, {
    ...item,
    crop,
    size,
    u: item.u - (o.u * ok) / 2,
    v: item.v - (o.v * ok) / 2,
  });
}
