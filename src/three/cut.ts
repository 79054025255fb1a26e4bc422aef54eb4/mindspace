import * as THREE from 'three';
import { CutShape, formatRatio, Item } from '../types';

export type Radii = { tl: number; tr: number; br: number; bl: number };

/** Corner radii for a cut shape in a w×h frame. Shared by the 2D preview and the 3D mesh. */
export function cornerRadii(shape: CutShape, w: number, h: number): Radii {
  const m = Math.min(w, h);
  switch (shape) {
    case 'rect':
      return { tl: 0, tr: 0, br: 0, bl: 0 };
    case 'rounded': {
      const r = m * 0.08;
      return { tl: r, tr: r, br: r, bl: r };
    }
    case 'round': {
      const r = m / 2;
      return { tl: r, tr: r, br: r, bl: r };
    }
    case 'arch': {
      const r = Math.min(w / 2, h);
      return { tl: r, tr: r, br: 0, bl: 0 };
    }
  }
}

/**
 * Flat mesh of the cut image, 1 unit tall, with UVs that reproduce the crop
 * exactly as shown in the 2D editor (cover fit, then zoom + offset).
 */
export function cutGeometry(item: Item): THREE.BufferGeometry {
  const a = formatRatio[item.format];
  const w = a;
  const h = 1;
  const r = cornerRadii(item.shape, w, h);
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -h / 2;
  const y1 = h / 2;

  const s = new THREE.Shape();
  s.moveTo(x0 + r.bl, y0);
  s.lineTo(x1 - r.br, y0);
  if (r.br) s.absarc(x1 - r.br, y0 + r.br, r.br, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r.tr);
  if (r.tr) s.absarc(x1 - r.tr, y1 - r.tr, r.tr, 0, Math.PI / 2, false);
  s.lineTo(x0 + r.tl, y1);
  if (r.tl) s.absarc(x0 + r.tl, y1 - r.tl, r.tl, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r.bl);
  if (r.bl) s.absarc(x0 + r.bl, y0 + r.bl, r.bl, Math.PI, 1.5 * Math.PI, false);

  const g = new THREE.ShapeGeometry(s, 32);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const ia = item.imgW / item.imgH;
  // Part of the image visible with a "cover" fit before zooming.
  const fx = Math.min(1, a / ia);
  const fy = Math.min(1, ia / a);
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i) / w; // -0.5..0.5
    const sy = pos.getY(i) / h; // -0.5..0.5, up
    uv.setXY(i, 0.5 + ((sx - item.x) / item.scale) * fx, 0.5 + ((sy + item.y) / item.scale) * fy);
  }
  uv.needsUpdate = true;
  return g;
}
