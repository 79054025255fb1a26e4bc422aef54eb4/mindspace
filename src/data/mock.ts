// Placeholder content until there is a backend. Images come from picsum.photos.
import { Brain, Format, Item, Person, roomColors, RoomSize } from '../types';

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
  color: roomColors[0].value,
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

const brainOf = (key: string, color: number, size: RoomSize, layout: number): Brain => ({
  color: roomColors[color].value,
  size,
  items: layouts[layout].map(([f, p, s, sh], i) => item(`${key}${i}`, f, p, s, sh)),
});

export const people: Person[] = [
  { id: 'u1', name: 'lea.m', place: 'Lyon', lat: 45.76, lon: 4.84, brain: brainOf('lea', 1, 'M', 0) },
  { id: 'u2', name: 'noah', place: 'Lisbonne', lat: 38.72, lon: -9.14, brain: brainOf('noah', 4, 'M', 1) },
  { id: 'u3', name: 'yuki', place: 'Kyoto', lat: 35.01, lon: 135.77, brain: brainOf('yuki', 0, 'S', 2) },
  { id: 'u4', name: 'ava', place: 'New York', lat: 40.71, lon: -74.0, brain: brainOf('ava', 6, 'M', 0) },
  { id: 'u5', name: 'tom', place: 'Mexico', lat: 19.43, lon: -99.13, brain: brainOf('tom', 2, 'M', 1) },
  { id: 'u6', name: 'zoé', place: 'Montréal', lat: 45.5, lon: -73.57, brain: brainOf('zoe', 3, 'M', 2) },
  { id: 'u7', name: 'kofi', place: 'Accra', lat: 5.6, lon: -0.19, brain: brainOf('kofi', 1, 'M', 1) },
  { id: 'u8', name: 'mia', place: 'Sydney', lat: -33.87, lon: 151.21, brain: brainOf('mia', 4, 'M', 0) },
  { id: 'u9', name: 'lucas', place: 'São Paulo', lat: -23.55, lon: -46.63, brain: brainOf('lucas', 5, 'M', 2) },
  { id: 'u10', name: 'malo', place: 'Oslo', lat: 59.91, lon: 10.75, brain: brainOf('malo', 0, 'M', 1) },
];
