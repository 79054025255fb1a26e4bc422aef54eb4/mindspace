import { Brain, FULL_CROP, Item, RoomSize, Wall } from '../types';

export const WALLS: Wall[] = ['north', 'east', 'south', 'west', 'floor', 'ceiling'];
export const SIZES: RoomSize[] = ['S', 'M', 'L'];

export const brainOf = (size: RoomSize, items: Item[] = []): Brain => ({ size, items });

let n = 0;
/** A square photo on a wall (size = its height in meters). */
export const itemOn = (wall: Wall, u: number, v: number, extra: Partial<Item> = {}): Item => ({
  id: `it${n++}`,
  uri: 'x',
  imgW: 1000,
  imgH: 1000,
  crop: FULL_CROP,
  wall,
  u,
  v,
  size: 0.8,
  ...extra,
});

/** Repeatable pseudo-random numbers (the same every run). */
export function rng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const cross = (a: number[], b: number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
