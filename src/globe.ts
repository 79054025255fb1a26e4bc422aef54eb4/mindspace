/**
 * The globe of the "Monde" screen, computed on the UI thread (Reanimated worklets).
 *
 * The coastlines are prepared once (unit vectors on the sphere, three levels of detail). Every
 * frame, a worklet turns them with the view, projects them (orthographic) and cuts them at the
 * horizon, then writes SVG paths: no React render, no JS thread while the globe moves.
 */
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';

type Ring = [number, number][];

/**
 * A shape ready for the UI thread: flat x,y,z unit vectors, where each ring starts, and for each
 * ring a "cap" (center direction x,y,z + angular radius) to skip rings that are off screen.
 */
export type Shape = { xyz: number[]; starts: number[]; caps: number[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const land = feature(landTopo as any, (landTopo as any).objects.land) as any;

/** Douglas–Peucker on a closed ring (degrees). Rings that collapse are dropped. */
function simplifyRing(ring: Ring, tol: number): Ring | null {
  if (ring.length <= 4 || tol <= 0) return ring;
  const keep = new Uint8Array(ring.length);
  // A closed ring starts and ends on the same point: split it at the point farthest from the
  // start first, otherwise every distance to the (empty) first segment is 0 and all is lost.
  let split = 1;
  for (let i = 1; i < ring.length - 1; i++)
    if (
      Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) >
      Math.hypot(ring[split][0] - ring[0][0], ring[split][1] - ring[0][1])
    )
      split = i;
  keep[0] = keep[split] = keep[ring.length - 1] = 1;
  const stack: [number, number][] = [
    [0, split],
    [split, ring.length - 1],
  ];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = ring[a];
    const [bx, by] = ring[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let far = -1;
    let best = tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i];
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : null;
}

const RAD = Math.PI / 180;
const toShape = (rings: Ring[]): Shape => {
  const xyz: number[] = [];
  const starts: number[] = [];
  for (const r of rings) {
    starts.push(xyz.length / 3);
    for (const [lon, lat] of r) {
      const cl = Math.cos(lat * RAD);
      xyz.push(cl * Math.cos(lon * RAD), cl * Math.sin(lon * RAD), Math.sin(lat * RAD));
    }
  }
  starts.push(xyz.length / 3);
  // Bounding cap of each ring: average direction, and the widest angle from it.
  const caps: number[] = [];
  for (let k = 0; k < starts.length - 1; k++) {
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (let i = starts[k]; i < starts[k + 1]; i++) {
      mx += xyz[i * 3];
      my += xyz[i * 3 + 1];
      mz += xyz[i * 3 + 2];
    }
    const n = Math.hypot(mx, my, mz) || 1;
    mx /= n;
    my /= n;
    mz /= n;
    let ang = 0;
    for (let i = starts[k]; i < starts[k + 1]; i++) {
      const dot = mx * xyz[i * 3] + my * xyz[i * 3 + 1] + mz * xyz[i * 3 + 2];
      ang = Math.max(ang, Math.acos(Math.max(-1, Math.min(1, dot))));
    }
    caps.push(mx, my, mz, ang);
  }
  return { xyz, starts, caps };
};

const allRings = (): Ring[] =>
  (land.features ?? [land]).flatMap(
    (f: { geometry: { type: string; coordinates: Ring[][] | Ring[] } }) =>
      (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat()
  ) as Ring[];

const landLevel = (tol: number) =>
  toShape(
    allRings()
      .map((r) => simplifyRing(r, tol))
      .filter(Boolean) as Ring[]
  );

/**
 * Coastlines: far (whole globe), mid, full detail (city zoom). Built on first use only: the
 * phones draw the globe with a GPU shader (globeShader.ts) and never need them.
 */
let land_: { far: Shape; mid: Shape; full: Shape } | null = null;
export const getLand = () =>
  (land_ ??= { far: landLevel(0.7), mid: landLevel(0.25), full: landLevel(0) });

/** Meridians every 20° and parallels every 20°, sampled every 5° (open lines). */
export const GRATICULE: Shape = toShape([
  ...Array.from({ length: 18 }, (_, i) =>
    Array.from({ length: 33 }, (__, j) => [i * 20 - 180, -80 + j * 5] as [number, number])
  ),
  ...Array.from({ length: 8 }, (_, i) =>
    Array.from({ length: 73 }, (__, j) => [-180 + j * 5, -70 + i * 20] as [number, number])
  ),
]);

/** Where a person's point sits on the sphere. */
export const unit = (lon: number, lat: number): [number, number, number] => {
  const cl = Math.cos(lat * RAD);
  return [cl * Math.cos(lon * RAD), cl * Math.sin(lon * RAD), Math.sin(lat * RAD)];
};

/**
 * The view: which point faces you (lon0, lat0, degrees), the globe's radius and center on
 * screen. A point is returned as [screenX, screenY, depth]; depth > 0 = facing you.
 */
export type GlobeView = { lon0: number; lat0: number; r: number; cx: number; cy: number };

export function project(v: GlobeView, x: number, y: number, z: number): [number, number, number] {
  'worklet';
  const lo = v.lon0 * RAD;
  const la = v.lat0 * RAD;
  // Turn the globe so (lon0, lat0) faces you: around the poles, then tilt.
  const x1 = x * Math.cos(lo) + y * Math.sin(lo);
  const y1 = -x * Math.sin(lo) + y * Math.cos(lo);
  const depth = x1 * Math.cos(la) + z * Math.sin(la);
  const z2 = -x1 * Math.sin(la) + z * Math.cos(la);
  return [v.cx + v.r * y1, v.cy - v.r * z2, depth];
}

const f1 = (n: number) => {
  'worklet';
  return Math.round(n * 10) / 10;
};

/**
 * SVG path of a shape seen from the view, cut at the horizon. Closed shapes (land) follow the
 * globe's edge between where they leave and come back, so they stay filled correctly.
 */
export function shapePath(
  v: GlobeView,
  s: Shape,
  closed: boolean,
  /** Half the screen's diagonal and its center offset: only what can be on screen is drawn. */
  screen?: { half: number }
): string {
  'worklet';
  let d = '';
  const { xyz, starts, caps } = s;
  // The part of the sphere that can be on screen: a cap around the point facing you. Zoomed in
  // on a city it is a few degrees wide, so almost every coastline is skipped (like map tiles).
  const lo = v.lon0 * RAD;
  const la = v.lat0 * RAD;
  const vx = Math.cos(la) * Math.cos(lo);
  const vy = Math.cos(la) * Math.sin(lo);
  const vz = Math.sin(la);
  const viewAngle = screen && screen.half < v.r ? Math.asin(screen.half / v.r) : Math.PI / 2;
  for (let k = 0; k < starts.length - 1; k++) {
    const dot = vx * caps[k * 4] + vy * caps[k * 4 + 1] + vz * caps[k * 4 + 2];
    const away = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (away - caps[k * 4 + 3] > viewAngle) continue;
    const a = starts[k];
    const b = starts[k + 1];
    let started = false;
    let pen = false; // drawing (in front)
    let exitAngle = 0;
    /** Angle where a ring that starts behind first comes in front (to close it along the edge). */
    let firstEntry: number | null = null;
    let firstVisible = -1;
    let prev: [number, number, number] | null = null;
    let ring = '';
    for (let i = a; i < b; i++) {
      const p = project(v, xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]);
      const front = p[2] >= 0;
      if (prev && front !== prev[2] >= 0) {
        // Crossing the horizon: the point of the segment exactly on the edge of the globe.
        const t = prev[2] / (prev[2] - p[2]);
        const hx = prev[0] + (p[0] - prev[0]) * t - v.cx;
        const hy = prev[1] + (p[1] - prev[1]) * t - v.cy;
        const ang = Math.atan2(hy, hx);
        const ex = v.cx + v.r * Math.cos(ang);
        const ey = v.cy + v.r * Math.sin(ang);
        if (front) {
          // Coming back in front: for land, walk along the edge from where it left.
          if (closed && started) {
            let da = ang - exitAngle;
            while (da > Math.PI) da -= 2 * Math.PI;
            while (da < -Math.PI) da += 2 * Math.PI;
            const n = Math.ceil(Math.abs(da) / 0.15);
            for (let j = 1; j <= n; j++) {
              const aa = exitAngle + (da * j) / n;
              ring += `L${f1(v.cx + v.r * Math.cos(aa))} ${f1(v.cy + v.r * Math.sin(aa))}`;
            }
            ring += `L${f1(ex)} ${f1(ey)}`;
          } else {
            ring += `${started && closed ? 'L' : 'M'}${f1(ex)} ${f1(ey)}`;
            if (!started) firstEntry = ang;
            started = true;
          }
          pen = true;
        } else {
          ring += `L${f1(ex)} ${f1(ey)}`;
          exitAngle = ang;
          pen = false;
        }
      }
      if (front) {
        if (firstVisible < 0) firstVisible = i;
        ring += `${pen || (started && closed) ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`;
        started = true;
        pen = true;
      }
      prev = p;
    }
    // A closed ring that ends behind: back to where it first came in, along the edge.
    if (closed && started && !pen && firstEntry !== null) {
      let da = firstEntry - exitAngle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const n = Math.ceil(Math.abs(da) / 0.15);
      for (let j = 1; j <= n; j++) {
        const aa = exitAngle + (da * j) / n;
        ring += `L${f1(v.cx + v.r * Math.cos(aa))} ${f1(v.cy + v.r * Math.sin(aa))}`;
      }
    }
    if (started) d += closed ? `${ring}Z` : ring;
  }
  return d;
}
