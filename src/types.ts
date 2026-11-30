export type Format = 'portrait' | 'square' | 'landscape';

/** How the image is cut out. */
export type CutShape = 'rect' | 'rounded' | 'round' | 'arch';

/** The four walls, named as seen from the center (north = straight ahead when you arrive). */
export type Wall = 'north' | 'east' | 'south' | 'west';

/** One image stuck on a wall of a brain. */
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
  /** Which wall it is stuck on. */
  wall: Wall;
  /** Horizontal position of the center along the wall, in meters from the wall's middle (+ = to the right when facing it). */
  u: number;
  /** Height of the center above the floor, in meters. */
  v: number;
  /** Height of the image in meters. */
  size: number;
  /** Author + license, for images found with the image search. */
  credit?: string;
};

export type RoomSize = 'S' | 'M' | 'L';

/** A brain = a bright white room you stand in and look around 360°, with your images stuck on its walls. */
export type Brain = {
  size: RoomSize;
  items: Item[];
};

/** Who can comment on a brain (set by its owner). */
export type CommentSetting = 'public' | 'followers' | 'off';

export type Comment = { id: string; author: string; text: string };

/** Someone else. lat/lon is a point they chose, never their real location. */
export type Person = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  brain: Brain;
  /** Description written when the brain was published. */
  caption: string;
  likes: number;
  /** Published this many hours ago. */
  hoursAgo: number;
  comments: Comment[];
  commentSetting: CommentSetting;
};

export const formatRatio: Record<Format, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 16 / 9,
};

/** Room dimensions in meters: width (x), height, depth (z). */
export const roomDims: Record<RoomSize, { w: number; h: number; d: number }> = {
  S: { w: 7, h: 3.2, d: 7 },
  M: { w: 11, h: 3.6, d: 11 },
  L: { w: 17, h: 4.2, d: 17 },
};

export const roomSizes: { key: RoomSize; label: string }[] = [
  { key: 'S', label: 'Petit' },
  { key: 'M', label: 'Moyen' },
  { key: 'L', label: 'Grand' },
];
