import {
  Canvas,
  FilterMode,
  Group,
  Image,
  LinearGradient,
  MipmapMode,
  Path,
  RadialGradient,
  Rect,
  Shadow,
  Skia,
  SkPath,
  vec,
} from '@shopify/react-native-skia';
import React, { memo, useEffect, useMemo } from 'react';
import { Easing, SharedValue, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { cornerRadii, Radii } from '../../cut';
import {
  Camera,
  polygonScreen,
  POSTER_W,
  posterQuad,
  quadMatrix,
  roomFaces,
  segmentScreen,
  toMatrix3,
  View,
} from '../../scene';
import { Brain, formatRatio, Item, roomDims } from '../../types';
import { useSkiaImage } from './useSkiaImage';

/**
 * The brain drawn by Skia: the room and every image in one GPU canvas, redrawn on
 * the UI thread whenever the camera moves. Same geometry as the "views" renderer
 * (scene.ts), so both look the same.
 *
 * On the web this module may only be loaded once CanvasKit is ready (SkiaSceneHost).
 */

export type SkiaSceneProps = {
  v: View;
  cam: SharedValue<Camera>;
  brain: Brain;
  dragged: SharedValue<Item | null>;
  selectedId?: string | null;
  /** Images that just appeared and should pop in. */
  born: ReadonlySet<string>;
};

type V3 = [number, number, number];

/** Almost pure white faces, only nuanced enough for the room to read. */
const FACE = {
  ceiling: '#F9F9FA',
  north: '#FDFDFD',
  east: '#F8F8FA',
  south: '#FAFAFB',
  west: '#FCFCFD',
  floor: '#F3F4F6',
} as const;
const EDGE = 'rgba(20,30,60,0.045)';

/** Smooth when an image is far away or seen at an angle (no shimmering while you turn). */
const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };
/** Matrix used while an image is hidden: everything collapses to a point. */
const HIDDEN = [0, 0, 0, 0, 0, 0, 0, 0, 1];

/** A rectangle with its own radius at each corner, as a Skia path. */
function roundedPath(x: number, y: number, w: number, h: number, r: Radii): SkPath {
  return Skia.PathBuilder.Make()
    .addRRect({
      rect: { x, y, width: w, height: h },
      topLeft: { x: r.tl, y: r.tl },
      topRight: { x: r.tr, y: r.tr },
      bottomRight: { x: r.br, y: r.br },
      bottomLeft: { x: r.bl, y: r.bl },
    })
    .detach();
}

// ---------- Room ----------

function Face({ v, cam, pts, color, edge }: { v: View; cam: SharedValue<Camera>; pts: V3[]; color: string; edge?: boolean }) {
  // (Not Skia's usePathValue: it re-triggers itself and redraws every frame even when nothing moves.)
  const path = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const q = polygonScreen(v, cam.value, pts);
    if (q.length >= 3) {
      b.moveTo(q[0].x, q[0].y);
      for (let i = 1; i < q.length; i++) b.lineTo(q[i].x, q[i].y);
      b.close();
    }
    return b.detach();
  });
  return (
    <>
      <Path path={path} color={color} />
      {edge && <Path path={path} color={EDGE} style="stroke" strokeWidth={0.8} />}
    </>
  );
}

function Room({ v, cam, brain }: { v: View; cam: SharedValue<Camera>; brain: Brain }) {
  const geo = useMemo(() => {
    const faces = roomFaces(brain);
    const { w, h, d } = roomDims[brain.size];
    const y = 0.06;
    const pw = w * 0.4;
    const pd = d * 0.4;
    return {
      faces,
      strip: [
        [[-w / 2, y, -d / 2 + 0.001], [w / 2, y, -d / 2 + 0.001]],
        [[w / 2 - 0.001, y, -d / 2], [w / 2 - 0.001, y, d / 2]],
        [[w / 2, y, d / 2 - 0.001], [-w / 2, y, d / 2 - 0.001]],
        [[-w / 2 + 0.001, y, d / 2], [-w / 2 + 0.001, y, -d / 2]],
      ] as [V3, V3][],
      panel: [
        [-pw / 2, h - 0.001, -pd / 2],
        [pw / 2, h - 0.001, -pd / 2],
        [pw / 2, h - 0.001, pd / 2],
        [-pw / 2, h - 0.001, pd / 2],
      ] as V3[],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brain.size]);

  // Pearly line along the bottom of the four walls.
  const strip = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    for (let i = 0; i < geo.strip.length; i++) {
      const s = segmentScreen(v, cam.value, geo.strip[i][0], geo.strip[i][1]);
      if (!s) continue;
      b.moveTo(s[0], s[1]);
      b.lineTo(s[2], s[3]);
    }
    return b.detach();
  });

  return (
    <>
      <Face v={v} cam={cam} pts={geo.faces.ceiling} color={FACE.ceiling} edge />
      <Face v={v} cam={cam} pts={geo.faces.north} color={FACE.north} edge />
      <Face v={v} cam={cam} pts={geo.faces.east} color={FACE.east} edge />
      <Face v={v} cam={cam} pts={geo.faces.south} color={FACE.south} edge />
      <Face v={v} cam={cam} pts={geo.faces.west} color={FACE.west} edge />
      <Face v={v} cam={cam} pts={geo.faces.floor} color={FACE.floor} edge />
      {/* Glowing light panel in the middle of the ceiling. */}
      <Face v={v} cam={cam} pts={geo.panel} color="#FFFFFF" />
      <Path path={strip} style="stroke" strokeWidth={1.5} strokeCap="round" color="#D9E2FF" opacity={0.6} />
      {/* Bloom: the whole room is bathed in light. */}
      <Rect x={0} y={0} width={v.w} height={v.h}>
        <RadialGradient
          c={vec(v.w * 0.5, v.h * 0.42)}
          r={(0.7 * Math.hypot(v.w, v.h)) / Math.SQRT2}
          colors={['rgba(255,255,255,0.75)', 'rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']}
          positions={[0, 0.55, 1]}
        />
      </Rect>
    </>
  );
}

