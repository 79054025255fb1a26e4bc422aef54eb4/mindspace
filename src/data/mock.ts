// Placeholder content until there is a backend. Images come from picsum.photos.
import { Brain, Format, Item, Person, RoomSize } from '../types';

const SIZES: Record<Format, [number, number]> = {
  portrait: [800, 1060],
  square: [900, 900],
  landscape: [1200, 680],
};

let n = 0;
const item = (
  seed: string,
  format: Format,
  pos: [number, number, number],
  size: number,
  shape: Item['shape'] = 'rect',
): Item => {
  const [w, h] = SIZES[format];
  return {
    id: `i${n++}`,
    uri: `https://picsum.photos/seed/${seed}/${w}/${h}`,
    imgW: w,
    imgH: h,
    format,
    shape,
    scale: 1,
    x: 0,
    y: 0,
    pos,
    size,
  };
};

export const defaultBrain: Brain = {
  size: 'M',
  items: [
    item('me1', 'portrait', [-1.6, 1.5, -2.1], 1.4),
    item('me2', 'landscape', [0.6, 1.7, -2.15], 1.1),
    item('me3', 'square', [1.9, 1.1, -0.9], 0.8, 'round'),
    item('me4', 'portrait', [-0.3, 1.0, 0.2], 0.7, 'arch'),
  ],
};

/** A few layouts so the fake brains don't all look the same. */
const layouts: [Format, [number, number, number], number, Item['shape']][][] = [
  [
    ['portrait', [-1.5, 1.5, -2.1], 1.5, 'rect'],
    ['square', [1.2, 1.6, -2.15], 1.0, 'rounded'],
    ['landscape', [0.2, 0.9, -0.6], 0.6, 'rect'],
    ['portrait', [2.1, 1.1, 0.4], 0.8, 'arch'],
  ],
  [
    ['landscape', [0, 1.7, -2.15], 1.4, 'rect'],
    ['portrait', [-2.0, 1.2, -0.8], 1.0, 'arch'],
    ['square', [1.7, 0.9, 0.0], 0.7, 'round'],
  ],
  [
    ['square', [-1.2, 1.4, -2.1], 1.1, 'rounded'],
    ['square', [0.2, 1.4, -1.4], 1.1, 'rounded'],
    ['square', [1.6, 1.4, -0.7], 1.1, 'rounded'],
    ['portrait', [-0.6, 0.8, 0.6], 0.6, 'rect'],
  ],
];

const brainOf = (key: string, size: RoomSize, layout: number): Brain => ({
  size,
  items: layouts[layout].map(([f, p, s, sh], i) => item(`${key}${i}`, f, p, s, sh)),
});

/** Placeholder profile photo. */
const face = (seed: string) => `https://picsum.photos/seed/face-${seed}/120/120`;

export const people: Person[] = [
  { id: 'u1', name: 'lea.m', place: 'Lyon', avatar: face('u1'), lat: 45.76, lon: 4.84, brain: brainOf('lea', 'M', 0) },
  { id: 'u2', name: 'noah', place: 'Lisbonne', avatar: face('u2'), lat: 38.72, lon: -9.14, brain: brainOf('noah', 'M', 1) },
  { id: 'u3', name: 'yuki', place: 'Kyoto', avatar: face('u3'), lat: 35.01, lon: 135.77, brain: brainOf('yuki', 'S', 2) },
  { id: 'u4', name: 'ava', place: 'New York', avatar: face('u4'), lat: 40.71, lon: -74.0, brain: brainOf('ava', 'M', 0) },
  { id: 'u5', name: 'tom', place: 'Mexico', avatar: face('u5'), lat: 19.43, lon: -99.13, brain: brainOf('tom', 'M', 1) },
  { id: 'u6', name: 'zoé', place: 'Montréal', avatar: face('u6'), lat: 45.5, lon: -73.57, brain: brainOf('zoe', 'M', 2) },
  { id: 'u7', name: 'kofi', place: 'Accra', avatar: face('u7'), lat: 5.6, lon: -0.19, brain: brainOf('kofi', 'M', 1) },
  { id: 'u8', name: 'mia', place: 'Sydney', avatar: face('u8'), lat: -33.87, lon: 151.21, brain: brainOf('mia', 'M', 0) },
  { id: 'u9', name: 'lucas', place: 'São Paulo', avatar: face('u9'), lat: -23.55, lon: -46.63, brain: brainOf('lucas', 'M', 2) },
  { id: 'u10', name: 'malo', place: 'Oslo', avatar: face('u10'), lat: 59.91, lon: 10.75, brain: brainOf('malo', 'M', 1) },
];
