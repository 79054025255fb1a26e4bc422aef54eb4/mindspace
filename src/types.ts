export type TileFormat = 'square' | 'portrait' | 'landscape';

/** One image placed in a zone of a brain. x/y/scale describe the user's crop. */
export type Tile = {
  id: string;
  uri: string;
  format: TileFormat;
  /** Zoom inside the frame, >= 1. */
  scale: number;
  /** Offset as a fraction of the frame size, clamped to ±(scale-1)/2. */
  x: number;
  y: number;
};

/** A part of the brain: a thought, a passion, a project. */
export type Zone = {
  id: string;
  name: string;
  tiles: Tile[];
};

export type Brain = {
  zones: Zone[];
};

export type Post = {
  id: string;
  author: string;
  place: string;
  uri: string;
  caption: string;
  /** width / height */
  ratio: number;
};

/** Someone visible on the world map. lat/lon is a point they chose, never their real location. */
export type Person = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  brain: Brain;
};

export const formatRatio: Record<TileFormat, number> = {
  square: 1,
  portrait: 3 / 4,
  landscape: 16 / 9,
};
