import {
  Canvas,
  Circle,
  createPicture,
  drawAsImage,
  Fill,
  FilterMode,
  Group,
  ImageShader,
  matchFont,
  MipmapMode,
  PaintStyle,
  Path,
  Picture,
  RadialGradient,
  Shader,
  Skia,
  SkImage,
  vec,
} from '@shopify/react-native-skia';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import { GEO_LABELS, tierAlpha } from '../data/geoLabels';
import { GlobeView, project, unit } from '../globe';
import { flatMapPaths, GLOBE_SKSL, TEX_H, TEX_W } from '../globeShader';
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

const RAD = Math.PI / 180;

/** '#RRGGBB' → [r, g, b, a] in 0..1 (shader colors). */
const rgba = (hex: string): number[] => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
};

/**
 * The flat map texture, drawn once per app launch and shared by every mount: land in the red
 * channel, borders between countries in the green one (added, so they don't erase the land).
 */
let texture: Promise<SkImage | null> | null = null;
const landTexture = () => {
  if (!texture) {
    const paths = flatMapPaths();
    const land = Skia.Path.MakeFromSVGString(paths.land);
    const borders = Skia.Path.MakeFromSVGString(paths.borders);
    texture = land
      ? drawAsImage(
          <Group>
            <Path path={land} color="#FF0000" />
            {borders && (
              <Path
                path={borders}
                color="#00FF00"
                style="stroke"
                strokeWidth={1.1}
                blendMode="plus"
              />
            )}
          </Group>,
          { width: TEX_W, height: TEX_H }
        )
      : Promise.resolve(null);
  }
  return texture;
};

/** Each name on the map, ready for the UI thread: its point on the sphere and its text width. */
const LABEL_FONT = Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' });

/**
 * The globe, drawn the way map engines draw theirs: one GPU program (Skia runtime shader) that,
 * for each pixel of the disc, finds the point of the sphere it shows and reads a flat land
 * texture drawn once. Turning and zooming only change a few numbers: no geometry is rebuilt on
 * the CPU while the globe moves (that is what made the previous versions lag).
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
  const effect = useMemo(() => Skia.RuntimeEffect.Make(GLOBE_SKSL), []);
  const [tex, setTex] = useState<SkImage | null>(null);
  useEffect(() => {
    let alive = true;
    // A little after the first screen is up: building the map takes a few hundred ms of JS.
    const t = setTimeout(() => landTexture().then((img) => alive && setTex(img)), 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  const ocean = useMemo(() => rgba(colors.ocean), [colors.ocean]);
  const ground = useMemo(() => rgba(colors.land), [colors.land]);
  const grid = useMemo(() => rgba(colors.graticule), [colors.graticule]);
  const border = useMemo(() => rgba(colors.landEdge), [colors.landEdge]);

  // Names: countries in small spaced capitals, cities in bold with a dot. Measured once.
  const fonts = useMemo(
    () => ({
      country: matchFont({ fontFamily: LABEL_FONT, fontSize: 10, fontWeight: '600' }),
      city: matchFont({ fontFamily: LABEL_FONT, fontSize: 12, fontWeight: '600' }),
    }),
    []
  );
  const labels = useMemo(
    () =>
      GEO_LABELS.map((l) => {
        const text = l.tier === 0 ? l.name.toUpperCase() : l.name;
        const font = l.tier === 0 ? fonts.country : fonts.city;
        return { text, tier: l.tier, p: unit(l.lon, l.lat), w: font.measureText(text).width };
      }),
    [fonts]
  );
  const ink = colors.ink;
  const muted = colors.muted;
  const halo = colors.halo;
  const names = useDerivedValue(() =>
    createPicture(
      (canvas) => {
        const v = view.value;
        const z = zoom.value;
        const a0 = tierAlpha(0, z);
        const a1 = tierAlpha(1, z);
        const a2 = tierAlpha(2, z);
        if (a0 + a1 + a2 === 0) return;
        const fill = Skia.Paint();
        fill.setAntiAlias(true);
        const outline = Skia.Paint();
        outline.setAntiAlias(true);
        outline.setStyle(PaintStyle.Stroke);
        outline.setStrokeWidth(3);
        outline.setColor(Skia.Color(halo));
        for (let i = 0; i < labels.length; i++) {
          const l = labels[i];
          const a = l.tier === 0 ? a0 : l.tier === 1 ? a1 : a2;
          if (a === 0) continue;
          const [x, y, depth] = project(v, l.p[0], l.p[1], l.p[2]);
          // Hidden behind the globe, faded near its edge, skipped when off screen.
          if (depth < 0.15 || x < -150 || x > width + 150 || y < -20 || y > height + 20) continue;
          const alpha = a * Math.min(1, (depth - 0.15) * 5);
          const font = l.tier === 0 ? fonts.country : fonts.city;
          // Cities: a dot on the spot and the name beside it; countries: centered.
          const tx = l.tier === 0 ? x - l.w / 2 : x + 7;
          const ty = l.tier === 0 ? y + 4 : y + 4;
          fill.setColor(Skia.Color(l.tier === 0 ? muted : ink));
          fill.setAlphaf(alpha);
          outline.setAlphaf(alpha * 0.9);
          if (l.tier !== 0) {
            canvas.drawCircle(x, y, 3.5, outline);
            canvas.drawCircle(x, y, 2.5, fill);
          }
          canvas.drawText(l.text, tx, ty, outline, font);
          canvas.drawText(l.text, tx, ty, fill, font);
        }
      },
      { width, height }
    )
  );
  const uniforms = useDerivedValue(() => {
    const v = view.value;
    return {
      center: [cx, cy],
      radius: v.r,
      lon0: v.lon0 * RAD,
      lat0: v.lat0 * RAD,
      texSize: [TEX_W, TEX_H],
      ocean,
      ground,
      grid,
      border,
    };
  });
  const r = useDerivedValue(() => baseR * zoom.value);
  const atmo = useDerivedValue(() => baseR * zoom.value * 1.075);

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
      {effect && tex ? (
        <Fill>
          <Shader source={effect} uniforms={uniforms}>
            <ImageShader
              image={tex}
              tx="repeat"
              ty="clamp"
              fit="fill"
              rect={{ x: 0, y: 0, width: TEX_W, height: TEX_H }}
              // No mipmaps: at the globe's sizes the texture is never shrunk much, and building
              // mipmaps for a 4096 px texture can cost a lot on some GPUs.
              sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }}
            />
          </Shader>
        </Fill>
      ) : (
        // While the texture is being drawn (a fraction of a second at launch): the bare ocean.
        <Circle cx={cx} cy={cy} r={r} color={colors.ocean} />
      )}
      <Picture picture={names} />
    </Canvas>
  );
}
