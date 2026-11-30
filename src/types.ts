export type Format = 'portrait' | 'square' | 'landscape';

/** How the image is cut out. */
export type CutShape = 'rect' | 'rounded' | 'round' | 'arch';

/** One image hanging in a brain (the 3D room). */
export type Item = {
  id: string;
  uri: string;
  /** Natural size of the source image, needed to crop it correctly. */
  imgW: number;
  imgH: number;
  format: Format;
  shape: CutShape;
  /** Crop: zoom inside the frame (>= 1) and offset as a fraction of the frame, clamped to ±(scale-1)/2. */
  scale: number;
  x: number;
  y: number;
  /** Position of the image center in the room, in meters. z < 0 is towards the back wall. */
  pos: [number, number, number];
  /** Height of the image in meters. */
  size: number;
};

export type RoomSize = 'S' | 'M' | 'L';

/** A brain = a room you can look around in, with images placed at different depths. */
export type Brain = {
  color: string;
  size: RoomSize;
  items: Item[];
};

/** Someone else. lat/lon is a point they chose, never their real location. */
export type Person = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  brain: Brain;
};

export const formatRatio: Record<Format, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 16 / 9,
};

/** Room dimensions in meters: width, height, depth. */
export const roomDims: Record<RoomSize, { w: number; h: number; d: number }> = {
  S: { w: 4, h: 2.6, d: 3 },
  M: { w: 6, h: 3, d: 4.5 },
  L: { w: 9, h: 3.6, d: 7 },
};

export const roomColors: { name: string; value: string }[] = [
  { name: 'Blanc', value: '#F4F4F1' },
  { name: 'Sable', value: '#EDE5D8' },
  { name: 'Rose', value: '#F0DFDA' },
  { name: 'Sauge', value: '#DCE4D8' },
  { name: 'Ciel', value: '#DAE3EB' },
  { name: 'Béton', value: '#D6D5D2' },
  { name: 'Nuit', value: '#2B2C30' },
];
