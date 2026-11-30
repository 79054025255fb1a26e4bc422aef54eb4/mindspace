import React, { useRef } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Camera, CLOUDS, columnAz, elevToY, hillFar, hillNear, projectDir, SUN, View } from '../scene';

let counter = 0;

/** The 360° Frutiger Aero backdrop: blue sky, sun with lens flare, puffy clouds, glossy green hills. */
export function AeroSky({ v, cam }: { v: View; cam: Camera }) {
  // Gradient ids must be unique per instance (several skies can be on screen in the feed).
  const id = useRef(`aero${counter++}`).current;
  const horizon = elevToY(v, cam, 0);

  const hillPath = (fn: (az: number) => number) => {
    let d = '';
    const step = 8;
    for (let sx = -step; sx <= v.w + step; sx += step) {
      const y = elevToY(v, cam, fn(columnAz(v, cam, sx)));
      d += `${d ? 'L' : 'M'}${sx.toFixed(1)},${y.toFixed(1)}`;
    }
    const line = d;
    d += `L${v.w + step},${v.h + 20}L${-step},${v.h + 20}Z`;
    return { fill: d, line };
  };
  const far = hillPath(hillFar);
  const near = hillPath(hillNear);

  const sun = projectDir(v, cam, SUN.az, SUN.elev);
  const sunVisible = sun && sun.x > -v.f && sun.x < v.w + v.f && sun.y > -v.f && sun.y < v.h + v.f;

  return (
    <Svg width={v.w} height={v.h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`${id}sky`} x1="0" y1={horizon - v.f * 1.5} x2="0" y2={horizon} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#0B5CC2" />
          <Stop offset="0.45" stopColor="#2E9BEA" />
          <Stop offset="0.82" stopColor="#8FD3F7" />
          <Stop offset="1" stopColor="#E2F7FF" />
        </LinearGradient>
        <LinearGradient id={`${id}far`} x1="0" y1={horizon - v.f * 0.1} x2="0" y2={horizon + v.f * 0.05} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#B6E88A" />
          <Stop offset="1" stopColor="#7CCB58" />
        </LinearGradient>
        <LinearGradient id={`${id}near`} x1="0" y1={horizon - v.f * 0.06} x2="0" y2={v.h} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#6FD14F" />
          <Stop offset="0.35" stopColor="#3FAE3F" />
          <Stop offset="1" stopColor="#1F7F36" />
        </LinearGradient>
        <RadialGradient id={`${id}sun`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <Stop offset="0.2" stopColor="#FFFDE8" stopOpacity="0.85" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${id}cloud`} cx="50%" cy="40%" r="55%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity="0.9" />
          <Stop offset="1" stopColor="#DDF1FF" stopOpacity="0" />
        </RadialGradient>
      </Defs>

      <Rect x={0} y={0} width={v.w} height={v.h} fill={`url(#${id}sky)`} />

      {sunVisible && sun && (
        <G>
          <Circle cx={sun.x} cy={sun.y} r={v.f * 0.45} fill={`url(#${id}sun)`} opacity={0.55} />
          <Circle cx={sun.x} cy={sun.y} r={v.f * 0.09} fill={`url(#${id}sun)`} />
          <Circle cx={sun.x} cy={sun.y} r={v.f * 0.028} fill="#FFFFFF" />
        </G>
      )}

      {CLOUDS.map((c, i) => {
        const p = projectDir(v, cam, c.az, c.elev);
        if (!p) return null;
        const s = v.f * c.size;
        if (p.x < -s * 2 || p.x > v.w + s * 2) return null;
        return (
          <G key={i} transform={`translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`} opacity={0.95}>
            <Ellipse cx={0} cy={0} rx={s} ry={s * 0.42} fill={`url(#${id}cloud)`} />
            <Ellipse cx={-s * 0.45} cy={-s * 0.12} rx={s * 0.5} ry={s * 0.36} fill={`url(#${id}cloud)`} />
            <Ellipse cx={s * 0.35} cy={-s * 0.2} rx={s * 0.55} ry={s * 0.42} fill={`url(#${id}cloud)`} />
            <Ellipse cx={0} cy={-s * 0.38} rx={s * 0.4} ry={s * 0.34} fill={`url(#${id}cloud)`} />
          </G>
        );
      })}

      <Path d={far.fill} fill={`url(#${id}far)`} />
      <Path d={near.fill} fill={`url(#${id}near)`} />
      {/* Glossy rim on the near hills. */}
      <Path d={near.line} stroke="rgba(255,255,255,0.55)" strokeWidth={1.5} fill="none" />

      {/* Lens flare: a few soft discs along the line from the sun through the center. */}
      {sunVisible && sun && sun.x > 0 && sun.x < v.w && sun.y > 0 && sun.y < v.h &&
        [0.35, 0.6, 0.85].map((t, i) => (
          <Circle
            key={i}
            cx={sun.x + (v.cx - sun.x) * t * 2}
            cy={sun.y + (v.cy - sun.y) * t * 2}
            r={v.f * [0.025, 0.045, 0.02][i]}
            fill={['#FFFFFF', '#BDEBFF', '#FFF6C2'][i]}
            opacity={[0.25, 0.14, 0.22][i]}
          />
        ))}
    </Svg>
  );
}
