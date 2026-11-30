import React, { useRef } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, G, Line, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Camera, polygon, roomFaces, segment, View } from '../scene';
import { Brain, roomDims } from '../types';

let counter = 0;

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
};

/**
 * The brain: a very bright white room, almost heavenly. Faint edges, a glowing
 * ceiling panel, a whisper of a pearly line along the bottom of the walls, and a
 * soft halo of light over everything.
 */
export function RoomBackdrop({ v, cam, brain }: { v: View; cam: Camera; brain: Brain }) {
  const id = useRef(`room${counter++}`).current;
  const faces = roomFaces(brain);
  const { w, h, d } = roomDims[brain.size];

  const face = (key: keyof typeof faces, fill: string) => {
    const pts = polygon(v, cam, faces[key]);
    return pts ? (
      <Polygon
        key={key}
        points={pts}
        fill={fill}
        stroke={EDGE}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    ) : null;
  };

  // Pearly line along the bottom of the four walls.
  const y = 0.06;
  const strip = [
    segment(v, cam, [-w / 2, y, -d / 2 + 0.001], [w / 2, y, -d / 2 + 0.001]),
    segment(v, cam, [w / 2 - 0.001, y, -d / 2], [w / 2 - 0.001, y, d / 2]),
    segment(v, cam, [w / 2, y, d / 2 - 0.001], [-w / 2, y, d / 2 - 0.001]),
    segment(v, cam, [-w / 2 + 0.001, y, d / 2], [-w / 2 + 0.001, y, -d / 2]),
  ];

  // Glowing light panel in the middle of the ceiling.
  const pw = w * 0.4;
  const pd = d * 0.4;
  const panel = polygon(v, cam, [
    [-pw / 2, h - 0.001, -pd / 2],
    [pw / 2, h - 0.001, -pd / 2],
    [pw / 2, h - 0.001, pd / 2],
    [-pw / 2, h - 0.001, pd / 2],
  ]);

  return (
    <Svg width={v.w} height={v.h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id={`${id}halo`} cx="50%" cy="42%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.75" />
          <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.25" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {face('ceiling', FACE.ceiling)}
      {face('north', FACE.north)}
      {face('east', FACE.east)}
      {face('south', FACE.south)}
      {face('west', FACE.west)}
      {face('floor', FACE.floor)}
      {panel && <Polygon points={panel} fill="#FFFFFF" />}
      <G stroke="#D9E2FF" strokeWidth={1.5} strokeLinecap="round" opacity={0.6}>
        {strip.map((s, i) => (s ? <Line key={i} {...s} /> : null))}
      </G>
      {/* Bloom: the whole room is bathed in light. */}
      <Rect x={0} y={0} width={v.w} height={v.h} fill={`url(#${id}halo)`} />
    </Svg>
  );
}
