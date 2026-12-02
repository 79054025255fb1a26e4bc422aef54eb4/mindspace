/**
 * The 2.5D engine (src/scene.ts): the box, its faces, the projection, and how images are
 * placed, clamped and drawn. These are the rules every gesture relies on.
 */
import {
  cameraFor,
  clampOnWall,
  EYE,
  inQuad,
  itemCorners,
  itemPoint,
  posterMinDepth,
  posterNeedsPieces,
  posterQuad,
  project,
  quadMatrix,
  screenToWall,
  snapToEdges,
  tileQuad,
  viewParams,
  wallBasis,
} from '../scene';
import { roomDims } from '../types';
import { brainOf, cross, itemOn, rng, SIZES, WALLS } from './helpers';

const view = viewParams(390, 488);
const center = { yaw: 0, pitch: 0, x: 0, y: EYE, z: 0 };

/** Is a world point inside the box (with a small tolerance)? */
const inBox = (size: 'S' | 'M' | 'L', p: number[], eps = 1e-6) => {
  const { w, h, d } = roomDims[size];
  return (
    Math.abs(p[0]) <= w / 2 + eps &&
    p[1] >= -eps &&
    p[1] <= h + eps &&
    Math.abs(p[2]) <= d / 2 + eps
  );
};

describe('faces of the box', () => {
  test.each(SIZES.flatMap((s) => WALLS.map((w) => [s, w] as const)))(
    '%s %s: right × up = normal (never seen mirrored), normal points inside',
    (size, wall) => {
      const b = wallBasis(brainOf(size), wall);
      const n = cross(b.right, b.up);
      n.forEach((x, i) => expect(x).toBeCloseTo(b.normal[i], 9));
      const inside = b.origin.map((x, i) => x + b.normal[i] * 0.1);
      expect(inBox(size, inside)).toBe(true);
    }
  );
});

describe('projection', () => {
  test('a point straight ahead lands in the middle of the screen', () => {
    const p = project(view, center, 0, EYE, -3)!;
    expect(p.x).toBeCloseTo(view.cx, 6);
    expect(p.y).toBeCloseTo(view.cy, 6);
  });

  test('a point behind you is not drawn', () => {
    expect(project(view, center, 0, EYE, 3)).toBeNull();
  });

  test('right is right and up is up', () => {
    const p = project(view, center, 1, EYE + 1, -3)!;
    expect(p.x).toBeGreaterThan(view.cx);
    expect(p.y).toBeLessThan(view.cy);
  });
});

