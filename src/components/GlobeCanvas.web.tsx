import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { SharedValue, useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { GEO_LABELS, GeoLabel, tierAlpha } from '../data/geoLabels';
import { getLand, GlobeView, GRATICULE, project, shapePath, unit } from '../globe';
import { Palette } from '../theme';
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
    <View style={{ width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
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
      {GEO_LABELS.map((l) => (
        <Label key={l.name} label={l} view={view} zoom={zoom} colors={colors} />
      ))}
    </View>
  );
}

/** A name on the map (web: one absolutely placed text, moved on the UI thread). */
function Label({
  label: l,
  view,
  zoom,
  colors,
}: {
  label: GeoLabel;
  view: SharedValue<GlobeView>;
  zoom: SharedValue<number>;
  colors: Palette;
}) {
  const [ux, uy, uz] = useMemo(() => unit(l.lon, l.lat), [l]);
  const style = useAnimatedStyle(() => {
    const a = tierAlpha(l.tier, zoom.value);
    const [x, y, depth] = project(view.value, ux, uy, uz);
    if (a === 0 || depth < 0.15)
      return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    return {
      opacity: a * Math.min(1, (depth - 0.15) * 5),
      // Countries centered on their point, cities to the right of their dot.
      transform: [{ translateX: l.tier === 0 ? x - 100 : x - 3 }, { translateY: y - 8 }],
    };
  });
  const country = l.tier === 0;
  return (
    <Animated.View style={[st.label, country && st.country, style]}>
      {!country && (
        <View style={[st.dot, { backgroundColor: colors.ink, borderColor: colors.halo }]} />
      )}
      <Animated.Text
        numberOfLines={1}
        style={[
          country ? st.countryText : st.cityText,
          {
            color: country ? colors.muted : colors.ink,
            textShadowColor: colors.halo,
            textShadowRadius: 3,
          },
        ]}
      >
        {country ? l.name.toUpperCase() : l.name}
      </Animated.Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  label: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  country: { width: 200, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, borderWidth: 1 },
  countryText: { fontSize: 10, fontWeight: '600', letterSpacing: 1.2 },
  cityText: { fontSize: 12, fontWeight: '600' },
});
