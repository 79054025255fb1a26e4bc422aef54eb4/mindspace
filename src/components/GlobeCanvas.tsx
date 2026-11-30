import { Canvas, Circle, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import React from 'react';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import { GlobeView, GRATICULE, LAND, shapePath } from '../globe';
import { Palette } from '../theme';

export type GlobeCanvasProps = {
  view: SharedValue<GlobeView>;
  zoom: SharedValue<number>;
  width: number;
  height: number;
  baseR: number;
  cx: number;
  cy: number;
  colors: Palette;
};

/**
 * The globe drawn by Skia, on the GPU (like real map engines: vector shapes tessellated by the
 * graphics card), from paths built on the UI thread. The SVG version redrew the whole map with
 * the CPU every frame: this was what made the globe lag.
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
  // Only what can be on screen is computed (from the globe's center to the farthest corner).
  const half = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
  const r = useDerivedValue(() => baseR * zoom.value);
  const atmo = useDerivedValue(() => baseR * zoom.value * 1.075);
  const land = useDerivedValue(() => {
    const z = zoom.value;
    // Far away, nobody sees the details (and they cost frames).
    const shape = z < 1.8 ? LAND.far : z < 4 ? LAND.mid : LAND.full;
    return (
      Skia.Path.MakeFromSVGString(shapePath(view.value, shape, true, { half })) ?? Skia.Path.Make()
    );
  });
  const grid = useDerivedValue(
    () =>
      Skia.Path.MakeFromSVGString(shapePath(view.value, GRATICULE, false, { half })) ??
      Skia.Path.Make()
  );

  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      {/* Soft atmosphere around the globe. */}
      <Circle cx={cx} cy={cy} r={atmo}>
        <RadialGradient
          c={vec(cx, cy)}
          r={atmo}
          colors={[
            'rgba(157,180,255,0)',
            'rgba(157,180,255,0)',
            'rgba(157,180,255,0.35)',
            'rgba(157,180,255,0)',
          ]}
          positions={[0, 0.9, 0.93, 1]}
        />
      </Circle>
      <Circle cx={cx} cy={cy} r={r} color={colors.ocean} />
      <Path path={grid} style="stroke" strokeWidth={0.6} color={colors.graticule} />
      <Path path={land} fillType="evenOdd" color={colors.land} />
      <Path path={land} style="stroke" strokeWidth={0.6} color={colors.landEdge} />
    </Canvas>
  );
}