describe('finger → wall (screenToWall) is the inverse of the projection', () => {
  const rand = rng(7);
  const cases: [string, number][] = [];
  for (const size of SIZES) for (const wall of WALLS) cases.push([`${size} ${wall}`, cases.length]);

  test.each(cases)('%s', (_, k) => {
    const size = SIZES[Math.floor(k / WALLS.length)];
    const wall = WALLS[k % WALLS.length];
    const brain = brainOf(size);
    const b = wallBasis(brain, wall);
    let checked = 0;
    for (let i = 0; i < 400 && checked < 20; i++) {
      const u = (rand() * 2 - 1) * b.hu * 0.95;
      const v = b.v0 + (b.v1 - b.v0) * (0.03 + rand() * 0.94);
      // The point of the face itself (posters sit 1 cm off it, so not their center).
      const p = [0, 1, 2].map((i) => b.origin[i] + b.right[i] * u + b.up[i] * v);
      const cam = cameraFor(
        { yaw: rand() * Math.PI * 2, pitch: (rand() * 2 - 1) * 1.1, dolly: (rand() * 2 - 1) * 0.5 },
        { x: 0, y: 0 },
        brain
      );
      const s = project(view, cam, p[0], p[1], p[2]);
      if (!s || s.x < 0 || s.x > view.w || s.y < 0 || s.y > view.h) continue;
      const hit = screenToWall(brain, view, cam, s.x, s.y)!;
      expect(hit.wall).toBe(wall);
      expect(hit.u).toBeCloseTo(u, 5);
      expect(hit.v).toBeCloseTo(v, 5);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('images always stay entirely on their face', () => {
  const rand = rng(3);
  test.each(SIZES.flatMap((s) => WALLS.map((w) => [s, w] as const)))('%s %s', (size, wall) => {
    const brain = brainOf(size);
    for (let i = 0; i < 60; i++) {
      const it = clampOnWall(
        brain,
        itemOn(wall, (rand() * 2 - 1) * 8, (rand() * 2 - 1) * 8, {
          size: 0.2 + rand() * 6, // even far too big
          angle: rand() * Math.PI * 2,
          imgW: 400 + rand() * 2000,
        })
      );
      for (const c of itemCorners(brain, it)) expect(inBox(size, c)).toBe(true);
      // Clamping again changes nothing.
      expect(clampOnWall(brain, it)).toEqual(it);
    }
  });
});

describe('corner magnet (snapToEdges)', () => {
  const brain = brainOf('M');
  const b = wallBasis(brain, 'north');

  test('an image close to a corner is pulled right into it', () => {
    const near = clampOnWall(brain, itemOn('north', b.hu - 0.45, 0.45));
    const snapped = snapToEdges(brain, near);
    const xs = itemCorners(brain, snapped).map((c) => c[0]);
    const ys = itemCorners(brain, snapped).map((c) => c[1]);
    expect(Math.max(...xs)).toBeCloseTo(b.hu - 0.01, 6); // flush with the side wall
    expect(Math.min(...ys)).toBeCloseTo(0.01, 6); // flush with the floor
  });

  test('an image in the middle of the wall does not move', () => {
    const mid = clampOnWall(brain, itemOn('north', 0, 1.5));
    expect(snapToEdges(brain, mid)).toBe(mid);
  });
});

describe('perspective warp (quadMatrix)', () => {
  /** Applies the CSS matrix3d (column-major) to a point of the bw×bh view. */
  const apply = (m: number[], x: number, y: number) => {
    const w = m[3] * x + m[7] * y + m[15];
    return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
  };

  test('the view corners land exactly on the projected corners', () => {
    const brain = brainOf('M');
    const cam = cameraFor({ yaw: 0.5, pitch: 0.2, dolly: 0.3 }, { x: 0, y: 0 }, brain);
    const q = posterQuad(view, cam, brain, itemOn('north', 1.2, 1.6, { angle: 0.3 }))!;
    expect(q).not.toBeNull();
    const m = quadMatrix(q, 360, 360)!;
    const corners = [
      [0, 0],
      [360, 0],
      [360, 360],
      [0, 360],
    ];
    corners.forEach(([x, y], i) => {
      const p = apply(m, x, y);
      expect(p.x).toBeCloseTo(q[i].x, 4);
      expect(p.y).toBeCloseTo(q[i].y, 4);
    });
  });

  test('a flat (degenerate) quad gives no matrix', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    ];
    expect(quadMatrix(line, 10, 10)).toBeNull();
  });

  test('inQuad finds points inside a quad only', () => {
    const q = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(inQuad(q, 5, 5)).toBe(true);
    expect(inQuad(q, 15, 5)).toBe(false);
  });
});

describe('camera', () => {
  test.each(SIZES)('%s: walking never goes through the walls', (size) => {
    const brain = brainOf(size);
    const { w, d } = roomDims[size];
    for (const yaw of [0, 1, 2, 3, 4, 5]) {
      const c = cameraFor({ yaw, pitch: 0, dolly: 50 }, { x: 50, y: 0 }, brain);
      expect(Math.abs(c.x)).toBeLessThan(w / 2);
      expect(Math.abs(c.z)).toBeLessThan(d / 2);
    }
  });
});

describe('images that pass over your head are drawn in pieces', () => {
  const brain = brainOf('S');
  // A big image on the ceiling, right above you, reaching behind you.
  const over = itemOn('ceiling', 0, -0.4, { size: 2.2, angle: 0.3 });
  const ahead = cameraFor({ yaw: 0, pitch: 0.35, dolly: 0 }, { x: 0, y: 0 }, brain);

  test('itemPoint at the 4 corners is exactly itemCorners', () => {
    const c = itemCorners(brain, over);
    const f = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    f.forEach(([fx, fy], i) =>
      itemPoint(brain, over, 1, fx, fy).forEach((x, k) => expect(x).toBeCloseTo(c[i][k], 9))
    );
  });

  test('a corner behind you: the whole image cannot be drawn in one piece…', () => {
    expect(posterMinDepth(ahead, brain, over)).toBeLessThan(0);
    expect(posterQuad(view, ahead, brain, over)).toBeNull();
  });

  test('…but the pieces in front of you can', () => {
    let shown = 0;
    const n = 6;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (tileQuad(view, ahead, brain, over, 1, c / n, r / n, (c + 1) / n, (r + 1) / n)) shown++;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(n * n);
  });

  test('the whole image as one piece is the same as posterQuad', () => {
    const wall = itemOn('north', 0, 1.6);
    const a = posterQuad(view, center, brain, wall)!;
    const b = tileQuad(view, center, brain, wall, 1, 0, 0, 1, 1)!;
    a.forEach((p, i) => {
      expect(b[i].x).toBeCloseTo(p.x, 6);
      expect(b[i].y).toBeCloseTo(p.y, 6);
    });
  });
});

describe('only images partly behind you AND on screen are drawn in pieces', () => {
  const brain = brainOf('M');
  // A full room: 3 images per wall, plus floor and ceiling.
  const full = [
    ...(['north', 'east', 'south', 'west'] as const).flatMap((w) =>
      [-1.5, 0, 1.5].map((u) => itemOn(w, u, 1.6, { size: 0.9 }))
    ),
    itemOn('floor', 0, 0.5, { size: 1.4 }),
    itemOn('ceiling', 0, -0.4, { size: 2.2 }),
  ];

  test.each([
    [0, 0],
    [1, 0],
    [2.5, 0.3],
    [0, 1.1],
    [0, -1.1],
  ])('yaw %s, pitch %s: a few images at most', (yaw, pitch) => {
    const cam = cameraFor({ yaw, pitch, dolly: 0 }, { x: 0, y: 0 }, brain);
    const n = full.filter((it) => posterNeedsPieces(view, cam, brain, it, 0.6)).length;
    expect(n).toBeLessThanOrEqual(3);
  });

  test('turning from the middle of the room, wall images are never drawn in pieces', () => {
    for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.1) {
      const cam = cameraFor({ yaw, pitch: 0, dolly: 0 }, { x: 0, y: 0 }, brain);
      const walls = full.filter((it) => it.wall !== 'floor' && it.wall !== 'ceiling');
      expect(walls.filter((it) => posterNeedsPieces(view, cam, brain, it, 0.6))).toHaveLength(0);
    }
  });

  test('an image entirely behind you is never drawn in pieces', () => {
    const cam = cameraFor({ yaw: 0, pitch: 0, dolly: 0 }, { x: 0, y: 0 }, brain);
    expect(posterNeedsPieces(view, cam, brain, itemOn('south', 0, 1.6), 0.6)).toBe(false);
  });

  test('the image over your head, seen from below, is', () => {
    const cam = cameraFor({ yaw: 0, pitch: 0.35, dolly: 0 }, { x: 0, y: 0 }, brain);
    expect(
      posterNeedsPieces(view, cam, brain, itemOn('ceiling', 0, -0.4, { size: 2.2 }), 0.6)
    ).toBe(true);
  });
});
