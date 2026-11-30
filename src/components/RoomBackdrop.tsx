import React, { useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { SharedValue, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Camera, polygonPath, roomFaces, segmentPath, View } from '../scene';
import { Brain, roomDims } from '../types';

let counter = 0;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Lines where walls, floor and ceiling meet: soft grey, just enough to read the room. */
const EDGE = 'rgba(20,30,60,0.17)';

/** Almost pure white faces, only nuanced enough for the room to read. */
const FACE = {
  ceiling: '#F9F9FA',
  north: '#FDFDFD',
  east: '#F8F8FA',
  south: '#FAFAFB',
  west: '#FCFCFD',
  floor: '#F3F4F6',
} as const;

type V3 = [number, number, number];

/**
 * One face of the room. Its path is recomputed on the UI thread every time the
 * camera moves (`useAnimatedProps`): no React render, no JS thread involved.
 */
function Face({
  v,
  cam,
  pts,
  fill,
  edge,
}: {
  v: View;
  cam: SharedValue<Camera>;
  pts: V3[];
  fill: string;
  edge?: boolean;
}) {
  const props = useAnimatedProps(() => ({ d: polygonPath(v, cam.value, pts) }), [v, pts]);
  return (
    <AnimatedPath
      animatedProps={props}
      fill={fill}
      stroke={edge ? EDGE : undefined}
      strokeWidth={edge ? 1.2 : undefined}
      strokeLinejoin="round"
    />
  );
}

/**
 * The brain: a very bright white room, almost heavenly. Faint edges, a glowing
 * ceiling panel, a whisper of a pearly line along the bottom of the walls, and a
 * soft halo of light over everything.
 */
export function RoomBackdrop({
  v,
  cam,
  brain,
}: {
  v: View;
  cam: SharedValue<Camera>;
  brain: Brain;
}) {
  const id = useRef(`room${counter++}`).current;

  // Geometry only depends on the room size: built once per size, shared with the UI thread.
  const geo = useMemo(() => {
    const faces = roomFaces(brain);
    const { w, h, d } = roomDims[brain.size];
    const y = 0.06;
    const pw = w * 0.4;
    const pd = d * 0.4;
    return {
      faces,
      // Pearly line along the bottom of the four walls.
      strip: [
        [
          [-w / 2, y, -d / 2 + 0.001],
          [w / 2, y, -d / 2 + 0.001],
        ],
        [
          [w / 2 - 0.001, y, -d / 2],
          [w / 2 - 0.001, y, d / 2],
        ],
        [
          [w / 2, y, d / 2 - 0.001],
          [-w / 2, y, d / 2 - 0.001],
        ],
        [
          [-w / 2 + 0.001, y, d / 2],
          [-w / 2 + 0.001, y, -d / 2],
        ],
      ] as [V3, V3][],
      // Glowing light panel in the middle of the ceiling.
      panel: [
        [-pw / 2, h - 0.001, -pd / 2],
        [pw / 2, h - 0.001, -pd / 2],
        [pw / 2, h - 0.001, pd / 2],
        [-pw / 2, h - 0.001, pd / 2],
      ] as V3[],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brain.size]);

  const stripProps = useAnimatedProps(() => {
    let d = '';
    for (let i = 0; i < geo.strip.length; i++)
      d += segmentPath(v, cam.value, geo.strip[i][0], geo.strip[i][1]);
    return { d: d || 'M0 0' };
  }, [v, geo]);

  return (
    <Svg width={v.w} height={v.h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id={`${id}halo`} cx="50%" cy="42%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.75" />
          <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.25" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Face v={v} cam={cam} pts={geo.faces.ceiling} fill={FACE.ceiling} edge />
      <Face v={v} cam={cam} pts={geo.faces.north} fill={FACE.north} edge />
      <Face v={v} cam={cam} pts={geo.faces.east} fill={FACE.east} edge />
      <Face v={v} cam={cam} pts={geo.faces.south} fill={FACE.south} edge />
      <Face v={v} cam={cam} pts={geo.faces.west} fill={FACE.west} edge />
      <Face v={v} cam={cam} pts={geo.faces.floor} fill={FACE.floor} edge />
      <Face v={v} cam={cam} pts={geo.panel} fill="#FFFFFF" />
      <AnimatedPath
        animatedProps={stripProps}
        fill="none"
        stroke="#D9E2FF"
        strokeWidth={1.5}
        strokeLinecap="round"
        opacity={0.6}
      />
      {/* Bloom: the whole room is bathed in light. It never moves, so it is never redrawn. */}
      <Rect x={0} y={0} width={v.w} height={v.h} fill={`url(#${id}halo)`} />
    </Svg>
  );
}