// ---------- Images ----------

const Poster = memo(function Poster({
  item,
  room,
  v,
  cam,
  dragged,
  selected,
  born,
}: {
  item: Item;
  room: Brain;
  v: View;
  cam: SharedValue<Camera>;
  dragged: SharedValue<Item | null>;
  selected: boolean;
  born: boolean;
}) {
  const W = POSTER_W;
  const H = W / formatRatio[item.format];
  const image = useSkiaImage(item.uri);

  // Pop-in with a little bounce for images added while the view is open.
  const grow = useSharedValue(born ? 0.01 : 1);
  useEffect(() => {
    if (born) grow.value = withTiming(1, { duration: 550, easing: Easing.out(Easing.back(1.4)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The cut shape, and the selection ring 3 units around it.
  const { clip, ring } = useMemo(() => {
    const r = cornerRadii(item.shape, W, H);
    const o = 3;
    const g = (x: number) => (x ? x + o : 0);
    return {
      clip: roundedPath(0, 0, W, H, r),
      ring: roundedPath(-o, -o, W + 2 * o, H + 2 * o, { tl: g(r.tl), tr: g(r.tr), br: g(r.br), bl: g(r.bl) }),
    };
  }, [item.shape, W, H]);

  // Where it is on screen: a perspective matrix, recomputed on the UI thread.
  const placed = useDerivedValue(() => {
    const d = dragged.value;
    const it = d && d.id === item.id ? d : item;
    const q = posterQuad(v, cam.value, room, it, grow.value);
    const m = q ? quadMatrix(q, W, H) : null;
    return m ? toMatrix3(m) : null;
  });
  const matrix = useDerivedValue(() => placed.value ?? HIDDEN);
  const opacity = useDerivedValue(() => (placed.value ? 1 : 0));

  return (
    <Group matrix={matrix} opacity={opacity}>
      {selected && (
        <Path path={ring} color="#FFFFFF">
          <Shadow dx={0} dy={0} blur={7} color="rgba(91,124,255,0.8)" />
        </Path>
      )}
      <Group clip={clip}>
        <Rect x={0} y={0} width={W} height={H} color="#E4E5EA" />
        {/* Crop: offset + zoom around the center, exactly like the editor. */}
        <Group transform={[{ translateX: item.x * W }, { translateY: item.y * H }, { scale: item.scale }]} origin={vec(W / 2, H / 2)}>
          <Image image={image} x={0} y={0} width={W} height={H} fit="cover" sampling={SAMPLING} />
        </Group>
        {/* Aero sheen. */}
        <Rect x={0} y={0} width={W} height={H}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(0.7 * W, H)}
            colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']}
            positions={[0, 0.42, 0.43]}
          />
        </Rect>
      </Group>
      <Path path={clip} style="stroke" strokeWidth={1} color="rgba(255,255,255,0.55)" />
    </Group>
  );
});

export function SkiaScene({ v, cam, brain, dragged, selectedId, born }: SkiaSceneProps) {
  // Only the room size matters to place an image: keep the posters' input small and stable.
  const room = useMemo<Brain>(() => ({ size: brain.size, items: [] }), [brain.size]);
  return (
    <Canvas style={{ position: 'absolute', left: 0, top: 0, width: v.w, height: v.h }} pointerEvents="none">
      <Rect x={0} y={0} width={v.w} height={v.h} color="#FFFFFF" />
      <Room v={v} cam={cam} brain={brain} />
      {brain.items.map((it) => (
        <Poster
          key={it.id}
          item={it}
          room={room}
          v={v}
          cam={cam}
          dragged={dragged}
          selected={it.id === selectedId}
          born={born.has(it.id)}
        />
      ))}
    </Canvas>
  );
}
