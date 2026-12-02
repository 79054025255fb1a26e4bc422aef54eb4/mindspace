/** Handles on a placed image (src/resize.ts): corners = size, sides = crop. */
import { cropItem, scaleItem, sideDepth, sideOut } from '../resize';
import { itemCorners } from '../scene';
import { itemRatio } from '../types';
import { brainOf, itemOn } from './helpers';

const brain = brainOf('L');
const photo = { imgW: 2000, imgH: 1000 }; // landscape photo

describe('corner handles', () => {
  test('moving away from the center makes the image bigger, never stretched', () => {
    const it = itemOn('north', 0, 1.6, { ...photo, size: 0.8 });
    const big = scaleItem(brain, it, { u: 0.8, v: 2 }, { u: 1.2, v: 2.2 });
    expect(big.size).toBeGreaterThan(it.size);
    expect(itemRatio(big)).toBeCloseTo(itemRatio(it), 9);
  });
});

describe('side handles crop', () => {
  test.each([0, 0.4])('the opposite side stays put (tilt %s)', (angle) => {
    const it = itemOn('north', 0, 1.6, {
      ...photo,
      size: 1,
      angle,
      crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
    });
    for (const side of ['l', 'r', 't', 'b'] as const) {
      const out = cropItem(brain, it, side, 0.2);
      // The corners on the opposite side (in TL, TR, BR, BL order).
      const keep = { l: [1, 2], r: [0, 3], t: [2, 3], b: [0, 1] }[side];
      const a = itemCorners(brain, it);
      const b = itemCorners(brain, out);
      keep.forEach((i) => b[i].forEach((x, k) => expect(x).toBeCloseTo(a[i][k], 6)));
      // And the image really got smaller on that side.
      expect(out.crop.w * out.crop.h).toBeLessThan(it.crop.w * it.crop.h);
    }
  });

  test('pulling a side out brings back what was cropped, but never past the photo', () => {
    const it = itemOn('north', 0, 1.6, { ...photo, size: 1, crop: { x: 0.2, y: 0, w: 0.6, h: 1 } });
    const out = cropItem(brain, it, 'r', -5); // far too much
    expect(Math.abs(out.crop.x + out.crop.w - 1) * photo.imgW).toBeLessThan(0.6); // at the edge
    expect(out.crop.x).toBeCloseTo(0.2, 6);
  });

  test('a side cannot crop the image away entirely', () => {
    const it = itemOn('north', 0, 1.6, { ...photo, size: 1 });
    const out = cropItem(brain, it, 'l', 50);
    expect(out.crop.w).toBeGreaterThan(0.04);
  });

  test('a finger moving into the image through a side counts as positive', () => {
    const it = itemOn('north', 0, 1.6, { angle: 0.3 });
    const o = sideOut(it, 'r');
    const start = { u: 1, v: 1 };
    expect(sideDepth(it, 'r', start, { u: 1 - o.u * 0.1, v: 1 - o.v * 0.1 })).toBeCloseTo(0.1, 9);
  });
});
