/**
 * The globe as a GPU program (Skia runtime shader), the way map engines draw globes:
 * the land is drawn ONCE, flat (equirectangular), into a texture; then for every pixel of the
 * disc the GPU finds which point of the sphere it shows (inverse orthographic projection) and
 * reads the texture there. Turning or zooming only changes 5 numbers: nothing is recomputed on
 * the CPU while the globe moves.
 */
import { geoEquirectangular, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import countriesTopo from 'world-atlas/countries-50m.json';

/** Size of the flat land texture (equirectangular: 2:1). */
export const TEX_W = 4096;
export const TEX_H = 2048;

/**
 * SVG paths of the land and of the borders between countries, flat (cut properly at the date
 * line by d3). 1:50m detail: about 11 texture pixels per degree, the 1:110m outlines looked
 * like blobs once zoomed in.
 */
export function flatMapPaths(): { land: string; borders: string } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const topo = countriesTopo as any;
  const proj = geoEquirectangular()
    .scale(TEX_W / (2 * Math.PI))
    .translate([TEX_W / 2, TEX_H / 2])
    .precision(0.3);
  const path = geoPath(proj).digits(1);
  return {
    land: path(feature(topo, topo.objects.countries)) ?? '',
    // Only the lines between two countries (not the coasts).
    borders: path(mesh(topo, topo.objects.countries, (a, b) => a !== b)) ?? '',
  };
}

/**
 * For each pixel: inside the disc? which lon/lat? land or sea (texture red channel), a border
 * (green channel)? plus the graticule (every 20°) and a 1-pixel soft edge. Colors and view
 * come in as uniforms.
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
uniform half4 border;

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
  half4 t = land.eval(uv);
  float m = t.r;
  half4 col = mix(ocean, ground, half(smoothstep(0.3, 0.7, m)));
  // Borders. How many screen pixels one texture pixel covers here: below 1 (whole globe) they
  // would be dotted noise, so they fade in as you zoom; magnified, the threshold rises to keep
  // them thin lines instead of thick blurry ones.
  float mag = radius * max(depth, 0.15) * PI / texSize.y;
  float lo = mix(0.25, 0.6, smoothstep(1.0, 5.0, mag));
  float b = smoothstep(lo, lo + 0.25, t.g) * smoothstep(0.55, 1.1, mag);
  col = mix(col, border, half(b * 0.85));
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
