import {
  Canvas,
  Circle,
  drawAsImage,
  Fill,
  FilterMode,
  ImageShader,
  MipmapMode,
  Path,
  RadialGradient,
  Shader,
  Skia,
  SkImage,
  vec,
} from '@shopify/react-native-skia';
import React, { useEffect, useMemo, useState } from 'react';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import { GlobeView } from '../globe';
import { flatLandPath, GLOBE_SKSL, TEX_H, TEX_W } from '../globeShader';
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

/** The flat land texture: drawn once per app launch, shared by every mount. */
let texture: Promise<SkImage | null> | null = null;
const landTexture = () => {
  if (!texture) {
    const path = Skia.Path.MakeFromSVGString(flatLandPath());
    texture = path
      ? drawAsImage(<Path path={path} color="white" />, { width: TEX_W, height: TEX_H })
      : Promise.resolve(null);
  }
  return texture;
};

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
    landTexture().then((img) => alive && setTex(img));
    return () => {
      alive = false;
    };
  }, []);

  const ocean = useMemo(() => rgba(colors.ocean), [colors.ocean]);
  const ground = useMemo(() => rgba(colors.land), [colors.land]);
  const grid = useMemo(() => rgba(colors.graticule), [colors.graticule]);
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
    </Canvas>
  );
}
