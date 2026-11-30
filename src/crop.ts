/**
 * Geometry of the crop frame, which can be rotated over the photo (like Canva / the Photos app).
 * A `Frame` is in source-image pixels: center, size, and rotation (radians, clockwise on screen).
 * The item keeps it as a `Crop` (fractions of the image + rot) so older brains stay valid.
 */
import { Crop } from './types';

export type Frame = { cx: number; cy: number; w: number; h: number; rot: number };

type Sized = { crop: Crop; imgW: number; imgH: number };

export const frameOf = ({ crop, imgW, imgH }: Sized): Frame => ({
  cx: (crop.x + crop.w / 2) * imgW,
  cy: (crop.y + crop.h / 2) * imgH,
  w: crop.w * imgW,
  h: crop.h * imgH,
  rot: crop.rot ?? 0,
});

export const cropOf = (f: Frame, imgW: number, imgH: number): Crop => ({
  x: (f.cx - f.w / 2) / imgW,
  y: (f.cy - f.h / 2) / imgH,
  w: f.w / imgW,
  h: f.h / imgH,
  rot: f.rot,
});

/** Frame-local point (origin at the center, axes along the frame) → image pixels. */
export function toImage(f: Frame, lx: number, ly: number): [number, number] {
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  return [f.cx + lx * c - ly * s, f.cy + lx * s + ly * c];
}

/** Image pixels → frame-local point. */
export function toFrame(f: Frame, x: number, y: number): [number, number] {
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const dx = x - f.cx;
  const dy = y - f.cy;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Corners in image pixels: top-left, top-right, bottom-right, bottom-left. */
export const frameCorners = (f: Frame) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => toImage(f, (sx * f.w) / 2, (sy * f.h) / 2));

/** True when the whole frame lies on the photo (never any blank around the picture). */
export const frameInside = (f: Frame, imgW: number, imgH: number, eps = 0.5) =>
  frameCorners(f).every(([x, y]) => x >= -eps && y >= -eps && x <= imgW + eps && y <= imgH + eps);

/**
 * Shrinks a frame around its center until it fits on the photo (rotating a frame makes its
 * corners stick out). Keeps the ratio, never grows it.
 */
export function fitInside(f: Frame, imgW: number, imgH: number): Frame {
  const cx = Math.min(imgW, Math.max(0, f.cx));
  const cy = Math.min(imgH, Math.max(0, f.cy));
  let k = 1;
  for (const [x, y] of frameCorners({ ...f, cx: 0, cy: 0 })) {
    if (x > 0) k = Math.min(k, (imgW - cx) / x);
    if (x < 0) k = Math.min(k, cx / -x);
    if (y > 0) k = Math.min(k, (imgH - cy) / y);
    if (y < 0) k = Math.min(k, cy / -y);
  }
  k = Math.max(0, k);
  return { ...f, cx, cy, w: f.w * k, h: f.h * k };
}
