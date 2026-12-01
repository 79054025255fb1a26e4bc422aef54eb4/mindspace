import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useId, useMemo, useState } from 'react';
import { ImageStyle, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, Image as SvgImage, Mask, Path, Rect } from 'react-native-svg';
import { frameOf } from '../crop';
import { bakeKey } from '../bake';
import { Crop, Item, itemRatio, Stroke } from '../types';

/** What you see before an image has arrived: a pale pearl, then the image fades in. */
const PEARL = '#EEF0F5';
const IMAGE_FADE = { duration: 260, effect: 'cross-dissolve' } as const;

/** SVG path of one stroke (a single tap still leaves a dot). */
export const strokePath = (s: Stroke) => {
  const p = s.points;
  if (p.length < 2) return '';
  let d = `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  if (p.length === 2) return `${d}l0.1 0`;
  for (let i = 2; i < p.length; i += 2) d += `L${p[i].toFixed(1)} ${p[i + 1].toFixed(1)}`;
  return d;
};

/**
 * Places the whole photo behind the poster's window: the frame's center in the middle of the
 * poster, turned back by the frame's rotation (around that center) so the frame reads upright.
 */
function imageStyle(item: Item, crop: Crop, width: number, height: number): ImageStyle {
  const f = frameOf({ crop, imgW: item.imgW, imgH: item.imgH });
  const k = width / f.w;
  return {
    position: 'absolute' as const,
    width: item.imgW * k,
    height: item.imgH * k,
    left: width / 2 - f.cx * k,
    top: height / 2 - f.cy * k,
    ...(f.rot
      ? {
          transformOrigin: [f.cx * k, f.cy * k, 0] as [number, number, number],
          transform: [{ rotate: `${-f.rot}rad` }],
        }
      : null),
  };
}

/**
 * An image as it appears on a wall or in the editor: cropped, with the eraser applied.
 * - nothing erased: a plain cached image (fast, fades in);
 * - erased parts: drawn in SVG with a mask, so the wall shows through the holes.
 * `crop` overrides the item's crop (the editor shows the whole picture while cropping).
 */
/** The file to show on a wall: the light copy when there is one (≤ 1024 px). */
export const wallSource = (item: Item) => item.wallUri ?? item.uri;

export function PosterImage({
  item,
  width,
  crop = item.crop,
  gloss,
  outline,
  onWall,
  live,
  onReady,
}: {
  item: Item;
  width: number;
  crop?: Crop;
  gloss?: boolean;
  outline?: boolean;
  /** On a wall: use the light copy. In the editor (zooming in): the full picture. */
  onWall?: boolean;
  /** Always draw the live mask, never the baked picture (the editor, the baker itself). */
  live?: boolean;
  /** Called once the picture has loaded (the baker waits for it before capturing). */
  onReady?: () => void;
}) {
  const src = onWall ? wallSource(item) : item.uri;
  const height = width / itemRatio({ ...item, crop });
  const erased = !!item.erase?.length;
  // A baked poster (see Baker) is a plain transparent PNG: shown instead of the SVG mask while
  // it matches the current retouch and loads fine.
  const [bakeFailed, setBakeFailed] = useState(false);
  const baked =
    erased && onWall && !live && !bakeFailed && item.baked?.key === bakeKey(item)
      ? item.baked.uri
      : null;

  const pic = baked ? (
    <Image
      source={{ uri: baked }}
      contentFit="fill"
      cachePolicy="memory-disk"
      style={{ width, height }}
      onError={() => setBakeFailed(true)}
    />
  ) : erased ? (
    // Wrapped in a View so it stacks like the plain image (the web paints bare SVG under siblings).
    <View style={{ width, height }}>
      <MaskedPicture
        item={item}
        src={src}
        crop={crop}
        width={width}
        height={height}
        onLoad={onReady}
      />
    </View>
  ) : (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: PEARL }}>
      <Image
        source={{ uri: src }}
        contentFit="fill"
        cachePolicy="memory-disk"
        transition={IMAGE_FADE}
        style={imageStyle(item, crop, width, height)}
      />
      {gloss && (
        <>
          <LinearGradient
            colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0)']}
            locations={[0, 0.42, 0.43]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.7, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={[StyleSheet.absoluteFill, styles.edge]} pointerEvents="none" />
        </>
      )}
    </View>
  );

  if (!outline) return pic;
  // A cut-out keeps its holes when selected: dashed frame instead of a white backing.
  return <View style={erased ? styles.outlineCut : styles.outline}>{pic}</View>;
}

/** The picture in SVG, cut by a mask: white = visible, erase strokes in black, restore in white. */
function MaskedPicture({
  item,
  src,
  crop,
  width,
  height,
  onLoad,
}: {
  item: Item;
  /** Same picture at any resolution: the mask works in source-image pixels (imgW × imgH). */
  src: string;
  crop: Crop;
  width: number;
  height: number;
  onLoad?: () => void;
}) {
  // url(#…) breaks on the ":" React puts in ids.
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { imgW, imgH } = item;
  const strokes = useMemo(
    () =>
      (item.erase ?? []).map((s, i) => (
        <Path
          key={i}
          d={strokePath(s)}
          stroke={s.mode === 'erase' ? '#000' : '#fff'}
          strokeWidth={s.size}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )),
    [item.erase]
  );
  const f = frameOf({ crop, imgW, imgH });
  // Image space → poster space: frame center to the middle, rotation undone.
  const place = `translate(${f.w / 2} ${f.h / 2}) rotate(${(-f.rot * 180) / Math.PI}) translate(${-f.cx} ${-f.cy})`;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${f.w} ${f.h}`} preserveAspectRatio="none">
      <Defs>
        <Mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
          <Rect x={0} y={0} width={imgW} height={imgH} fill="#fff" />
          {strokes}
        </Mask>
      </Defs>
      <G transform={place}>
        <SvgImage
          href={{ uri: src }}
          x={0}
          y={0}
          width={imgW}
          height={imgH}
          preserveAspectRatio="none"
          mask={`url(#${id})`}
          onLoad={onLoad}
        />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  edge: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  outline: {
    margin: -3,
    padding: 3,
    backgroundColor: '#FFFFFF',
    shadowColor: '#5B7CFF',
    shadowOpacity: 0.8,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
  },
  outlineCut: {
    margin: -4,
    padding: 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#5B7CFF',
    borderRadius: 4,
  },
});
