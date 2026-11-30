import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { G, Line, Polygon } from 'react-native-svg';
import { Camera, polygon, roomFaces, segment, View } from '../scene';
import { Brain, roomDims } from '../types';

/** Each face gets a slightly different white so the room reads clearly. */
const FACE = {
  ceiling: '#F7F7F6',
  north: '#F2F2F0',
  east: '#EDEDEB',
  south: '#EFEFED',
  west: '#F4F4F2',
  floor: '#E7E7E5',
};

/**
 * The white room around you, retro-futurist but quiet: a fine floor grid,
 * a soft light panel in the ceiling and a thin LED strip along the bottom of the walls.
 */
export function RoomBackdrop({ v, cam, brain }: { v: View; cam: Camera; brain: Brain }) {
  const faces = roomFaces(brain);
  const { w, h, d } = roomDims[brain.size];

  const face = (key: keyof typeof faces, fill: string) => {
    const pts = polygon(v, cam, faces[key]);
    return pts ? <Polygon key={key} points={pts} fill={fill} stroke="rgba(0,0,0,0.07)" strokeWidth={0.8} /> : null;
  };

  // Floor grid every meter.
  const grid: React.ReactNode[] = [];
  for (let x = Math.ceil(-w / 2); x <= w / 2; x++) {
    const s = segment(v, cam, [x, 0.001, -d / 2], [x, 0.001, d / 2]);
    if (s) grid.push(<Line key={`gx${x}`} {...s} />);
  }
  for (let z = Math.ceil(-d / 2); z <= d / 2; z++) {
    const s = segment(v, cam, [-w / 2, 0.001, z], [w / 2, 0.001, z]);
    if (s) grid.push(<Line key={`gz${z}`} {...s} />);
  }

  // LED strip along the bottom of the four walls.
  const y = 0.07;
  const strip = [
    segment(v, cam, [-w / 2, y, -d / 2 + 0.001], [w / 2, y, -d / 2 + 0.001]),
    segment(v, cam, [w / 2 - 0.001, y, -d / 2], [w / 2 - 0.001, y, d / 2]),
    segment(v, cam, [w / 2, y, d / 2 - 0.001], [-w / 2, y, d / 2 - 0.001]),
    segment(v, cam, [-w / 2 + 0.001, y, d / 2], [-w / 2 + 0.001, y, -d / 2]),
  ];

  // Light panel in the middle of the ceiling.
  const pw = w * 0.32;
  const pd = d * 0.32;
  const panel = polygon(v, cam, [
    [-pw / 2, h - 0.001, -pd / 2],
    [pw / 2, h - 0.001, -pd / 2],
    [pw / 2, h - 0.001, pd / 2],
    [-pw / 2, h - 0.001, pd / 2],
  ]);

  return (
    <Svg width={v.w} height={v.h} style={StyleSheet.absoluteFill} pointerEvents="none">
      {face('ceiling', FACE.ceiling)}
      {face('north', FACE.north)}
      {face('east', FACE.east)}
      {face('south', FACE.south)}
      {face('west', FACE.west)}
      {face('floor', FACE.floor)}
      <G stroke="rgba(0,0,0,0.055)" strokeWidth={0.8}>{grid}</G>
      {panel && <Polygon points={panel} fill="#FFFFFF" stroke="rgba(170,190,255,0.6)" strokeWidth={1} />}
      <G stroke="#B9CCFF" strokeWidth={2} strokeLinecap="round" opacity={0.85}>
        {strip.map((s, i) => (s ? <Line key={i} {...s} /> : null))}
      </G>
    </Svg>
  );
}
