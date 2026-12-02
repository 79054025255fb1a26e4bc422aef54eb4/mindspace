/**
 * Part of the source image that is shown, as fractions of its width / height (0..1): the frame
 * before rotation, then turned by `rot` radians (clockwise) around its center.
 */
export type Crop = { x: number; y: number; w: number; h: number; rot?: number };

export const FULL_CROP: Crop = { x: 0, y: 0, w: 1, h: 1 };

/**
 * One finger stroke of the eraser, in source-image pixels (so it stays on the same spot of the
 * picture when you re-crop). `restore` paints the picture back.
 */
export type Stroke = { mode: 'erase' | 'restore'; size: number; points: number[] };

/** The four walls, named as seen from the center (north = straight ahead when you arrive). */
/** The 6 faces of the box an image can be stuck on: 4 walls, the floor and the ceiling. */
export type Wall = 'north' | 'east' | 'south' | 'west' | 'floor' | 'ceiling';

/** One image stuck on a wall of a brain. */
export type Item = {
  id: string;
  uri: string;
  /** Natural size of the source image, needed to crop it correctly. */
  imgW: number;
  imgH: number;
  /** Free crop, always inside the image (never any blank around it). */
  crop: Crop;
  /** Eraser strokes, oldest first. Empty or missing = nothing erased. */
  erase?: Stroke[];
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
  /** Retouched poster captured once as a transparent PNG (see Baker); `key` = what it shows. */
  baked?: { uri: string; key: string };
  /** Lighter copy (≤ 1024 px) shown on the walls; `uri` stays the full picture for the editor. */
  wallUri?: string;
  /** Tilt of the poster on its wall, in radians (clockwise when facing the wall). */
  angle?: number;
};

export type RoomSize = 'S' | 'M' | 'L';

/** A brain = a bright white room you stand in and look around 360°, with your images stuck on its walls. */
export type Brain = {
  size: RoomSize;
  items: Item[];
  /** Version of the room sizes the positions were made for (2 = the smaller rooms). */
  layout?: number;
  /** Where this brain says it is: a point its owner chose, never their real position. */
  place?: MyPlace;
};

/**
 * A place chosen by its owner within ~5 km of where they were when choosing (the pin exactly where they put it, never their own position).
 * It stays as long as they want (back from holidays in Korea, it still says Korea) until they
 * choose again, e.g. for a new post.
 */
export type MyPlace = {
  lat: number;
  lon: number;
  /** The town (and country): "Paris, France". */
  label: string;
  /** The place itself when the pin was put on one from the map: "Tour Eiffel". */
  spot?: string;
  setAt: number;
};

/** What a place is called on screen: the spot if there is one, else the town. */
export const placeName = (p: MyPlace) => p.spot || p.label.split(',')[0];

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

/** Width / height of the image as shown (after cropping). */
export function itemRatio(it: Pick<Item, 'crop' | 'imgW' | 'imgH'>) {
  'worklet';
  return (it.crop.w * it.imgW) / (it.crop.h * it.imgH);
}

/**
 * Room dimensions in meters: width (x), height, depth (z). Layout 2: everything scaled down so
 * the large room is the old medium one (cozier, images read bigger).
 */
export const roomDims: Record<RoomSize, { w: number; h: number; d: number }> = {
  S: { w: 4.6, h: 2.8, d: 4.6 },
  M: { w: 7.2, h: 3.1, d: 7.2 },
  L: { w: 11, h: 3.6, d: 11 },
};
export const LAYOUT = 2;
/** The rooms of layout 1, to scale older brains down without breaking their arrangement. */
export const roomDimsV1: Record<RoomSize, { w: number; h: number; d: number }> = {
  S: { w: 7, h: 3.2, d: 7 },
  M: { w: 11, h: 3.6, d: 11 },
  L: { w: 17, h: 4.2, d: 17 },
};

export const roomSizes: { key: RoomSize; label: string }[] = [
  { key: 'S', label: 'Petit' },
  { key: 'M', label: 'Moyen' },
  { key: 'L', label: 'Grand' },
];
