/** Crop frame geometry (src/crop.ts): rotation, conversions, and never going past the photo. */
import { cropOf, fitInside, frameInside, frameOf, toFrame, toImage } from '../crop';
import { rng } from './helpers';

describe('crop frame', () => {
  test('crop → frame → crop gives the same crop', () => {
    const crop = { x: 0.1, y: 0.2, w: 0.5, h: 0.3, rot: 0.4 };
    const back = cropOf(frameOf({ crop, imgW: 1600, imgH: 900 }), 1600, 900);
    (['x', 'y', 'w', 'h', 'rot'] as const).forEach((k) => expect(back[k]).toBeCloseTo(crop[k], 9));
  });

  test('toFrame undoes toImage', () => {
    const f = { cx: 300, cy: 200, w: 200, h: 100, rot: 0.7 };
    const [x, y] = toImage(f, 30, -20);
    const [lx, ly] = toFrame(f, x, y);
    expect(lx).toBeCloseTo(30, 9);
    expect(ly).toBeCloseTo(-20, 9);
  });

  test('fitInside always ends on the photo, keeps the ratio, never grows', () => {
    const rand = rng(11);
    for (let i = 0; i < 300; i++) {
      const imgW = 500 + rand() * 2000;
      const imgH = 500 + rand() * 2000;
      const f = {
        cx: rand() * imgW,
        cy: rand() * imgH,
        w: 50 + rand() * imgW,
        h: 50 + rand() * imgH,
        rot: rand() * Math.PI * 2,
      };
      const g = fitInside(f, imgW, imgH);
      expect(frameInside(g, imgW, imgH)).toBe(true);
      expect(g.w / g.h).toBeCloseTo(f.w / f.h, 6);
      expect(g.w).toBeLessThanOrEqual(f.w + 1e-9);
    }
  });
});
