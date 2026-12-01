/**
 * The globe as a GPU program (Skia runtime shader), the way map engines draw globes:
 * the land is drawn ONCE, flat (equirectangular), into a texture; then for every pixel of the
 * disc the GPU finds which point of the sphere it shows (inverse orthographic projection) and
 * reads the texture there. Turning or zooming only changes 5 numbers: nothing is recomputed on
 * the CPU while the globe moves.
 */
import { geoEquirectangular, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';

/** Size of the flat land texture (equirectangular: 2:1). */
export const TEX_W = 4096;
export const TEX_H = 2048;

/** SVG path of all the land, flat (cut properly at the date line by d3). */
export function flatLandPath(): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const land = feature(landTopo as any, (landTopo as any).objects.land) as any;
  const proj = geoEquirectangular()
    .scale(TEX_W / (2 * Math.PI))
    .translate([TEX_W / 2, TEX_H / 2])
    .precision(0.5);
  return geoPath(proj).digits(1)(land) ?? '';
}

/**
 * For each pixel: inside the disc? which lon/lat? land or sea (from the texture)? plus the
 * graticule (every 20°) and a 1-pixel soft edge. Colors and view come in as uniforms.
 */
export const GLOBE_SKSL = `
uniform shader land;
uniform float2 center;
uniform float radius;
uniform float lon0;
uniform float lat0;
uniform float2 texSize;
uniform half4 ocean;
uniform half4 ground;
uniform half4 grid;

const float PI = 3.14159265;

half4 main(float2 p) {
  float2 q = (p - center) / radius;
  float rr = dot(q, q);
  if (rr >= 1.0) return half4(0);
  float depth = sqrt(1.0 - rr);
  // View space: q.x to the right, -q.y up, depth towards you. Undo the tilt, then the turn.
  float y1 = q.x;
  float z2 = -q.y;
  float cl = cos(lat0);
  float sl = sin(lat0);
  float x1 = depth * cl - z2 * sl;
  float z = depth * sl + z2 * cl;
  float co = cos(lon0);
  float so = sin(lon0);
  float x = x1 * co - y1 * so;
  float y = x1 * so + y1 * co;
  float lon = atan(y, x);
  float lat = asin(clamp(z, -1.0, 1.0));
  float2 uv = float2((lon / PI + 1.0) * 0.5 * texSize.x, (0.5 - lat / PI) * texSize.y);
  float m = land.eval(uv).a;
  half4 col = mix(ocean, ground, half(smoothstep(0.3, 0.7, m)));
  // Graticule: thin lines every 20 degrees, about 0.7 px wide wherever they are.
  float degPerPx = 57.2958 / (radius * max(depth, 0.15));
  float lonDeg = lon * 57.2958;
  float latDeg = lat * 57.2958;
  float dLon = abs(fract(lonDeg / 20.0 + 0.5) - 0.5) * 20.0 * cos(lat);
  float dLat = abs(fract(latDeg / 20.0 + 0.5) - 0.5) * 20.0;
  if (abs(latDeg) > 80.0) dLon = 1e3;
  if (abs(latDeg) > 70.5) dLat = 1e3;
  float line = 1.0 - smoothstep(0.0, 0.7, min(dLon, dLat) / degPerPx);
  // Fainter towards the edge, where the lines get squeezed.
  col = mix(col, grid, half(line * (1.0 - smoothstep(0.3, 0.7, m)) * 0.9 * smoothstep(0.0, 0.35, depth)));
  // Soft 1-pixel edge of the disc.
  float edge = clamp((1.0 - sqrt(rr)) * radius, 0.0, 1.0);
  return col * half(edge);
}
`;
