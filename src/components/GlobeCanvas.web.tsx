import React, { useMemo } from 'react';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { getLand, GRATICULE, shapePath } from '../globe';
import type { GlobeCanvasProps } from './GlobeCanvas';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Web version of the globe: SVG (Skia on the web would first download a few MB of CanvasKit,
 * slowing down shared links). Same paths, built by the same worklets.
 */
export function GlobeCanvas({
  view,
  zoom,
  width,
  height,
  baseR,
  cx,
  cy,
  colors,
}: GlobeCanvasProps) {
  const half = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
  const LAND = useMemo(() => getLand(), []);
  const landProps = useAnimatedProps(() => {
    const z = zoom.value;
    const shape = z < 1.8 ? LAND.far : z < 4 ? LAND.mid : LAND.full;
    return { d: shapePath(view.value, shape, true, { half }) };
  });
  const gridProps = useAnimatedProps(() => ({
    d: shapePath(view.value, GRATICULE, false, { half }),
  }));
  const oceanProps = useAnimatedProps(() => ({ r: baseR * zoom.value }));
  const atmoProps = useAnimatedProps(() => ({ r: baseR * zoom.value * 1.075 }));
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id="atmo" cx="50%" cy="50%" r="50%">
          <Stop offset="0.9" stopColor="#9DB4FF" stopOpacity="0" />
          <Stop offset="0.93" stopColor="#9DB4FF" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#9DB4FF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <AnimatedCircle cx={cx} cy={cy} animatedProps={atmoProps} fill="url(#atmo)" />
      <AnimatedCircle cx={cx} cy={cy} animatedProps={oceanProps} fill={colors.ocean} />
      <AnimatedPath
        animatedProps={gridProps}
        stroke={colors.graticule}
        strokeWidth={0.6}
        fill="none"
      />
      <AnimatedPath
        animatedProps={landProps}
        fill={colors.land}
        fillRule="evenodd"
        stroke={colors.landEdge}
        strokeWidth={0.6}
      />
    </Svg>
  );
}
