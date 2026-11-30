import { CutShape } from './types';

export type Radii = { tl: number; tr: number; br: number; bl: number };

/** Corner radii for a cut shape in a w×h frame. Used by the editor and the scene, so both match. */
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
    default:
      // Unknown or missing shape (data from another version): straight corners, never a crash.
      return { tl: 0, tr: 0, br: 0, bl: 0 };
  }
}
